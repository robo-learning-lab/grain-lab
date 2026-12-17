# Grain Lab

A live camera plus a see-through layer that kids program themselves, built for a
FIRST LEGO League team's seed-sorter idea (find good and bad lentils on black paper).

It has six tabs:

1. **Flow**: an animated walk-through of how one picture travels from the camera to your rules.
2. **Objects**: a trained model (YOLO26n, 80 everyday things) draws boxes around what it sees. The tab shows which model is running.
3. **Teach**: kids train their own tiny model: name two things, show examples, press Train, test it. Memory only.
4. **Lab**: you write three small rules (`isGrain`, `keepBox`, `labelBox`) and see them run on the live camera.
5. **Worksheet**: the team writes down what it tried, guessed and learned.
6. **Setup**: the address to open on other laptops, and which cameras are plugged in.

New here? Start with the introduction for your age:

- [Introduction for 6th grade and up](docs/intro-grade-6.md)
- [Introduction for 5th grade and younger](docs/intro-grade-5-and-younger.md)
- [Running a class demo](docs/class-demo.md)

## Privacy: what stays where

- Everything runs on one Mac on your own Wi-Fi. Nothing goes to the internet: no fonts, no analytics, no cloud.
- **No pictures are saved unless you press 📸 Capture** in the Lab tab. Captures stay on this Mac (`captures/`, left out of git) until you press Delete. Nothing is ever uploaded.
- The camera password stays on the Mac and is never sent to a browser.
- The Teach tab keeps its examples (16 coloured squares each) in the page's memory only. Reload and they are gone.
- The only things written to disk are the rules kids save (`layers/`) and the worksheet (`data/`). Both are left out of git.
- Only **external** cameras are used: a Wyze camera on the Wi-Fi, or a USB camera plugged into the Mac (for example a Logitech).
  Built-in laptop cameras are left out on purpose.

## Run it

You need a Mac with `python3` and `ffmpeg` (`brew install ffmpeg`).

    ./start.sh

Then open `http://localhost:8730/` on the Mac, or the address shown in the Setup tab on any laptop on the same Wi-Fi.

### Camera

- **USB camera:** plug it in. It shows up in the camera list in the Lab tab.
- **Wyze camera:** put its RTSP address in `~/.config/fll-seed/wyze.env` on the Mac:

      WYZE_RTSP_URL=rtsp://USER:PASSWORD@CAMERA-IP:8554/video1_unicast

  If the camera gets a new address on a new Wi-Fi, Grain Lab looks for it by itself.
  Turn **night vision off** in the Wyze app, or the picture turns grey and colour rules stop working.

### The Objects tab (optional)

The Objects tab needs a Python with [Ultralytics](https://docs.ultralytics.com/) and a small YOLO model file:

    python3 -m venv .venv && .venv/bin/pip install ultralytics
    mkdir -p models   # put yolo26n.pt here (download it once from Ultralytics)
    GRAIN_LAB_YOLO_PYTHON=.venv/bin/python ./start.sh

Without it, Grain Lab still works and the Objects tab says the model is not running.
The model runs on the Mac's GPU, reads the same camera picture in memory, and saves nothing.

## Files

| File | What it does |
|---|---|
| `server.py` | Shares one camera with every laptop, serves the page, saves rules and the worksheet |
| `yolo_sidecar.py` | Runs the trained model on the newest camera picture (memory only) |
| `start.sh` | Starts both |
| `public/` | The page: `flow.js`, `objects.js`, `lab.js`, `worksheet.js` |

## Credits

- Lentil-sorting idea: Rojas Yana & Salcedo, *arXiv 2507.20531* (2025): black belt, 6 grain classes, 87.2% accuracy.
- Object model: YOLO26n by Ultralytics, trained on the COCO photo set (80 everyday things).
- FIRST® and FIRST LEGO League are trademarks of FIRST. This project is not made or endorsed by FIRST or LEGO.

## Guide (Mintlify docs, local only)

The class guide lives in `docs-site/` (Mintlify). Run it on this Mac only:

    cd docs-site && npx mint@4.3.187 dev --port 8748 --no-open

then open http://localhost:8748/. Nothing is published.
