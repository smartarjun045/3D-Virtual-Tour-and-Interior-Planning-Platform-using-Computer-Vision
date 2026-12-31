"""Train using train/validation only; test evaluation is an explicit separate command."""
import argparse
import hashlib
import json
import random
import time
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from torch.utils.data import Dataset, DataLoader
from .model import FloorplanUNet


class Plans(Dataset):
    def __init__(self, root, records, augment=False):
        self.root, self.records, self.augment = Path(root), records, augment

    def __len__(self):
        return len(self.records)

    def __getitem__(self, index):
        name = self.records[index]["id"]
        with Image.open(self.root / f"{name}.png") as source:
            image = np.array(source.convert("RGB"), dtype=np.float32) / 255
        with Image.open(self.root / f"{name}_mask.png") as source:
            mask = np.array(source, dtype=np.int64)
        if self.augment:
            turns = random.randrange(4)
            image, mask = np.rot90(image, turns), np.rot90(mask, turns)
            if random.random() < 0.5:
                image, mask = np.fliplr(image), np.fliplr(mask)
        return torch.from_numpy(image.copy()).permute(2, 0, 1), torch.from_numpy(mask.copy())


def metrics(matrix):
    matrix = matrix.double()
    tp = matrix.diag()
    actual, predicted = matrix.sum(1), matrix.sum(0)
    union = actual + predicted - tp
    precision = tp / predicted.clamp_min(1)
    recall = tp / actual.clamp_min(1)
    dice = 2 * tp / (actual + predicted).clamp_min(1)
    iou = tp / union.clamp_min(1)
    return {"accuracy": (tp.sum() / matrix.sum().clamp_min(1)).item(),
            "precision": precision.tolist(), "recall": recall.tolist(),
            "f1": dice.tolist(), "dice": dice.tolist(), "iou": iou.tolist(),
            "mean_iou": iou[union > 0].mean().item() if (union > 0).any() else 0,
            "confusion_matrix": matrix.long().tolist()}


def evaluate(model, loader, device):
    model.eval()
    matrix = torch.zeros(5, 5, dtype=torch.int64)
    started = time.perf_counter()
    with torch.inference_mode():
        for image, target in loader:
            prediction = model(image.to(device, non_blocking=True)).argmax(1).cpu()
            matrix += torch.bincount((target * 5 + prediction).flatten(), minlength=25).reshape(5, 5)
    return {**metrics(matrix), "seconds": time.perf_counter() - started}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", default="computer_vision/data")
    parser.add_argument("--output", default="computer_vision/runs/default")
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--batch-size", type=int, default=2)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--device", choices=["auto", "cpu", "cuda"], default="auto")
    parser.add_argument("--evaluate-test", action="store_true")
    parser.add_argument("--smoke", action="store_true", help="One epoch using eight real training samples; separate checkpoint.")
    parser.add_argument("--patience", type=int, default=6, help="Stop after this many epochs without validation IoU improvement.")
    args = parser.parse_args()
    torch.manual_seed(42)
    random.seed(42)
    np.random.seed(42)
    device = "cuda" if args.device == "auto" and torch.cuda.is_available() else ("cpu" if args.device == "auto" else args.device)
    manifest_path = Path(args.data) / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    fingerprint = hashlib.sha256(manifest_path.read_bytes()).hexdigest()
    sets = [set(row["sha256"] for row in manifest[key]) for key in ("train", "validation", "test")]
    if [len(group) for group in sets] != [1040, 130, 130] or any(sets[i] & sets[j] for i, j in ((0, 1), (0, 2), (1, 2))):
        raise ValueError("Invalid split sizes or overlapping samples.")
    output = Path(args.output) / ("smoke" if args.smoke else "")
    output.mkdir(parents=True, exist_ok=True)
    model = FloorplanUNet().to(device)

    def loader(key, augment=False):
        records = manifest[key]
        if args.smoke:
            records = records[:8]
        return DataLoader(Plans(args.data, records, augment), batch_size=args.batch_size,
                          shuffle=augment, num_workers=args.workers, pin_memory=device == "cuda")

    if args.evaluate_test:
        if args.smoke:
            raise ValueError("Smoke runs cannot evaluate the reserved test set.")
        checkpoint = torch.load(output / "best.pt", map_location=device, weights_only=True)
        if checkpoint["manifest_sha256"] != fingerprint:
            raise ValueError("Checkpoint and dataset manifest do not match.")
        model.load_state_dict(checkpoint["model"])
        result = evaluate(model, loader("test"), device)
        result["classes"] = manifest["classes"]
        (output / "test_metrics.json").write_text(json.dumps(result, indent=2))
        print(json.dumps(result))
        return
    training, validation = loader("train", True), loader("validation")
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.001)
    # Balance rare openings using training labels only, never validation/test labels.
    counts = np.zeros(5, dtype=np.float64)
    for record in manifest["train"][:8] if args.smoke else manifest["train"]:
        with Image.open(Path(args.data) / f'{record["id"]}_mask.png') as source:
            counts += np.bincount(np.asarray(source).flatten(), minlength=5)
    weights = 1 / np.sqrt(np.maximum(counts / counts.sum(), 0.001))
    weights /= weights.mean()
    loss_fn = torch.nn.CrossEntropyLoss(weight=torch.tensor(weights, dtype=torch.float32, device=device))
    best, history, stale = -1, [], 0
    # GTX 1650: float32 is the conservative default; mixed precision is optional future tuning.
    for epoch in range(1 if args.smoke else args.epochs):
        started, total = time.perf_counter(), 0
        model.train()
        for batch, (image, target) in enumerate(training):
            optimizer.zero_grad(set_to_none=True)
            loss = loss_fn(model(image.to(device, non_blocking=True)), target.to(device, non_blocking=True))
            loss.backward()
            optimizer.step()
            total += loss.item()
            if (batch + 1) % 100 == 0:
                print(json.dumps({"epoch": epoch + 1, "batch": batch + 1, "batches": len(training)}), flush=True)
        if device == "cuda":
            torch.cuda.synchronize()
        train_seconds = time.perf_counter() - started
        result = evaluate(model, validation, device)
        row = {"epoch": epoch + 1, "loss": total / len(training), "train_seconds": train_seconds,
               "device": device, "gpu_peak_bytes": torch.cuda.max_memory_allocated() if device == "cuda" else 0,
               "validation": result}
        history.append(row)
        if result["mean_iou"] > best:
            best = result["mean_iou"]
            stale = 0
            torch.save({"model": model.state_dict(), "manifest_sha256": fingerprint,
                        "classes": manifest["classes"], "smoke": args.smoke, "epoch": epoch + 1}, output / "best.pt")
        else:
            stale += 1
        (output / "history.json").write_text(json.dumps(history, indent=2))
        print(json.dumps(row), flush=True)
        if stale >= args.patience:
            print("Stopped after validation IoU plateau.", flush=True)
            break


if __name__ == "__main__":
    main()
