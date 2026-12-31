import json
import logging
import os
from pathlib import Path
from typing import Optional

from workspace_api import current_user
from fastapi import Depends, APIRouter, File, Form, HTTPException, Query, UploadFile
from starlette.concurrency import run_in_threadpool
from PIL import Image, UnidentifiedImageError
import io

from .ai_scan import (
    FloorplanTemporarilyUnavailable,
    analyze_floorplan,
    GEMINI_MODELS,
    OPENAI_MODELS,
)

router = APIRouter(prefix="/api/floorplan", tags=["floorplan"])
logger = logging.getLogger(__name__)

DIRECT_AI_FORMATS = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}
CONVERSION_REQUIRED_FORMATS = {".rvt", ".ifc", ".skp", ".dwg", ".dxf"}


@router.get("/metrics")
async def get_metrics():
    path = Path(__file__).resolve().parent.parent / "computer_vision/runs/default/test_metrics.json"
    if not path.is_file():
        return {"status": "not_evaluated"}
    try:
        return {"status": "evaluated", "metrics": json.loads(path.read_text())}
    except (ValueError, OSError):
        return {"status": "not_evaluated"}


@router.get("/status")
async def get_status():
    gemini_key = bool(os.environ.get("GEMINI_API_KEY"))
    openai_key = bool(os.environ.get("OPENAI_API_KEY"))
    return {
        "status": "online",
        "providers": {
            "gemini": {
                "configured": gemini_key,
                "models": list(GEMINI_MODELS),
                "primary": GEMINI_MODELS[0],
            },
            "openai": {
                "configured": openai_key,
                "models": list(OPENAI_MODELS),
                "primary": OPENAI_MODELS[0],
            },
        },
        "supported_formats": sorted(list(DIRECT_AI_FORMATS | CONVERSION_REQUIRED_FORMATS)),
    }


@router.post("/analyze", dependencies=[Depends(current_user)])
async def analyze(
    file: UploadFile = File(...),
    provider: Optional[str] = Form("auto"),
):
    extension = Path(file.filename or "").suffix.lower()
    if extension not in DIRECT_AI_FORMATS | CONVERSION_REQUIRED_FORMATS:
        raise HTTPException(400, "Supported formats: .rvt, .ifc, .skp, .dwg, .dxf, .pdf, .jpg, .png, .webp.")
    if extension in CONVERSION_REQUIRED_FORMATS:
        raise HTTPException(
            422,
            f"{extension} was uploaded successfully, but this server needs a BIM/CAD converter to render it as a plan image before AI can analyze it. Export it to PDF or JPG, or configure a {extension[1:].upper()} conversion service.",
        )
    image_bytes = await file.read(20 * 1024 * 1024 + 1)
    if len(image_bytes) > 20 * 1024 * 1024:
        raise HTTPException(413, "Maximum upload size is 20 MB.")
    if not image_bytes:
        raise HTTPException(400, "The uploaded image is empty.")
    try:
        mime_type = "application/pdf" if extension == ".pdf" else (file.content_type or "image/jpeg")
        if extension == ".pdf":
            try:
                import pymupdf as fitz
            except ImportError as error:
                raise HTTPException(503, "PDF rendering is unavailable. Install PyMuPDF on the backend or upload a PNG/JPG plan.") from error
            with fitz.open(stream=image_bytes, filetype="pdf") as document:
                if len(document) != 1:
                    raise ValueError("Upload a single floor-plan PDF page.")
                page = document[0]
                factor = min(2, 4096 / max(page.rect.width, page.rect.height))
                image_bytes = page.get_pixmap(matrix=fitz.Matrix(factor, factor)).tobytes("png")
                mime_type = "image/png"
        else:
            with Image.open(io.BytesIO(image_bytes)) as image:
                if image.width * image.height > 40_000_000:
                    raise ValueError("Image exceeds 40 megapixels.")
                image.verify()
        return await run_in_threadpool(analyze_floorplan, image_bytes, mime_type, provider=provider or "auto")
    except json.JSONDecodeError as error:
        raise HTTPException(502, "AI engine returned an invalid floor-plan response.") from error
    except (UnidentifiedImageError, Image.DecompressionBombError) as error:
        raise HTTPException(400, "Invalid or oversized image. Upload a readable floor plan.") from error
    except ValueError as error:
        raise HTTPException(400, str(error)) from error
    except FloorplanTemporarilyUnavailable as error:
        raise HTTPException(503, str(error)) from error
    except HTTPException:
        raise
    except Exception as error:
        logger.exception("Floor-plan analysis failed (format=%s, provider=%s)", extension, provider)
        raise HTTPException(500, "Floor-plan analysis failed. Check server logs.") from error
