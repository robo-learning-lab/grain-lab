Grain Lab becomes one app: the public site and the Mac Team Lab share one sidebar, one look (Twirbo Marble) and one address on the Mac.

![Home](https://raw.githubusercontent.com/robo-learning-lab/grain-lab/feat/one-place/docs/pr/one-place/before-after-home.png)
![Try](https://raw.githubusercontent.com/robo-learning-lab/grain-lab/feat/one-place/docs/pr/one-place/before-after-try.png)
![Make](https://raw.githubusercontent.com/robo-learning-lab/grain-lab/feat/one-place/docs/pr/one-place/before-after-make.png)
![Learn](https://raw.githubusercontent.com/robo-learning-lab/grain-lab/feat/one-place/docs/pr/one-place/before-after-learn.png)
![Team Lab](https://raw.githubusercontent.com/robo-learning-lab/grain-lab/feat/one-place/docs/pr/one-place/before-after-teamlab.png)

Before: the live site https://grainlab.twirbo.com and main's Mac lab. After: this branch at 1280x800 and 390x844. The camera picture is hidden in the Team Lab shots.

## What changes
| Area | Change |
|---|---|
| Layout | App style: left sidebar on laptops, bottom tab bar on phones, the same on every page. Team Lab tabs sit under Team Lab. |
| Look | Twirbo Marble colours (cream, ink, blue) on the site and in the Mac lab. |
| Home | New hero: two buttons and real numbers (22 pictures, 504 labelled boxes, 7 min to train). Fewer words. |
| Try | Model picker: our first model, Peanut or not (practice model), and the team model when opened on the Mac. |
| Team Lab | Camera picker and Live / Not connected status sit on the camera picture, in Lab, Objects and Teach. |
| Camera | The Mac runs the camera only while a page watches it. It stops 10 s after the last page closes or hides. |
| Nightly model | train.py exports team.onnx and keeps every old model; the Mac serves /model/team.*; push_hf.py pushes the model (never pictures). |
| Learn | Coach questions section (label, help with labelling, nightly training, use the model). |
| One address | server.py serves web/ at / and public/ at /team/. |

## Checked
- Headless Playwright: every page loads with 0 page errors and no sideways scroll at 390px; sidebar and content line up at 1280 and 1920.
- test_routes.py: 4 tests OK.
- Camera stop: on a spare port, no viewer = no camera start; a page watching starts it; it stops after the page leaves; the YOLO side program alone does not start it.
- Not checked: the real Wyze and Logitech cameras with this branch (port 8730 was not touched).

## Not in this PR
- Learn guide on Mintlify: branch docs/mintlify (agy), under review.
- Nightly training on Modal: branch feat/modal-model, code only, waiting on the owner's OK because pictures would leave the Mac.

## Known follow-ups
- Pages load Plus Jakarta Sans from Google Fonts and Try loads onnxruntime from a CDN; the repo rule says local only.
- public/index.html has two id="tMsg" elements, so Lab training messages show on the Teach tab.
- Peanut or not finds about 12 of 22 peanuts on unseen pictures; it needs more peanut pictures.

https://claude.ai/code/session_01B1NiVdXN7B9cZoey5SFUpM
