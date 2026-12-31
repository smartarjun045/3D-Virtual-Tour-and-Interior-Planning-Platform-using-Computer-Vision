"""Explicit live smoke check. Sends only a generated two-room test drawing."""
import io
import json
from dotenv import load_dotenv
from PIL import Image, ImageDraw

load_dotenv()
from floorplan.ai_scan import analyze_floorplan

if __name__ == "__main__":
    image = Image.new("RGB", (400, 300), "white")
    drawing = ImageDraw.Draw(image)
    drawing.rectangle((20, 20, 380, 280), outline="black", width=5)
    drawing.line((200, 20, 200, 280), fill="black", width=5)
    drawing.text((50, 120), "Living", fill="black")
    drawing.text((250, 120), "Bedroom", fill="black")
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    for provider in ("gemini", "openai"):
        try:
            result = analyze_floorplan(buffer.getvalue(), "image/png", provider)
            print(json.dumps({"provider": provider, "status": "success", "walls": len(result["walls"]),
                              "rooms": len(result["rooms"]), "model": result["ai_model"]}), flush=True)
        except Exception as error:
            print(json.dumps({"provider": provider, "status": "unavailable", "error_type": type(error).__name__}), flush=True)
