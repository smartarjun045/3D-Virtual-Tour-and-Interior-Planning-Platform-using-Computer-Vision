"""Prepare 1,300 unique annotated samples using CubiCasa's official SVG reader.

Supply --parser-repo pointing at a checkout of https://github.com/CubiCasa/CubiCasa5k.
No test samples are read by the training program.
"""
import argparse
import hashlib
import json
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image


def prepare(root, output, parser_repo, seed=42):
    sys.path.insert(0, str(Path(parser_repo).resolve()))
    from floortrans.loaders.house import House

    root, output = Path(root).resolve(), Path(output).resolve()
    if (output / "manifest.json").exists():
        raise ValueError("Manifest already exists; preserve the frozen split or use a new output folder.")
    records, rejected, hashes = [], [], set()
    candidates = sorted(root.rglob("model.svg"))
    random.Random(seed).shuffle(candidates)
    output.mkdir(parents=True, exist_ok=True)
    for svg in candidates:
        if len(records) == 1300:
            break
        image_path = svg.parent / "F1_scaled.png"
        try:
            with Image.open(image_path) as source:
                image = source.convert("RGB")
                digest = hashlib.sha256(image.tobytes()).hexdigest()
                if digest in hashes:
                    raise ValueError("Duplicate image")
                # Official semantic planes: room labels and icon labels.
                labels = House(str(svg), image.height, image.width).get_segmentation_tensor()
                rooms, icons = np.asarray(labels[0]), np.asarray(labels[1])
                mask = np.zeros(rooms.shape, dtype=np.uint8)
                mask[(rooms >= 3) & (rooms != 8)] = 2
                mask[rooms == 2] = 1
                mask[icons == 2] = 3
                mask[icons == 1] = 4
                if mask.shape != (image.height, image.width) or not np.any(mask == 1):
                    raise ValueError("Invalid or empty structural annotation")
                sample_id = f"{len(records):04d}"
                image.resize((256, 256), Image.Resampling.BILINEAR).save(output / f"{sample_id}.png")
                Image.fromarray(mask).resize((256, 256), Image.Resampling.NEAREST).save(output / f"{sample_id}_mask.png")
                records.append({"id": sample_id, "source": str(svg.relative_to(root)), "sha256": digest})
                hashes.add(digest)
        except Exception as error:
            rejected.append({"source": str(svg), "error": str(error)})
    (output / "validation.json").write_text(json.dumps({"valid": len(records), "rejected": rejected}, indent=2))
    if len(records) != 1300:
        raise ValueError(f"Need 1300 valid unique image/SVG pairs; found {len(records)}. See validation.json.")
    random.Random(seed).shuffle(records)
    manifest = {"seed": seed, "classes": ["background", "wall", "room", "door", "window"],
                "train": records[:1040], "validation": records[1040:1170], "test": records[1170:]}
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print("Verified and froze 1040 training / 130 validation / 130 test samples.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True)
    parser.add_argument("--output", default="computer_vision/data")
    parser.add_argument("--parser-repo", required=True)
    args = parser.parse_args()
    prepare(args.root, args.output, args.parser_repo)
