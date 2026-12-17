# Running a class demo (20 to 30 minutes)

## Before class

- [ ] Charge the Mac. Bring its charger.
- [ ] Use a **USB camera** (for example a Logitech) at school. School Wi-Fi often blocks the Wyze.
      Everything runs on the Mac, so no internet or Wi-Fi is needed for the demo.
- [ ] Run `./start.sh` and open `http://localhost:8730/`. Check each tab once.
- [ ] Save your tuned rules with **Save my layer**, so you can load them if live typing goes wrong.
- [ ] Bring lentils and black paper. Bring a few everyday things for the Objects tab (cup, book, phone).

## Suggested order

| Time | Tab | What to do |
|---|---|---|
| 3 min | none | The problem: sorting grains by hand is slow. |
| 5 min | Flow | Press **Next step** and explain each step out loud. |
| 5 min | Objects | Hold up things. Ask the class to show it something it was never taught. |
| 5 min | Teach | Train a model live on two things from the class (a pencil case and a water bottle). Ask them to try to fool it. |
| 10 min | Lab | Write Rule 1, then 2, then 3 live. Ask the class to guess the numbers. |
| 5 min | Worksheet | Show the test log: guess first, then test 20 grains. |
| 5 min | none | Questions. |

## Analyse a saved picture

In the Lab, press **📸 Capture**, then switch **● Live / 🖼 Saved picture** (or click a capture).
The rules, boxes and list run on that still picture, so the class can study one picture calmly.
Point at any spot to see its r, g, b and brightness: that is how you find the numbers for your rules.

## If something goes wrong

- Black camera picture: pick the other camera in the Lab tab's list, or unplug and replug the USB camera.
- Grey picture: the Wyze is in night vision. Turn it off in the Wyze app.
- Objects tab says the model is not running: start Grain Lab with `./start.sh`, not `python3 server.py`.
