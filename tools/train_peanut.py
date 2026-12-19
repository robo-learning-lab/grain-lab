#!/usr/bin/env python3
"""Grain Lab: train a 'peanut or not' model from the team's labelled pictures. Local only.

Every box labelled Peanut stays 'peanut'; every other kind (lentil, bad lentil, not a peanut)
becomes 'not peanut'. A few pictures are held back and never trained on, so the score is a fair test.
Usage: python3 tools/train_peanut.py --captures <folder with .jpg + .txt> --work <scratch folder>
Writes web/model/peanut.onnx and web/model/peanut.json.
"""
import argparse, json, os, random, shutil, time
from pathlib import Path

os.environ.setdefault("YOLO_OFFLINE", "1")
from ultralytics import YOLO  # noqa: E402

HERE = Path(__file__).resolve().parent.parent
NAMES = ["peanut", "not peanut"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--captures", required=True)
    ap.add_argument("--work", required=True)
    ap.add_argument("--base", default=str(HERE / "models" / "yolo26n.pt"))
    ap.add_argument("--epochs", type=int, default=100)
    ap.add_argument("--hold", type=int, default=4, help="pictures kept back for the fair test")
    a = ap.parse_args()
    caps, work = Path(a.captures), Path(a.work)
    kinds = json.loads((caps.parent / "data" / "classes.json").read_text())
    peanut = [k.lower() for k in kinds].index("peanut")

    pics = [p for p in sorted(caps.glob("*.jpg")) if (caps / (p.stem + ".txt")).exists() and (caps / (p.stem + ".txt")).read_text().strip()]
    random.Random(7).shuffle(pics)
    split = {"val": pics[:a.hold], "train": pics[a.hold:]}
    shutil.rmtree(work, ignore_errors=True)
    count = {"peanut": 0, "not peanut": 0}
    for part, group in split.items():
        (work / part / "images").mkdir(parents=True)
        (work / part / "labels").mkdir(parents=True)
        for p in group:
            shutil.copy(p, work / part / "images" / p.name)
            rows = []
            for r in (caps / (p.stem + ".txt")).read_text().split("\n"):
                if not r.strip():
                    continue
                c, *box = r.split()
                k = 0 if int(c) == peanut else 1
                if part == "train":
                    count[NAMES[k]] += 1
                rows.append(" ".join([str(k), *box]))
            (work / part / "labels" / (p.stem + ".txt")).write_text("\n".join(rows) + "\n")
    yaml = work / "data.yaml"
    yaml.write_text(f"path: {work}\ntrain: train/images\nval: val/images\nnames:\n  0: peanut\n  1: not peanut\n")

    model = YOLO(a.base)
    model.train(data=str(yaml), epochs=a.epochs, imgsz=640, batch=4, device=os.environ.get("GRAIN_LAB_YOLO_DEVICE", "mps"),
                project=str(work / "runs"), name="peanut", exist_ok=True, plots=False, verbose=False, workers=0,
                mosaic=1.0, fliplr=0.5, flipud=0.5, degrees=15)
    best = YOLO(str(work / "runs" / "peanut" / "weights" / "best.pt"))
    m = best.val(data=str(yaml), split="val", device=os.environ.get("GRAIN_LAB_YOLO_DEVICE", "mps"), plots=False, verbose=False)
    onnx = Path(best.export(format="onnx", imgsz=640))
    out = HERE / "web" / "model"
    shutil.copy(onnx, out / "peanut.onnx")
    info = {"names": NAMES, "trained_at": time.strftime("%Y-%m-%d"), "train_pictures": len(split["train"]),
            "test_pictures": len(split["val"]), "boxes": count, "map50_test": round(float(m.box.map50), 3),
            "per_kind_map50_test": {NAMES[i]: round(float(v), 3) for i, v in enumerate(m.box.ap50)}}
    (out / "peanut.json").write_text(json.dumps(info, indent=1))
    print(json.dumps(info, indent=1))


if __name__ == "__main__":
    main()
