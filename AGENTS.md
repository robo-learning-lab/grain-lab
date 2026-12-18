# Grain Lab: rules for agents

Read README.md first. This is a kids' learning tool, so the kids do the thinking.

- Local only. No internet calls, CDNs, web fonts or analytics.
- The camera login stays in ~/.config/fll-seed/wyze.env on the Mac. Never send it to a browser, never commit it.
- The starter rules in public/lab.js stay simple. Never write the team's answers (good rules, thresholds) into the code.
- No real names of children in the code, docs or commit messages.
- The repo owner is an adult (GitHub requires 13+). Student commits use a first name or the team name as author.
- Test with headless Playwright only. Keep phone width (390px) free of sideways scrolling.
- Edit in a worktree (.worktrees/<task>); no push without the owner's word.
- External disks (SD cards, card readers): never read them directly from the Mac. Use a background subprocess with a hard timeout; on timeout, report and stop.
- Pictures are saved only when someone presses 📸 Capture, only on this Mac (captures/, never committed), and stay until someone deletes them. Never uploaded anywhere (owner, 16 Dec 2026).
- External cameras only (Wyze on Wi-Fi, USB cameras like a Logitech). Built-in laptop cameras and phone cameras are left out (owner, 16 Dec 2026).

## Lab tab design (Stitch)

The Lab tab layout follows Stitch project "Grain Lab — Lab tab (Twirbo)", id 10640251108773947809, screen bac12db2769a450f8d54a9e97c5d9c11: numbered steps 1-4, one big picture, a filmstrip of pictures underneath (label counts, + Take picture, Live camera), name chips for groups, one blue button per step. Twirbo look (public/lab.css). Use its layout only; its photo and numbers are made up.

## Why the public site exists (owner, 17 Dec 2026)

grainlab.twirbo.com (folder web/) is built for three goals. Every change must serve one of them:

1. One website that holds both the docs and the working app.
2. Teach kids how machine-learning training works for pictures: labelling, boxes, training, testing, models. Use visuals for every idea, end to end.
3. Run the whole path step by step in the browser: pictures → labels → training → using the trained model. Also let people use our trained model.

The web/ rules are different from the Mac app: it may load pinned libraries from a CDN (onnxruntime-web, TensorFlow.js). Pictures stay on the visitor's device. Real grain photos (grains on paper only, no people) may be shown online.
