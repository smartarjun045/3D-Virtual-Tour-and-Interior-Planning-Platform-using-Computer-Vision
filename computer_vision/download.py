"""Download the user-selected Kaggle dataset into an ignored workspace cache."""
import os
from pathlib import Path

root = Path(__file__).resolve().parent
os.environ["KAGGLEHUB_CACHE"] = str(root / "downloads")

if __name__ == "__main__":
    import kagglehub
    path = kagglehub.dataset_download("qmarva/cubicasa5k")
    (root / "dataset_path.local").write_text(path)
    print(f"Dataset downloaded to: {path}", flush=True)
