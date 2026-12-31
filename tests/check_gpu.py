"""Tensor execution check only: synthetic tensors do not count as dataset training."""
import json
import torch
from computer_vision.model import FloorplanUNet

if __name__ == "__main__":
    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = FloorplanUNet().to(device)
    inputs = torch.zeros(1, 3, 256, 256, device=device)
    labels = torch.zeros(1, 256, 256, dtype=torch.long, device=device)
    outputs = model(inputs)
    loss = torch.nn.functional.cross_entropy(outputs, labels)
    loss.backward()
    if device == "cuda":
        torch.cuda.synchronize()
    print(json.dumps({"device": device, "shape": list(outputs.shape), "finite_loss": bool(torch.isfinite(loss)),
                      "purpose": "Tensor smoke check only; no dataset training or accuracy evaluation"}))
