"""Strict shared geometry contract for cloud and local recognition."""
import math


def validate_structure(data):
    if not isinstance(data, dict):
        raise ValueError("Recognition must return an object.")

    def point(value):
        if not isinstance(value, (list, tuple)) or len(value) != 2:
            raise ValueError("Coordinates must be pairs.")
        result = [float(x) for x in value]
        if not all(math.isfinite(x) for x in result):
            raise ValueError("Coordinates must be finite.")
        return result

    for key in ("walls", "rooms", "doors", "windows"):
        if not isinstance(data.get(key), list) or len(data[key]) > 3000:
            raise ValueError(f"Invalid {key} collection.")
    if not data["walls"]:
        raise ValueError("No walls detected.")
    for wall in data["walls"]:
        wall["start"], wall["end"] = point(wall["start"]), point(wall["end"])
        if math.dist(wall["start"], wall["end"]) < 0.001:
            raise ValueError("Zero-length wall.")
        thickness = float(wall.get("thickness", 0.15))
        if not math.isfinite(thickness) or not 0.02 <= thickness <= 2:
            raise ValueError("Invalid wall thickness.")
        wall["thickness"] = thickness
    for room in data["rooms"]:
        polygon = room["polygon"]
        if not 3 <= len(polygon) <= 5000:
            raise ValueError("Invalid room polygon.")
        room["polygon"] = [point(p) for p in polygon]
    for opening in data["doors"] + data["windows"]:
        opening["position"] = point(opening["position"])
        index = opening["wall_index"]
        if isinstance(index, bool) or not isinstance(index, int) or not 0 <= index < len(data["walls"]):
            raise ValueError("Opening references a missing wall.")
        width = float(opening["width"])
        if not math.isfinite(width) or not 0.1 <= width <= 10:
            raise ValueError("Invalid opening width.")
    return data
