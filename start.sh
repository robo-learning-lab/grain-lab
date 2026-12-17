#!/bin/sh
# Start Grain Lab: the camera app, plus the trained model (YOLO) if this Mac has it.
# Stop with Ctrl-C (stops both).
cd "$(dirname "$0")"
PY="${GRAIN_LAB_YOLO_PYTHON:-.venv/bin/python}"
export GRAIN_LAB_YOLO_PYTHON="$PY"  # server.py uses it to run train.py
if [ -x "$PY" ] && [ -f models/yolo26n.pt ]; then
  "$PY" yolo_sidecar.py & YOLO=$!
  trap 'kill $YOLO 2>/dev/null' EXIT INT TERM
else
  echo "No YOLO Python or model found: the Objects tab will say the model is not running."
fi
python3 server.py
