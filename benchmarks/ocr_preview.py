"""Compare original and bounded OCR on reproducible synthetic tickets."""

import argparse
import json
import sys
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory

import easyocr
import torch
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services import fallback_service as service

CASES = (
    ("clear", "Indiranagar", "Trinity", 54, 0, 0, 90),
    ("small_print", "Hoodi", "Kundalahalli", 30, 0, 0, 85),
    ("skewed", "Cubbon Park", "Vidhana Soudha", 54, 4, 0, 85),
    ("blurred", "Kengeri", "Challaghatta", 48, 0, 1.0, 75),
    ("compressed", "Trinity", "Indiranagar", 42, 0, 0, 30),
    ("small_and_skewed", "Trinity", "Cubbon Park", 30, -3, 0.7, 65),
)


def ticket(path, source, destination, size, angle, blur, quality):
    image = Image.new("RGB", (1440, 880), "#f0eee7")
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((125, 160, 1315, 720), radius=22, fill="white", outline="#d0cec5")
    font = ImageFont.load_default(size=size)
    draw.text((260, 310), f"Source: {source}", fill="black", font=font)
    draw.text((260, 450), f"Destination: {destination}", fill="black", font=font)
    image = image.rotate(angle, resample=Image.Resampling.BICUBIC, fillcolor="#f0eee7")
    image.filter(ImageFilter.GaussianBlur(blur)).save(path, quality=quality)


def run(max_edge):
    torch.set_num_threads(2)
    reader = easyocr.Reader(["en"], gpu=False, verbose=False, download_enabled=False)
    service.ocr_reader = lambda: reader
    rows = []
    with TemporaryDirectory(prefix="ocr-preview-") as directory:
        for index, (name, source, destination, *style) in enumerate(CASES):
            path = str(Path(directory) / f"{name}.jpg")
            ticket(path, source, destination, *style)
            if index == 0:
                service.OCR_MAX_EDGE = 0
                service.resolve_ticket(path)  # warm the CPU reader before timing
            sizes = [0, max_edge] if index % 2 == 0 else [max_edge, 0]
            expected = (source.lower(), destination.lower())
            for edge in sizes:
                service.OCR_MAX_EDGE = edge
                _, start, end, route, mode, ocr_time, _ = service.resolve_ticket(path)
                rows.append({
                    "case": name, "limit": edge, "mode": mode, "ocr_ms": ocr_time * 1000,
                    "expected": expected, "recognized": (start, end),
                    "correct": route is not None and (start, end) == expected,
                })
                print(rows[-1], flush=True)
    return {
        "cpu_threads": 2, "synthetic": True, "max_edge": max_edge, "rows": rows,
        "summary": {
            str(edge): {
                "correct": sum(row["correct"] for row in rows if row["limit"] == edge),
                "median_ocr_ms": median(row["ocr_ms"] for row in rows if row["limit"] == edge),
            } for edge in (0, max_edge)
        },
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--max-edge", default=960, type=int)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    report = run(args.max_edge)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
