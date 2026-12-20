#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
python=${GRAIN_LAB_YOLO_PYTHON:-.venv/bin/python}
if [ ! -x "$python" ] && [ -z "${GRAIN_LAB_YOLO_PYTHON:-}" ]; then
    python=python3
fi
"$python" train.py
if [ -n "${HF_REPO:-}" ]; then
    "$python" tools/push_hf.py --repo "$HF_REPO"
fi
