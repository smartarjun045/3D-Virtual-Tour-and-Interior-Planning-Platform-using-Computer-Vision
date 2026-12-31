"""Checkpoint inference and approximate geometry extraction; requires manual review."""
import io
import os
from pathlib import Path
import cv2
import numpy as np
import torch
from PIL import Image
from .model import FloorplanUNet


def predict(image_bytes):
    checkpoint_path = Path(os.environ.get("FLOORPLAN_CHECKPOINT", "computer_vision/runs/default/best.pt"))
    if not checkpoint_path.is_file():
        raise ValueError("Train the CubiCasa model first; no checkpoint is configured.")
    checkpoint = torch.load(checkpoint_path, map_location="cpu", weights_only=True)
    if checkpoint.get("smoke", True):
        raise ValueError("A smoke-test checkpoint cannot be used for recognition.")
    model = FloorplanUNet()
    model.load_state_dict(checkpoint["model"])
    model.eval()
    with Image.open(io.BytesIO(image_bytes)) as source:
        image = np.array(source.convert("RGB").resize((256, 256)), dtype=np.float32) / 255
    with torch.inference_mode():
        mask = model(torch.from_numpy(image).permute(2, 0, 1).unsqueeze(0)).argmax(1)[0].numpy().astype(np.uint8)
    wall_mask = (mask == 1).astype(np.uint8) * 255
    lines = cv2.HoughLinesP(wall_mask, 1, np.pi / 180, 15, minLineLength=10, maxLineGap=5)
    walls = [] if lines is None else [{"start": [int(x1), int(y1)], "end": [int(x2), int(y2)], "thickness": 0.15}
                                      for x1, y1, x2, y2 in lines[:, 0]][:500]
    rooms = []
    contours, _ = cv2.findContours((mask == 2).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for contour in contours:
        if cv2.contourArea(contour) < 30:
            continue
        polygon = cv2.approxPolyDP(contour, 1.5, True)[:, 0].tolist()
        if len(polygon) >= 3:
            rooms.append({"name": f"Room {len(rooms) + 1}", "polygon": polygon + [polygon[0]]})
    result = {"walls": walls, "rooms": rooms, "doors": [], "windows": [],
              "ai_provider": "CubiCasa5K local CNN", "ai_model": "FloorplanUNet",
              "requires_review": True, "coordinate_space": "256px uncalibrated"}
    for label, key, default_width in ((3, "doors", 0.9), (4, "windows", 1.2)):
        count, _, stats, centers = cv2.connectedComponentsWithStats((mask == label).astype(np.uint8))
        for index in range(1, count):
            if stats[index, cv2.CC_STAT_AREA] < 3 or not walls:
                continue
            position = centers[index]
            def distance(wall):
                a, b = np.array(wall["start"]), np.array(wall["end"])
                delta = b - a
                t = np.clip(np.dot(position - a, delta) / max(np.dot(delta, delta), 1), 0, 1)
                return np.linalg.norm(position - (a + t * delta))
            wall_index = min(range(len(walls)), key=lambda i: distance(walls[i]))
            if distance(walls[wall_index]) <= 12:
                result[key].append({"position": position.tolist(), "wall_index": wall_index, "width": default_width})
    from floorplan.structure import validate_structure
    return validate_structure(result)
