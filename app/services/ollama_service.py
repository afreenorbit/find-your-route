import json
import os

from langchain_ollama import OllamaLLM

from app.utils.timer import Timer

DATA_PATH = os.path.normpath(
    os.path.join(os.path.dirname(__file__), "..", "data.json")
)

with open(DATA_PATH, "r", encoding="utf-8") as fh:
    METRO_DATA = json.load(fh)

LLM = OllamaLLM(model="gemma4:e2b")


CACHE = {}

def normalize_station_name(name: str):

    name = name.lower().strip()

    aliases = {
        "majestic": "nadaprabhu kempegowda station (majestic)",
        "mg road": "mahatma gandhi road",
        "kr puram": "krishnarajapura (k.r. pura)"
    }

    return aliases.get(name, name)

def find_route(source: str, destination: str):

    source = normalize_station_name(source)
    destination = normalize_station_name(destination)

    for line in METRO_DATA["metro_lines"]:

        stations = line["stations"]

        stations_lower = [s.lower() for s in stations]

        if source in stations_lower and destination in stations_lower:

            source_idx = stations_lower.index(source)
            dest_idx = stations_lower.index(destination)

            return {

                "line": line["line_name"],

                "stops": abs(dest_idx - source_idx),

                "stations_between": stations[
                    min(source_idx, dest_idx):
                    max(source_idx, dest_idx) + 1
                ]
            }

    return None

def analyze_route(source: str, destination: str):

    total_timer = Timer()

    # normalize + cache key
    normalized_source = normalize_station_name(source)
    normalized_destination = normalize_station_name(destination)

    cache_key = f"{normalized_source}:{normalized_destination}"

    # CACHE HIT
    if cache_key in CACHE:

        total_time = total_timer.elapsed()

        cached_data = CACHE[cache_key]

        return {

            "cache_hit": True,
            "response": cached_data["response"],
            "route_info": cached_data["route_info"],
            "metrics": {
                "cache_hit": True,
                "cache_size": len(CACHE),
                "total_duration_sec": round(total_time, 3)
            }
        }

    # CACHE MISS
    retrieval_timer = Timer()
    route_info = find_route(source, destination)
    retrieval_time = retrieval_timer.elapsed()
    if not route_info:
        return {
            "error": "No route found."
        }

    prompt = f"""
    User wants to travel from {source} to {destination}.

    Metro Line:
    {route_info['line']}

    Stops:
    {route_info['stops']}

    Stations:
    {", ".join(route_info['stations_between'])}

    Give concise travel guidance.
    """
    inference_timer = Timer()

    response = LLM.invoke(prompt)

    inference_time = inference_timer.elapsed()

    # Store in cache
    CACHE[cache_key] = {
        "response": response,
        "route_info": route_info
    }

    total_time = total_timer.elapsed()
    
    return {
        "cache_hit": False,
        "response": response,
        "route_info": route_info,
        "metrics": {
            "cache_hit": False,
            "cache_size": len(CACHE),
            "retrieval_time_sec": round(retrieval_time, 3),
            "inference_time_sec": round(inference_time, 3),
            "total_duration_sec": round(total_time, 3)
        }
    }