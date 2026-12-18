#!/usr/bin/env python3
"""Grain Lab: train our own lentil model from the labelled captures. Local only.

Takes every picture in captures/ that has labels (same name, .txt), starts from the
small YOLO26n model, and trains it on this Mac's GPU. Writes progress to
data/train.json and the finished model to models/lentils.pt. Nothing is uploaded.
"""
import json, os, shutil, time
from pathlib import Path

os.environ.setdefault("YOLO_OFFLINE", "1")
from ultralytics import YOLO  # noqa: E402

HERE = Path(__file__).resolve().parent
CAPS, DATA, MODELS = HERE / "captures", HERE / "data", HERE / "models"
SET = DATA / "lentil-set"
STATUS = DATA / "train.json"
KINDS = DATA / "classes.json"  # the label kinds from the Lab page; a kind's number is its place in the list
NAMES = [n.lower() for n in json.loads(KINDS.read_text())] if KINDS.exists() else ["lentil", "peanut", "bad lentil"]
EPOCHS = int(os.environ.get("GRAIN_LAB_EPOCHS", "100"))


def status(**kw):
    DATA.mkdir(exist_ok=True)
    STATUS.write_text(json.dumps({"t": time.time(), **kw}))


def main():
    pics = [p for p in sorted(CAPS.glob("*.jpg")) if (CAPS / (p.stem + ".txt")).exists() and (CAPS / (p.stem + ".txt")).read_text().strip()]
    if not pics:
        return status(state="error", msg="No labelled pictures yet. Label one in step C first.")
    shutil.rmtree(SET, ignore_errors=True)
    for part in ("images", "labels"):
        (SET / part).mkdir(parents=True)
    for p in pics:  # a copy, so training never touches the originals
        shutil.copy(p, SET / "images" / p.name)
        shutil.copy(CAPS / (p.stem + ".txt"), SET / "labels" / (p.stem + ".txt"))
    yaml = SET / "data.yaml"
    # Few pictures: train and check on the same set (fine for a class demo, say so on the page).
    yaml.write_text(f"path: {SET}\ntrain: images\nval: images\nnames:\n" + "".join(f"  {i}: {n}\n" for i, n in enumerate(NAMES)))
    status(state="running", epoch=0, of=EPOCHS, pictures=len(pics))
    model = YOLO(str(MODELS / "yolo26n.pt"))
    model.add_callback("on_train_epoch_end", lambda tr: status(state="running", epoch=tr.epoch + 1, of=EPOCHS, pictures=len(pics)))
    model.train(data=str(yaml), epochs=EPOCHS, imgsz=640, batch=4, device=os.environ.get("GRAIN_LAB_YOLO_DEVICE", "mps"),
                project=str(DATA / "runs"), name="lentils", exist_ok=True, plots=False, verbose=False, workers=0,
                mosaic=1.0, fliplr=0.5, flipud=0.5, degrees=15)
    best = DATA / "runs" / "lentils" / "weights" / "best.pt"
    shutil.copy(best, MODELS / "lentils.pt")
    status(state="done", epoch=EPOCHS, of=EPOCHS, pictures=len(pics))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # show the problem on the page instead of failing silently
        status(state="error", msg=str(e)[:300])
        raise
