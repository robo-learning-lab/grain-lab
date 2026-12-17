# Grain Lab

A store-bought AI called a peanut a "donut". So a team of kids taught their own AI to find lentils and peanuts.

![Grain Lab: the ready-made AI, grouping, labelling and training steps](docs-site/online/screenshot.png)

Built for a FIRST LEGO League team's seed-sorter idea. Everything runs on one Mac. Nothing is uploaded.

## What we did (Tue 16 Dec)

1. **Asked a ready-made AI.** It is a YOLO model that knows 80 everyday things. It called a peanut a "donut", because it had never seen one.
2. **Took 22 pictures.** Lentils and peanuts on white paper, under the camera.
3. **Grouped the grains.** The computer found every grain and put look-alikes in groups (by colour and size). We named the groups: Lentil, Peanut.
4. **Labelled them.** One button boxed and named every grain. We checked the boxes and fixed the wrong ones. Result: 504 grains (413 lentils, 91 peanuts).
5. **Trained our own AI.** 100 rounds (one round = one look at every picture), about 7 minutes on the Mac's GPU.
6. **Tested it.** Back in the Lab, we switched to "Our lentil AI".

## How it learned

The score (mAP50: how well its boxes match ours) after each round:

    Round   1  |                      0%
    Round  10  |####                 18%
    Round  20  |###########          53%
    Round  30  |###########          56%
    Round  40  |############         60%
    Round  50  |#############        64%
    Round  60  |##############       68%
    Round  70  |##############       69%
    Round  80  |##############       70%
    Round  90  |##############       71%
    Round 100  |##############       71%

Most learning happened in the first 20 rounds. After round 60 it was flat.

## What went wrong, and what's next

- Lentils were found well. **Peanuts only 2 of 7** on a test picture.
- Why: we had about 4 lentils for every peanut, so it practised lentils far more.
- We tested on pictures it had already learned from. New pictures will score lower.

Next:

1. Take about 10 more pictures with mostly peanuts.
2. Run a fair test on pictures it has never seen.
3. Sort for real: a fixed camera and a small arm or air puff that pushes bad grains away.

## The app

Six tabs:

1. **Flow**: an animated walk-through of how one picture travels from the camera to your rules.
2. **Objects**: the ready-made model (YOLO26n, 80 everyday things) draws boxes. After training, switch to **Our lentil AI**.
3. **Teach**: a tiny in-browser model: name two things, show examples, press Train. Memory only.
4. **Lab**: four steps. **Capture** pictures (＋ Take picture), **Group** the grains, **Label** (check and fix boxes), **Train** and test. You can also write three small rules (`isGrain`, `keepBox`, `labelBox`).
5. **Worksheet**: the team writes down what it tried, guessed and learned.
6. **Setup**: the address to open on other laptops, and which cameras are plugged in.

New here? Start with the introduction for your age:

- [Introduction for 6th grade and up](docs/intro-grade-6.md)
- [Introduction for 5th grade and younger](docs/intro-grade-5-and-younger.md)
- [Running a class demo](docs/class-demo.md)

## Privacy: what stays where

- Everything runs on one Mac on your own Wi-Fi. Nothing goes to the internet: no fonts, no analytics, no cloud.
- **No pictures are saved unless you press ＋ Take picture** in the Lab tab. Captures stay on this Mac (`captures/`, left out of git) until you press Delete. Nothing is ever uploaded.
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
| `train.py` | Trains our own model from the labelled pictures (about 7 minutes on the Mac's GPU) |
| `start.sh` | Starts both |
| `public/` | The page: `flow.js`, `objects.js`, `lab.js`, `snap.js`, `teach.js`, `worksheet.js` |

## Credits

- Lentil-sorting idea: Rojas Yana & Salcedo, *arXiv 2507.20531* (2025): black belt, 6 grain classes, 87.2% accuracy.
- Object model: YOLO26n by Ultralytics, trained on the COCO photo set (80 everyday things).
- FIRST® and FIRST LEGO League are trademarks of FIRST. This project is not made or endorsed by FIRST or LEGO.

## Guide

Read the online guide (the story, the steps and the results): https://claude.ai/artifact/DSM7zJ12L8Np9dsAC1QCf5

To run the full guide on this Mac (Mintlify):

    cd docs-site && npx mint@4.3.187 dev --port 8748 --no-open

then open http://localhost:8748/.
