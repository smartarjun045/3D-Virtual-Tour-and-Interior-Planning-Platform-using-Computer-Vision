import os

from fastapi import FastAPI
from dotenv import load_dotenv
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()
from github_auth import router as github_auth_router
from floorplan.router import router as floorplan_router
allowed_origins = [
    origin.strip().rstrip("/")
    for origin in os.environ.get(
        "CORS_ORIGINS",
        "https://smartarjun045.github.io,http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]

app = FastAPI(
    title="3D Interior Planning Platform API",
    description="Multimodal Computer Vision Floorplan Recognition, 3D Geometry Synthesis, and Spatial Interior Planning Engine",
    version="1.0.0"
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
app.include_router(floorplan_router)
app.include_router(github_auth_router)

from workspace_api import router as workspace_router
app.include_router(workspace_router)

@app.middleware("http")
async def private_responses(request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/workspace"):
        response.headers["Cache-Control"] = "no-store"
    return response


if os.getenv("PLANNER_TRANSFER_URL"):
    from threading import Thread
    from fastapi.responses import JSONResponse
    from planner_move import prepare, wait_for_cutover

    transfer = (os.environ["DATABASE_URL"], os.environ["PLANNER_TRANSFER_URL"])
    try:
        prepare(*transfer)
    except Exception as exc:
        raise RuntimeError("Workspace preflight stopped: " + type(exc).__name__) from None

    @app.middleware("http")
    async def maintenance(request, call_next):
        if request.url.path == "/api/floorplan/status":
            return await call_next(request)
        return JSONResponse(
            {"detail": "Workspace maintenance in progress. Please retry shortly."},
            status_code=503, headers={"Retry-After": "60", "Cache-Control": "no-store"}
        )

    Thread(target=wait_for_cutover, args=transfer, daemon=True).start()
