# Spec: Grain Lab public site (grainlab.twirbo.com)

Folder: web/ · Hosting: Vercel · Updated 17 Dec 2026

## Goals
1. One website that holds both the docs (Learn) and the working app (Try, Make).
2. Teach kids how machine learning works for pictures: labelling, boxes, training, testing, models. Every idea has a visual.
3. Run the whole path in the browser, step by step: pictures → labels → training → using the trained model. People can also use our trained model.

## Pages
- **Home**: what Grain Lab is, three choices (Try, Make, Learn), and "Your mission" (help nature).
- **Try** (/try/): our YOLO model (web/model/lentils.onnx, onnxruntime-web) on camera, photos or samples. Many pictures at once. Each result is a card with the original on the left and a new output image with boxes on the right. Totals, a sureness slider, and a download for each result.
- **Make** (/make/): a guided stepper.
  1. Pictures: camera or add photos, about 10.
  2. Label: draw boxes. Each box becomes a flash card. At least 5 per kind.
  3. Train: frozen MobileNet v2 features plus a small head, trained in the browser with TensorFlow.js. 1 in 5 cards held out as the fair test. A live mistakes line, test score and ✓/✗ cards.
  4. Use it: blob finding on white paper, then the kid's model names each thing, drawn on a new output image. A "Compare with our model" switch shows our model next to it.

  Also on Make: a sample-picture demo for class, and a zip download to train the pro model on a Mac.
- **Learn** (/learn/): the 6th-grade guide. Class mode and diagrams.

## Rules
- Pictures stay on the visitor's device. No uploads, no accounts.
- Real grain photos (grains on paper, no people) only. No children's names.
- Pinned CDN libraries only (onnxruntime-web 1.20.1, tfjs 4.22.0).
- Plain words for a 6th grader. Each step has "The big idea" and "Ask the class".
- Lentil #3d63c4, peanut #ea580c. Shared top bar and footer on every page.

## Done means
- 0 page errors and no sideways scroll at 1440 and 390 (headless Playwright).
- The sample demo runs Make end to end: label → train (score shown) → use it (boxes drawn).
- A screenshot of the live URL after each deploy.

## Honest limits
- Browser training teaches naming (classification) on top of simple blob finding. It does not train a box-finder. The Mac pipeline (train.py, YOLO) is the pro path.
- Our model: 66% on 4 pictures it never saw. Weaker on peanuts (91 peanut boxes against 413 lentil boxes).
