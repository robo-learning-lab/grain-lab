# Grain Lab

A live camera with a see-through layer that the kids program themselves.
Built for our FIRST LEGO League team's seed-sorter project.

Everything stays on the local Wi-Fi: no internet, no outside fonts or analytics.
No machine learning either: the kids write the rules.

## Run it (on the Mac that has the camera)

    python3 server.py

Then open `http://<this-mac-ip>:8730/` on any laptop on the same Wi-Fi.
The Setup tab shows the exact address. You need Python 3 and ffmpeg; nothing else to install.

## The four tabs

| Tab | What it is for |
|---|---|
| Flow | An animated walk-through: how one picture travels from the camera to your rules. |
| Lab | The live camera, your three rules, and boxes drawn on top. Save your layer and compare with a teammate's. |
| Worksheet | The team's notes: roles, what you tried, the test log. Saves on the Mac. |
| Setup | The address for other laptops, the cameras found, and what to do at a new place. |

## Cameras

Any camera plugged into the Mac shows up in the Lab's camera menu.
A Wi-Fi camera (we use a Wyze Cam v3 running wz_mini_hacks) works if its RTSP address is in
`~/.config/fll-seed/wyze.env`:

    WYZE_RTSP_URL=rtsp://<login>@<camera-ip>:8554/video1_unicast

The login never leaves the Mac. If the camera's address changes on a new network, the server finds it again.

## Files

    server.py          the Mac side: camera relay, saving layers and the worksheet
    public/index.html  the one page, with four tabs
    public/lab.js      the Lab tab (rules, boxes, save, compare)
    public/flow.js     the Flow tab animation
    public/worksheet.js, app.js, app.css
    layers/, data/     what the team saves (not in git)

## The kids' rules

In the Lab, the team writes three small functions:

- `isGrain(p)`: is this dot part of a grain?
- `keepBox(b)`: is this group of dots a real grain or dust?
- `labelBox(b)`: good, bad or not sure?

The page groups the picked dots into boxes for them. The starter rules are deliberately simple:
working out better ones is the point.
