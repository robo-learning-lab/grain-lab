Grain Lab becomes one place: the public site and the Mac camera lab share one menu (Try | Make | Team Lab | Learn) and one sage look.

![Site home, before and after](https://raw.githubusercontent.com/robo-learning-lab/grain-lab/feat/one-place/docs/pr/one-place/before-after-site.png)
![Mac Team Lab, before and after](https://raw.githubusercontent.com/robo-learning-lab/grain-lab/feat/one-place/docs/pr/one-place/before-after-teamlab.png)

Before: https://grainlab.twirbo.com (site) and main's Mac lab. After: this branch, desktop 1280 and phone 390.

## What changes
- **One address on the Mac.** server.py serves the site (web/) at / and Team Lab (public/) at /team/. Team Lab is in every menu.
- **One look.** Heard's sage palette and Plus Jakarta Sans on every site page and in the Mac lab (white cards, 1px borders, 14px radius). The Twirbo chunky outlines are gone from the Lab.
- **Make tests honestly.** It tests on whole held-out pictures, asks for 20 pictures, and keeps the model on this device (IndexedDB).
- **Mac lab start.** USB camera pixel format fixed, opens on Lab, Coach button, actions stay visible.
- **Walk-through fixes (6th grader on a phone, coach on a laptop).** Clear empty and error states (no cameras, Mac unreachable, no pictures yet), Label step opens the last picture instead of a dead end, plain words instead of "YOLO", Team Lab join page checks the address, Learn search closes properly, phone menus no longer overflow.
- **Routing test.** test_routes.py: / and /try/ serve web/, /team/ and /team/app.css serve public/, /info gives the /team/ address, /team/../server.py and /..%2fserver.py give 404.

## Checked
- Every site page and /team/: 0 page errors, no sideways scroll at 390px (headless Playwright).
- `GRAIN_LAB_PORT=8776 GRAIN_LAB_CAMERA=mac:99 python3 test_routes.py`: 3 tests OK.
- Not checked yet: the USB camera fix with the real camera.

## Known follow-ups
- Pages still load Plus Jakarta Sans from Google Fonts; the repo rule says local only. Bundle the font file.
- public/index.html has two elements with id="tMsg" (Teach tab and Lab step 4), so Lab training messages show on the Teach tab.
- Lentil boxes are green on Try and Make, blue on the home picture and in the Mac lab list.

https://claude.ai/code/session_01B1NiVdXN7B9cZoey5SFUpM
