import base64
import io
import json
import logging
import os
import time
from typing import Any, Dict, List, Optional, Tuple
from PIL import Image
from .structure import validate_structure

logger = logging.getLogger(__name__)

PROMPT = """
You are an architectural floor plan analyzer. Analyze this floor plan image and extract ALL visible structural elements.
Return ONLY valid JSON in this exact format:
{
  "walls": [{"start": [x1, y1], "end": [x2, y2], "thickness": 0.15}],
  "rooms": [{"name": "Living Room", "polygon": [[x, y], [x, y], [x, y], [x, y]]}],
  "doors": [{"position": [x, y], "width": 0.9, "wall_index": 0}],
  "windows": [{"position": [x, y], "width": 1.2, "wall_index": 0}]
}
Rules: coordinates are pixels with origin at the image top-left; wall thickness and opening widths are meters; close every room polygon by repeating its first point; wall_index must reference a wall in walls; detect all visible rooms, walls, doors, and windows. Do not invent elements that are not visible.
"""

# Override these server-side when your account uses another vision model.
GEMINI_MODELS = (os.getenv("GEMINI_MODEL", "gemini-3.5-flash"),)
OPENAI_MODELS = (os.getenv("OPENAI_MODEL", "gpt-4.1-mini"),)


class FloorplanTemporarilyUnavailable(RuntimeError):
    """Floorplan recognition engine is temporarily unable to serve the request."""


def _clean_json_text(text: str) -> str:
    """Strip markdown code fence blocks if present."""
    text = (text or "").strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if "```" in text:
            text = text.rsplit("```", 1)[0]
    return text.strip()


def _optimize_image_bytes(image_bytes: bytes, mime_type: str) -> Tuple[bytes, str]:
    """Resize and compress large floor-plan images for ultra-fast and reliable AI inference."""
    if mime_type == "application/pdf":
        return image_bytes, mime_type
    try:
        img = Image.open(io.BytesIO(image_bytes))
        if img.mode in ("RGBA", "LA", "P"):
            img = img.convert("RGB")
        max_dim = 4096
        if max(img.width, img.height) > max_dim:
            img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=90, optimize=True)
        return buf.getvalue(), "image/jpeg"
    except Exception as e:
        logger.warning("Image optimization skipped: %s", e)
        return image_bytes, mime_type


def _validate_and_normalize_blueprint(data: dict, provider: str, model_used: str) -> dict:
    """Ensure standard keys, correct structures, and metadata exist."""
    validate_structure(data)
    if not isinstance(data, dict):
        raise ValueError("AI response did not return a valid JSON object.")

    for key in ("walls", "rooms", "doors", "windows"):
        if key not in data or not isinstance(data[key], list):
            data[key] = []

    # Normalize walls
    normalized_walls = []
    for w in data["walls"]:
        if isinstance(w, dict) and "start" in w and "end" in w:
            start = [float(w["start"][0]), float(w["start"][1])] if len(w["start"]) >= 2 else [0.0, 0.0]
            end = [float(w["end"][0]), float(w["end"][1])] if len(w["end"]) >= 2 else [0.0, 0.0]
            thickness = float(w.get("thickness", 0.15))
            normalized_walls.append({"start": start, "end": end, "thickness": thickness})
    data["walls"] = normalized_walls

    # Normalize rooms
    normalized_rooms = []
    for r in data["rooms"]:
        if isinstance(r, dict):
            name = str(r.get("name", "Room"))
            polygon = r.get("polygon", [])
            clean_poly = []
            if isinstance(polygon, list):
                for pt in polygon:
                    if isinstance(pt, (list, tuple)) and len(pt) >= 2:
                        clean_poly.append([float(pt[0]), float(pt[1])])
            if len(clean_poly) >= 3:
                # Close polygon if not closed
                if clean_poly[0] != clean_poly[-1]:
                    clean_poly.append(clean_poly[0])
                normalized_rooms.append({"name": name, "polygon": clean_poly})
    data["rooms"] = normalized_rooms

    # Normalize doors & windows
    for opening_key in ("doors", "windows"):
        clean_openings = []
        for op in data[opening_key]:
            if isinstance(op, dict) and "position" in op:
                pos = [float(op["position"][0]), float(op["position"][1])] if len(op["position"]) >= 2 else [0.0, 0.0]
                width = float(op.get("width", 0.9 if opening_key == "doors" else 1.2))
                wall_idx = int(op.get("wall_index", 0))
                clean_openings.append({"position": pos, "width": width, "wall_index": wall_idx})
        data[opening_key] = clean_openings

    data["ai_provider"] = provider
    data["ai_model"] = model_used
    return data


