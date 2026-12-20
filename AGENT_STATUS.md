# AGENT_STATUS: Grain Lab "one place" (18 Dec 2026)

Rex session: twirbo-grain-lab. Panes: grain-lab-claude (lead + reviewer), grain-lab-agy (doer), grain-lab-codex (doer, tests).
Read this file first. Keep the "Now" section current. Chat is not memory.

## GOAL: 100x, not 10x (Ravi, 19 Dec 2026)
A 10-year-old, alone, on a phone or school laptop, opens https://grainlab.twirbo.com and:
1. In 10 seconds can say which of the 3 things they are doing (try the team model / make my own model / add to the team model).
2. Goes from the first picture to a trained model of their own in under 10 minutes, with no adult help.
3. After Train, can explain in one sentence how it learned (cards, practise, test) and what the test score means.
4. Sends their labelled pictures to the coach in one tap, and knows that is how the team model gets better.
5. Never hits a dead end, a look-alike button, or the same thing named two ways.
Bar for every page: symmetry, readability, repeatability (one name, one style per thing), no confusability. One right rail, white cards, pills, no full-width buttons, no wasted space.
How we judge: screenshots desktop + phone of every step, a kid walk-through (timed), and 3 designs compared (Stitch, Fable, Codex) before building the winner.
Walk-through 20 Dec (sample path, phone + desktop): 4 taps, 15 s to a trained model, no errors, no sideways scroll. Fixed: Train parts stacked (3 columns were 200px wide), 'our' wording gone, one name for the download, Add to the team model card on Use it too. Still to measure: a kid's own photos with hand-drawn boxes (criterion 2), explain-it check (3).

## Now (19 Dec 2026, lead)
- Live at https://grainlab.twirbo.com from feat/one-place (PR #14 still open, not merged). Kids use it from 20 Dec.
- Done today: white look, local font, Try one picture at a time + What next, Models page, feedback mailto (hello@twirbo.com, ImprovMX DNS set; Ravi must sign up at improvmx.com), Make: one-row step pills, Back/Next bar, Undo (button + Cmd/Ctrl+Z), Share zip for the coach, Start over as a red link on Pictures, same button names as Try (Use camera / Upload photos), uniform right rail (divider, white cards, What's happening last) on Make and Try.
- Ravi's rules from today: screenshots first (desktop + phone), symmetry, readability, the same thing named and styled the same way everywhere, no full-width buttons, no coloured box mix.
- Open: coach Mac has no zip import (copies files by hand); onnxruntime/tfjs still from CDN (breaks local-only rule for the Mac app); restart 8730 on new code needs Ravi's word; Modal training needs Ravi's OK; reviewer items left: Home tab bar overlap check, Team Lab column tops, sureness default 30% (Try) vs 50% (Make).

## Earlier (18 Dec 2026, 19:15, lead)
- PR #14 open (https://github.com/robo-learning-lab/grain-lab/pull/14). Ravi switched sage -> Twirbo Marble colors (40d6b35). Deploy on hold until Ravi sees the new work.
- Coach questions section added to Learn. Next: kids' simulation, labels -> Hugging Face, how companies do it (agy writes docs/knowledge/label-train-loop.md in .worktrees/learn-loop; lead audits, then builds the sim).
- Team model (codex, merged ee06ec6): train.py exports models/team.onnx + team.json, keeps models/history/; Mac serves /model/team.*; tools/push_hf.py pushes model only (needs HF repo name + HF_TOKEN from Ravi); scripts/nightly.sh, not scheduled.
- Peanut-or-not: tools/train_peanut.py training now (4 pictures held back), writes web/model/peanut.onnx. Try page has a model picker (uncommitted until peanut.onnx exists).

## Earlier (18 Dec 2026, lead)
- d5699c4 reviewed: OK. Duplicate 1100px media query removed is fine (kept at lab.css:130).
  Note: #v-lab defines --bg/--paper/--ink (scoped, but against the token rule); rename to --m-* later.
- Merged review/one-place-agy (ed5900e) and test/one-place-routes (3783d0c, committed by lead). test_routes.py: OK.
- Before/after images + PR body: docs/pr/one-place/. Waiting for Ravi's go to push, open the PR, deploy.
- Open bugs: duplicate id="tMsg" in public/index.html (Lab step 4 messages land on Teach tab);
  Google Fonts link breaks the local-only rule; lentil colour green on Try/Make vs blue elsewhere.

## Goal
Grain Lab is ONE place: the site (web/, live at https://grainlab.twirbo.com) and the Mac camera lab
(public/, served by server.py at /team/ on port 8730). Menu everywhere: Try | Make | Team Lab | Learn.
Look: Heard's sage palette (#48634e primary, #f7f8f3 bg, white cards, 1px #e2e6df, 14px radius, Plus Jakarta Sans).

## State
- Branch feat/one-place (worktree .worktrees/one-place), NOT pushed. Contains:
  0257113 one place routing (server.py serves web/ at /, public/ at /team/), 8c32662 sage site,
  4fce65a Make honest test (held-out pictures, model saved in IndexedDB), e531563 Mac lab start
  (USB camera pixel format, Lab first, Coach button), b49c52c + d5699c4 sage Team Lab.
- Checked headless: all site pages and /team/ load with 0 page errors (desktop 1280, phone 390).
- Not checked: agy's USB camera fix with the real camera; the branch running as the live app.
- Live app on 8730 runs from .worktrees/capture (branch live). Do not stop or touch it.

## Who does what now
- claude (lead, .worktrees/one-place): review d5699c4; make the BEFORE (live site) / AFTER (branch)
  image, desktop + phone; prepare the PR body. Push, PR, deploy and restarting 8730 only on Ravi's word.
  Merge the doers' branches into feat/one-place after review.
- agy (.worktrees/one-place-agy, branch review/one-place-agy): walk every page as a 6th grader on a
  phone and as a coach on a laptop (/, /try/, /make/, /team/ join page, /learn/, Mac /team/ tabs).
  Fix broken buttons, jargon, dead ends, empty/error states. No new palette, no layout redesign.
  Commit, do not push. Print AGY REVIEW DONE with a list of fixes and screenshots.
- codex (.worktrees/one-place-codex, branch test/one-place-routes): add a small Python test for
  server.py routing: / and /try/ serve web/, /team/ and /team/app.css serve public/, /info gives the
  /team/ address, path traversal (/team/../server.py, /..%2fserver.py) gives 404. Run it on a spare port
  with GRAIN_LAB_PORT=87xx GRAIN_LAB_CAMERA=mac:99. If git commit is denied, leave changes staged and say so.
  Print CODEX TESTS DONE.

## Rules (all agents)
- Edit only in your own worktree. Never push, merge or deploy.
- Never touch port 8730, .worktrees/capture, /Volumes or any external disk.
- Test servers: GRAIN_LAB_PORT=87xx GRAIN_LAB_CAMERA=mac:99 python3 server.py (spare port, stop it after).
- Headless Playwright only, never Chrome. For /team/ use waitUntil 'domcontentloaded' (MJPEG never ends).
- No children's names, no people in pictures, no camera screenshots in PRs, no passwords or PINs.
- Do not redefine --bg/--card/--ink/--text/--primary/--paper in page files; use --c-* (site) or --m-* (Mac lab).
- Commit messages: "type: description", ending with the session line the lead gives you (Claude adds its own).

## Next (after Ravi's go)
Push feat/one-place, PR with before/after image, deploy web/ to grainlab.twirbo.com and verify live,
restart 8730 on the new code, retire docs-site and old mocks, save state to gbrain
projects/grain-lab-public-site-2026-12-17.
