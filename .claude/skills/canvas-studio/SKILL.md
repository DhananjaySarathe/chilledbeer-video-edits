---
name: canvas-studio
description: Edit the owner's talking-head video in his approved clean style (preset_canvas_studio, "Yeah, it's a nice edit", 2026-10-20). It has one warm seamless stage with a camera that whips, pushes and pulls out between scenes; real evidence (their page, logos, dated facts) on 3D cards; converging beams; one giant-type hero moment with a strike; a chart that lands on his last word; and him ONLY in a circle or a card (never cut out). This is the default for any new talking-head edit or sample (16:9 long-form, "edit my next video", "clean edit", "like the HackerRank sample", "minimal but premium", "camera moves", "canvas") unless he names another preset. Use it alongside video-shorts (and yt-shorts-dj for 9:16).
---

# Canvas studio (preset_canvas_studio)

Read `kit/presets/canvas_studio/README.md` first. It has the rules, the scene recipes, the pipeline and what failed.
The engine is `kit/hf/canvas.js` (kit/hf/README "Canvas"). The worked example is `films/chakra-redline` (template, build, critic ledger).

## Never break these (his words and the critic's)

1. **Him:** full screen, or inside a closed shape (a circle, a square or a rounded card) showing his real graded room. He is never cut out and never stands on the backdrop. His face is on screen from frame 1. Shapes morph under camera moves, and a 1.12× punch-in inside the shape hides jump cuts.
2. **Nothing is a slide:** one stage, one camera, one station per thought. A held frame keeps a slow push.
3. **No two scene changes alike in a row:** a whip, a push through to a hero, a hard cut, an overview of the canvas, a morph.
4. **Facts:**
   - Every claim card is a checked fact with a dated source line, 6 words or fewer.
   - Search before building. Drop anything you can't source.
   - Nothing he didn't say is shown as his.
5. **Evidence:** the real page (`kit/web/capture.mjs`) with a highlighter on his line, and real logos at an equal height.
6. **One hero moment per thought:** giant condensed caps fill the width, with a strike and a grey-out on the negating word. He sits in a circle under the type, and the bed dips under it.
7. **Never an empty plate:** a chart draws in steps, creeps through his pauses and lands on his last word. The video ends on that landing.
8. **Layout:** a warm seamless, one accent gradient, one dark anchor card per scene. Pastel blocks only as a backing block behind a card. A 96 px margin, gaps of 70 px or more, text 32 px or more. Measure after 3D with `kit/qa/measure.mjs`.
9. **Render size:** previews and samples at 1080p, 4K only for a final he asks for.

## The run

1. **Ingest** the take (`uv run shorts probe ... --landscape`, `uv run shorts analyze`), read the transcript and pick the stretch. Whole sentences only; trim pauses in real quiet.
2. **Plan the beats before any code.** For each thought, write:
   - the station and the recipe (hook macro, evidence wall, hero, tree, overview, chart, or a new one in the same grammar);
   - the word ids each element lands on;
   - his shape for each shot;
   - the transition into it.

   - where the music turns (`"music"` in visual_plan.json). On long-form the bed is calm (lo-fi, chill, soft piano;
     no EDM or rock) and sits ~18 dB under him, and it only steps back or stops, never drops (OWNER_DEFAULTS §4,
     2026-10-21). On a Reel the hero may land on the track's drop with film.py MUSIC `drop="auto", at="w<id>"`
     (kit/music/beats.json). Chapter whips land on the beat by themselves.

   Research the facts and capture the real pages and logos. Show him the plan when it is a full video. For a sample, go.
   Version 10 parts that fit this style (kit/hf/README): `catalog.cursor-zoom-follow` on his real screenshot for a screen
   beat, `HF.morph` (x -> check) on a verdict, kinetic `cascade` for a claim, one `HF.emoji` on a reaction, `HF.drawIcon`
   for a list's items. A `HF.shaderBg` belongs on a title or hero station only, never as the stage itself. A catalog
   piece stays put while the camera moves unless it is adopted: `C.adopt(C.station(a, b, "mid", [x, y]), "<piece>")`.
   `HF.kinetic` styles other than cascade and focus fall back to the paper serif: pass `face: "look"`, and keep the stress
   stars around the punctuation (`*MNCs.*`, never `*MNCs*.`, which prints the star).
3. **Copy the templates:**
   - `kit/presets/canvas_studio/templates/edl.py` → `films/<film>/edl.py`: set JOB and KEEP, run it and re-listen to every join.
   - Clean the voice (WPE when the room echoes, then DeepFilterNet3) → `work/vo.wav`.
   - Grade his take → `work/room.mp4`: `kit/look/grade.py --v2` for a film, or `kit/look/cutout.py ... --plate=` for a short sample.
   - Copy `templates/build.py` and `templates/template.html` (to `films/<film>/src/`) and write the scenes.
4. **Check the stills:** `build.py --snap` and look at every frame, plus `measure.mjs` at the busy moments. Fix margins, overlaps and empty plates before rendering.
5. **Render and gate:** `build.py --all`, which runs precheck (0 HIGH), cues, mix, the 1080p render, mux and `qa.py`. Then pull real frames from the render at every transition: snapshots miss motion-blur and lens issues.
6. **The fresh critic** (`kit/qa/CRITIC.md`), with the ledger in `films/<film>/review/ledger.md`. Fix and re-render up to 3 rounds, then deliver the video, a beat sheet and any open items.

When he gives new feedback on this style, add it to the README (§2 rules or §5 failures). Update this skill only if the change is a new hard rule.