def analyze_with_gemini(image_bytes: bytes, mime_type: str) -> dict:
    """Analyze floor plan using Google Gemini Multimodal API."""
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured on the server.")

    from google import genai
    from google.genai import types

    opt_bytes, opt_mime = _optimize_image_bytes(image_bytes, mime_type)
    client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=90000))
    last_error: Optional[Exception] = None

    for model in GEMINI_MODELS:
        try:
            logger.info("Attempting floor plan recognition with Gemini model: %s", model)
            response = client.models.generate_content(
                model=model,
                contents=[types.Part.from_bytes(data=opt_bytes, mime_type=opt_mime), PROMPT],
                config=types.GenerateContentConfig(response_mime_type="application/json", temperature=0.1),
            )
            raw_text = _clean_json_text(response.text or "")
            if not raw_text:
                raise ValueError("Gemini returned empty response text.")
            blueprint = json.loads(raw_text)
            return _validate_and_normalize_blueprint(blueprint, provider="Google Gemini", model_used=model)
        except Exception as error:
            last_error = error
            logger.warning("Gemini model %s failed (%s)", model, type(error).__name__)
            time.sleep(0.3)

    raise FloorplanTemporarilyUnavailable(
        "Gemini recognition unavailable. Check server credentials, quota, and model access."
    )


def analyze_with_openai(image_bytes: bytes, mime_type: str) -> dict:
    """Analyze floor plan using OpenAI GPT-4o Vision API."""
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not configured on the server.")

    import openai

    opt_bytes, opt_mime = _optimize_image_bytes(image_bytes, mime_type)
    client = openai.OpenAI(api_key=api_key, timeout=90, max_retries=1)
    b64_image = base64.b64encode(opt_bytes).decode("utf-8")
    data_uri = f"data:{opt_mime};base64,{b64_image}"

    last_error: Optional[Exception] = None

    for model in OPENAI_MODELS:
        try:
            logger.info("Attempting floor plan recognition with OpenAI model: %s", model)
            response = client.chat.completions.create(
                model=model,
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": PROMPT},
                            {"type": "image_url", "image_url": {"url": data_uri, "detail": "high"}},
                        ],
                    }
                ],
                response_format={"type": "json_object"},
                temperature=0.1,
            )
            content = response.choices[0].message.content or "{}"
            raw_text = _clean_json_text(content)
            blueprint = json.loads(raw_text)
            return _validate_and_normalize_blueprint(blueprint, provider="OpenAI", model_used=model)
        except Exception as error:
            last_error = error
            logger.warning("OpenAI model %s failed (%s)", model, type(error).__name__)
            time.sleep(0.3)

    raise FloorplanTemporarilyUnavailable(
        "OpenAI recognition unavailable. Check server credentials, quota, and model access."
    )


def analyze_floorplan(image_bytes: bytes, mime_type: str, provider: str = "auto") -> dict:
    """Never substitute a sample house for a failed recognition request."""
    provider = (provider or "auto").strip().lower()
    if provider == "local":
        from computer_vision.infer import predict
        return predict(image_bytes)
    engines = {"gemini": analyze_with_gemini, "openai": analyze_with_openai}
    if provider not in (*engines, "auto"):
        raise ValueError("Provider must be auto, gemini, or openai.")
    candidates = list(engines.values()) if provider == "auto" else [engines[provider]]
    for engine in candidates:
        try:
            return engine(image_bytes, mime_type)
        except Exception:
            logger.warning("Recognition provider failed: %s", getattr(engine, "__name__", provider))
    raise FloorplanTemporarilyUnavailable(
        "Recognition failed. Check the selected provider's server key, quota and model access; no layout was generated."
    )
