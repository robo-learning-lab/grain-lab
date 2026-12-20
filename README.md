# Grain Lab

A store-bought AI called a peanut a "donut". So a team of kids taught their own AI to find lentils and peanuts.

![Grain Lab: the ready-made AI, grouping, labelling and training steps](docs-site/online/screenshot.png)

Built for a FIRST LEGO League team's seed-sorter idea. There are two parts:

| Part | Where | Who uses it |
|---|---|---|
| **The website** (Try, Make, Learn, Models) | https://grainlab.twirbo.com, code in `web/` | Kids, on any phone or laptop |
| **The Mac Team Lab** (camera, labelling, training) | One Mac, `./start.sh`, code in `public/` and `server.py` | The team and the coach, on the home Wi-Fi |

The three things a kid can do:

1. **Try the team model**: show it a picture, it draws boxes. Nothing learns, nothing is saved.
2. **Make your own model**: take pictures, draw boxes, train a new model in the browser. The team model does not change.
3. **Add to the team model**: download your pictures and boxes, give the file to the coach. The coach retrains the team model on the Mac.

## Set up on a new Mac

Do these steps once. They take about 15 minutes.

1. **Install the tools.** Open Terminal and run:

   ```
   xcode-select --install          # git (skip if it says it is already installed)
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"   # Homebrew (skip if `brew` works)
   brew install python ffmpeg
   ```

2. **Get the code.**

   ```
   cd ~ && mkdir -p github && cd github
   git clone https://github.com/robo-learning-lab/grain-lab.git
   cd grain-lab
   git checkout feat/one-place      # newest work; use main after PR #14 is merged
   ```

3. **Install the AI library** (Ultralytics, for the Objects tab and for training, plus `onnx` and `onnxslim`, which training needs to save the browser model; it works offline and without them the last step of Train fails):

   ```
   python3 -m venv .venv
   .venv/bin/pip install ultralytics onnx onnxslim
   ```

4. **Get the ready-made model** (YOLO26n, about 6 MB, downloaded once):

   ```
   mkdir -p models
   cd models && ../.venv/bin/python -c "from ultralytics import YOLO; YOLO('yolo26n.pt')" && cd ..
   ls models/yolo26n.pt             # must exist
   ```

5. **Connect a camera.** Use an external camera only.
   - **USB camera** (for example a Logitech): plug it in. Nothing else to do.
   - **Wyze camera on Wi-Fi:** make the file `~/.config/fll-seed/wyze.env` with one line:

     ```
     WYZE_RTSP_URL=rtsp://USER:PASSWORD@CAMERA-IP:8554/video1_unicast
     ```

     Keep this file on the Mac. Never commit it or send it. Turn **night vision off** in the Wyze app.

6. **Copy the team's work from the old Mac** (optional). These folders are not in git, so copy them by AirDrop or a USB stick into the new `grain-lab` folder:

   | Folder | What is in it |
   |---|---|
   | `captures/` | The team's pictures and their boxes (`.jpg` + `.txt`) |
   | `data/` | Label kinds (`classes.json`), the worksheet, training progress |
   | `models/` | The trained team model (`lentils.pt`, `team.onnx`) and `history/` |
   | `layers/` | The rules the kids wrote |

   Without them the app still works, but it starts with no pictures and no trained team model.

7. **Start it.**

   ```
   ./start.sh
   ```

   Open http://localhost:8730/ on this Mac. The **Setup** tab shows the address for other laptops on the same Wi-Fi. Stop with Ctrl-C.

8. **Check it works.**
   - The camera picture shows in the Lab tab. The camera is off until a page is open, so a check from Terminal (`curl localhost:8730/frame.jpg`) says "no picture yet" until you open http://localhost:8730/ first. The first time, macOS may ask to let Terminal use the camera: choose Allow.
   - The Objects tab draws boxes (if it says "the model is not running", check steps 3 and 4). With only the ready-made model it names everyday things (person, cup, carrot), not lentils. That is right.
   - After step 6, the Objects tab has **Our lentil AI**, which knows lentils and peanuts.
   - Checked on a fresh Mac on 20 Dec 2026 (macOS, Python 3.15 from Homebrew, Logitech 4K USB camera): steps 1 to 5 and 7 ran as written.

Settings you can change (put them before `./start.sh`, for example `GRAIN_LAB_PORT=8740 ./start.sh`):

