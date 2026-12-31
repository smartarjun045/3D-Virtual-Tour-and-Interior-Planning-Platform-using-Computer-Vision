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
