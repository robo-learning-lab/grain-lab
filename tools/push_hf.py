#!/usr/bin/env python3
"""Publish a verified team export to an existing Hugging Face model repo."""
import argparse
import hashlib
import json
import os
from pathlib import Path

MODELS = Path(__file__).resolve().parents[1] / "models"


def artifacts():
    model = MODELS / "team.onnx"
    metadata = MODELS / "team.json"
    if MODELS.is_symlink() or any(p.is_symlink() or not p.is_file() for p in (model, metadata)):
        raise ValueError("Expected regular local team.onnx and team.json files")
    info = json.loads(metadata.read_text())
    # Use these exact bytes for the commit even if another export finishes.
    weights = model.read_bytes()
    if not weights or hashlib.sha256(weights).hexdigest() != info["sha256"]:
        raise ValueError("Team model does not match its export metadata")
    card = f"""# Grain Lab team model

Trained by a kids team. Pictures stay on the Mac.

- Classes: {', '.join(info['classes'])}
- Pictures: {info['pictures']}
- Trained: {info['trained_at']}

Use this ONNX model with 640 × 640 input for classroom experiments.
"""
    public = {k: info[k] for k in ("pictures", "trained_at", "classes")}
    return {"team.onnx": weights, "team.json": json.dumps(public).encode(), "README.md": card.encode()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True, help="owner/model-name")
    args = parser.parse_args()
    token = os.environ.get("HF_TOKEN")
    if not token:
        parser.error("Set HF_TOKEN to publish")
    from huggingface_hub import CommitOperationAdd, HfApi

    operations = [CommitOperationAdd(path_in_repo=name, path_or_fileobj=data)
                  for name, data in artifacts().items()]
    HfApi(token=token).create_commit(repo_id=args.repo, repo_type="model",
                                     operations=operations, commit_message="Update Grain Lab team model")


if __name__ == "__main__":
    main()