| Setting | Default | What it does |
|---|---|---|
| `GRAIN_LAB_PORT` | `8730` | Port of the Mac app |
| `GRAIN_LAB_CAMERA` | Wyze if set, else the first USB camera | Which camera to use |
| `GRAIN_LAB_YOLO_PYTHON` | `.venv/bin/python` | Python that has Ultralytics |
| `GRAIN_LAB_YOLO_DEVICE` | `mps` (Mac GPU) | Use `cpu` on a Mac without Apple silicon |
| `GRAIN_LAB_EPOCHS` | `100` | Training rounds |

## For kids: the website

Open https://grainlab.twirbo.com on a phone or laptop. Nothing to install.

- **Try**: Use camera or Upload photos. The team model draws a box round each lentil and peanut.
- **Make**: four steps. **Pictures** (or Use sample pictures), **Label** (drag a box round every thing), **Train** (it practises on your cards, then takes a test on cards it never saw), **Use it** (try your model on a new picture).
- **Add to the team model**: on Label or Use it, press **Download pictures and boxes** and give the file to your coach.
- **Learn**: how it all works. **Models**: what each model finds.

Your pictures stay on your device. The site sends nothing.

## For the coach: add kids' pictures to the team model

1. **Get the file.** A kid's file is named like `grain-lab-labels-20261220-1015-ab12.zip`. Unzip it. Inside: `images/` (pictures), `labels/` (boxes, one `.txt` per picture), `data.yaml` (kind names).
2. **Check the kind numbers match.** Open `data.yaml` and `data/classes.json`. Kind 0 must be the same name in both (for example `lentil`), kind 1 the same (`peanut`), and so on. If they differ, ask the kid to label again with the same kinds, or fix the numbers in the `.txt` files.
3. **Copy the pictures in.** Put every `.jpg` from `images/` and every `.txt` from `labels/` into `captures/` (same folder, same names).
4. **Check the boxes.** Open the Mac app, Lab tab, step **Label**. Look at the new pictures and fix wrong boxes.
5. **Train.** In the Lab tab, step **Train** (about 7 minutes on the Mac GPU), or in Terminal:

   ```
   .venv/bin/python train.py
   ```

   It writes `models/lentils.pt` (used by the Mac app) and `models/team.onnx` (for the website), and keeps the old one in `models/history/`.
6. **Put the new model on the website** (owner only):

   ```
   cp models/team.onnx web/model/lentils.onnx
   git add web/model/lentils.onnx && git commit -m "model: team model retrained with N new pictures"
   git push
   cd web && vercel deploy --prod
   ```

   Then open https://grainlab.twirbo.com/try/ and try a picture.

The peanut-or-not model on Try is trained with `tools/train_peanut.py` (see the top of that file).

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

## The Mac app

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

## For developers

**Files**

| Path | What it does |
|---|---|
| `web/` | The website (static: HTML, CSS, JS). `try/`, `make/`, `learn/`, `models/`, `model/*.onnx` |
| `public/` | The Mac Team Lab page: `flow.js`, `objects.js`, `lab.js`, `snap.js`, `teach.js`, `worksheet.js` |
| `server.py` | Shares one camera with every laptop, serves both pages (`/` and `/team/`), saves rules and the worksheet |
| `yolo_sidecar.py` | Runs the model on the newest camera picture (memory only) |
| `train.py` | Trains the team model from `captures/` |
| `tools/` | `train_peanut.py` (peanut-or-not model), `push_hf.py` (publish to Hugging Face) |
| `start.sh` | Starts the server and the model |
| `test_routes.py` | Tests |

**Work on the website**

    python3 -m http.server 8785 -d web      # then open http://localhost:8785/
    python3 -m unittest -q test_routes      # tests
    cd web && vercel deploy --prod          # owner only: publish https://grainlab.twirbo.com

**Rules** (full list in `CLAUDE.md` and `AGENTS.md`):

- Work in a worktree: `git worktree add .worktrees/<task> -b <branch>`. Push only with the owner's word. Open a pull request, never push to `main`.
- No real names of children in code, docs or commits.
- Test with headless Playwright. Phone width (390px) must not scroll sideways.
- Never commit `captures/`, `data/`, `models/`, `layers/`, or the camera file.

## Credits

- Lentil-sorting idea: Rojas Yana & Salcedo, *arXiv 2507.20531* (2025): black belt, 6 grain classes, 87.2% accuracy.
- Object model: YOLO26n by Ultralytics, trained on the COCO photo set (80 everyday things).
- FIRST® and FIRST LEGO League are trademarks of FIRST. This project is not made or endorsed by FIRST or LEGO.

## Guide

Read the online guide (the story, the steps and the results): https://claude.ai/artifact/DSM7zJ12L8Np9dsAC1QCf5

To run the full guide on this Mac (Mintlify):

    cd docs-site && npx mint@4.3.187 dev --port 8748 --no-open

then open http://localhost:8748/.
