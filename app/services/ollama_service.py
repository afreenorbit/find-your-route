import base64
import json
import os

from langchain_ollama import OllamaLLM

from app.utils.timer import Timer


# =========================================================
# Load metro data once at startup
# =========================================================

DATA_PATH = os.path.normpath(
    os.path.join(os.path.dirname(__file__), "..", "data.json")
)

with open(DATA_PATH, "r", encoding="utf-8") as fh:
    METRO_DATA = json.load(fh)


# =========================================================
# Station alias normalization
# =========================================================

def normalize_station_name(name: str):

    name = name.lower().strip()

    aliases = {

        # Purple Line
        "majestic": "nadaprabhu kempegowda station (majestic)",
        "mg road": "mahatma gandhi road",
        "kr puram": "krishnarajapura (k.r. pura)",

        # Green Line
        "rv road": "rashtreeya vidyalaya road",

        # Add more aliases later here
    }

    return aliases.get(name, name)


# =========================================================
# Route finder
# =========================================================

def find_route(source: str, destination: str):

    source = normalize_station_name(source)
    destination = normalize_station_name(destination)

    for line in METRO_DATA["metro_lines"]:

        stations = line["stations"]

        # Lowercase version for matching
        stations_lower = [s.lower() for s in stations]

        if source in stations_lower and destination in stations_lower:

            source_idx = stations_lower.index(source)
            dest_idx = stations_lower.index(destination)

            stops = abs(dest_idx - source_idx)

            route_stations = stations[
                min(source_idx, dest_idx):
                max(source_idx, dest_idx) + 1
            ]

            return {

                "line": line["line_name"],

                "route": line["route"],

                "stops": stops,

                "interchange_required": False,

                "stations_between": route_stations
            }

    return None


# =========================================================
# Main multimodal + RAG inference function
# =========================================================

def analyze_image_with_gemma(
    image_bytes: bytes,
    source: str,
    destination: str
):

    total_timer = Timer()

    # =====================================================
    # Encode image to base64
    # =====================================================

    encode_timer = Timer()

    image_base64 = base64.b64encode(image_bytes).decode("utf-8")

    encode_time = encode_timer.elapsed()

    # =====================================================
    # Retrieve relevant route
    # =====================================================

    retrieval_timer = Timer()

    route_info = find_route(source, destination)

    retrieval_time = retrieval_timer.elapsed()

    if not route_info:

        total_time = total_timer.elapsed()

        return {

            "error": "No direct route found.",

            "metrics": {

                "encode_time_sec": round(encode_time, 3),

                "retrieval_time_sec": round(retrieval_time, 3),

                "total_duration_sec": round(total_time, 3)
            }
        }

    # =====================================================
    # Build compact prompt
    # =====================================================

    prompt = f"""
    You are a Bengaluru Metro assistant.

    Analyze the uploaded metro image.

    User wants to travel from:
    Source: {source}
    Destination: {destination}

    Retrieved metro route information:

    Line:
    {route_info['line']}

    Route:
    {route_info['route']}

    Number of stops:
    {route_info['stops']}

    Interchange required:
    {route_info['interchange_required']}

    Stations between:
    {", ".join(route_info['stations_between'])}

    Give:
    - concise travel guidance
    - which direction to travel
    - whether interchange is needed
    - useful metro instructions

    Keep answer concise.
    """

    # =====================================================
    # Initialize LLM
    # =====================================================

    llm_init_timer = Timer()

    llm = OllamaLLM(model="gemma4:e2b")

    llm_with_image_context = llm.bind(
        images=[image_base64]
    )

    llm_init_time = llm_init_timer.elapsed()

    # =====================================================
    # Run inference
    # =====================================================

    inference_timer = Timer()

    try:

        response = llm_with_image_context.invoke(prompt)

    except Exception as e:

        response = f"LLM Error: {str(e)}"

    inference_time = inference_timer.elapsed()

    total_time = total_timer.elapsed()

    # =====================================================
    # Final response
    # =====================================================

    return {

        "response": response,

        "route_info": route_info,

        "metrics": {

            "encode_time_sec": round(encode_time, 3),

            "retrieval_time_sec": round(retrieval_time, 3),

            "llm_init_time_sec": round(llm_init_time, 3),

            "eval_duration_sec": round(inference_time, 3),

            "total_duration_sec": round(total_time, 3)
        }
    }