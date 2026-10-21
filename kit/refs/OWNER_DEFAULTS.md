# The owner's standing defaults (read first, every edit)

The owner, 2026-10-20: "Every time I edit a video, I have to tell you again and again... then what's the meaning of
building our project around it?" These are the things he has already said, so no edit waits to be told them again.
They apply to every film and Reel, with or without a preset. A preset README or his brief can be stricter; it is never
a reason to come out plain. When a brief says "not so much text", cut words, not ambition (xchakra: the first cut
followed "not much text" literally and he called it "too boring, too plain").

Sources: kit/refs/AUDIT_2026-10-20.md (why edits used ~4 of the kit's components), EDITING.md, the preset READMEs and
his feedback in memory. If one of these changes, change it here first.

## 1. The edit

- **Hook.** Long-form: a hook of 6-10 s (at most ~12 s) that makes them watch to the end, with the stakes on frame 1.
  Reels: frame 1 is a finished composition with the stakes, there is movement by 0.5 s and an open loop by 3 s
  (EDITING.md §4). Write 3 candidate openings and pick by score.
- **Fast.** Trim pauses and fillers hard and keep the momentum. Reels: a visible change every 1.5-3 s. Long-form:
  nothing new for 6 s is a warning and 10 s is a fail (precheck's "still").
- **Zooms and transitions.** Punches on stressed words, reframes at new thoughts, a reframe on every jump cut (the box
  does this by itself now), and a transition at each chapter.
- **Animations that explain.** Wherever he contrasts, counts, explains a process or shows proof, a component shows it
  (kit/refs/SCENES.md §2: type → technique). Text was never the problem; plain was.
- **Use the whole kit.** Plan from the 144 components in `kit/hf/registry.json`, not from the last film's template.
  Since 2026-10-20 that includes HyperFrames catalog pieces (a cursor auto-zooming his screenshot, a selected line),
  icon morphs and draw-ons, animated emoji, living shader backgrounds, depth parallax on photos and the music map
  (kit/hf/README, video-shorts skill "Version 10 tools").
  Look at the ones no film has used first: `python3 kit/hf/tools/registry.py --unused`. The minimum number of distinct
  visual components is 4 for a Reel, and 2 a minute for long-form (8-12). Add 2-4 stickman moments and 2-3 hand-made
  styles (sketch, annotate, scribble, collage), one per passage. The look is no excuse: the UI cards, evidence,
  code, diagram, compare, sketch, annotate and the stickman follow whatever look the film is in (kit/hf/README "Looks";
  each registry entry lists its looks).
- **Vary where he sits.** He moves between full frame, a card beside the graphic, a corner, a punch and a takeover. No
  single layout covers more than 35 % of the runtime, and none runs three beats in a row.
- **Default look.** For a talking-head edit with no preset named, use `preset_canvas_studio` (his default since
  2026-10-20). `preset_pastel_box` is his reference look, and `preset_paper_studio` is the calm alternative
  (kit/presets/README.md).

## 2. Him on screen

- **Never cut out.** He appears full frame or in a closed shape: a card, a circle, a square or a corner (2026-10-19/20).
- **His room stays as shot.** Grade only: no blur, dimming, vignette or background replacement. When he says "bg", he
  means background music; ask before touching the picture's background.
- **Text room on a close selfie:** zoom in from the top edge (zoom ≥ 1). Don't shrink or frame the video.
- **Captions never sit on his mouth.** Move them to the top band while his face fills the frame.

## 3. Words

- **Whole sentences only.** Never crop a sentence or splice half of one onto another (cutcheck). Re-listen to every
  join: `uv run python -m kit.cut.relisten <edl.json> <vo.wav>`. Word times drift by up to 1 s on Hinglish.
- **Captions say what he said.** Respell Hinglish properly and keep his words.
- **No invented numbers.** Illustrative shapes (bars, meters) carry no figures, or are labelled as illustrations.

## 4. Sound

- **Long-form (16:9 films): a calm bed about 18 dB under his voice** while he talks (2026-10-21, the owner on the
  oss-editor film, where NCS EDM/rock beds sat ~12-15 dB under: "too loud, too much, distracting... too rocky...
  extremely vibrating"). Pick a bed that sets the video's mood and stays out of the way: lo-fi, chill, soft piano or
  ambient (kit/music chill/, the soft emotional/ and cinematic/ tracks), a steady energy (library.json dynamic_db
  under ~12), no vocals, no EDM, rock or heavy synth beds, no drops or risers. One or two beds for a whole film, not one
  per chapter. Story turns are gentle: the bed steps back or stops for a line, it never hits a drop. The beds that
  pass this test carry `"longform": true` in kit/music/library.json (kit/music/calm/ plus the steadiest lo-fi and
  soft tracks): Piano Reflections, Relaxation 04, Dreamy Jazz, Tides Turning, Lo-Fi 01, Dim The Lights, LAKEY
  INSPIRED Chill, Dreaming Big. The test (2026-10-21): dynamic_db 12 or less, no build-up intro, not beat- or
  bass-driven (pulse clarity 0.65 or less and under 60 % of the energy below 150 Hz, where Unbreakable was 0.82 / 74 %).
- **Reels: music about 12 dB under his voice** (unchanged; a drop on the reveal is fine there). Music is lifted in gaps
  and ducked 18-20 dB under clips with their own audio. Master to −14 LUFS, true peak −1.5 dBTP (EDITING.md §7).
- **Music changes with the story:** on Reels a drop on the reveal, a stop on the punchline, a riser before the payoff;
  on long-form only the gentle turns above. A sound goes on landings that mean something, not on every card. The music map does the measuring (kit/music/beats.json):
  plan the moments in visual_plan.json (`"music"`), land drops with `drop="auto", at="w<id>"`, and every bed starts on
  a downbeat (kit/film/README "mix").

## 5. Reels

- **Each Reel is a complete story on its own**, postable on Instagram with no context. It is not a teaser.
- **No end screen** on a Reel, unless a long video goes out with it. The last frame flows back into frame 1.
- **When he asks for a long video and Reels together,** the Reels start only after the long video is fully rendered.
- **The 15 s sample gate** (yt-shorts-dj): send a sample and wait for his yes. Skip it only when he has said to (for
  example "I'm going to sleep, have them ready").

## 6. Mock-ups, sources and people

- **Mock-ups are generic:** no real logos or brand marks in mock UIs. A real post or screen is shown as itself and
  credited in the caption.
- **Private details are blurred:** figures, emails and other people's data.
- **A guest on camera needs their consent.** Confirm it with the owner before posting.

## 7. How to work with him

- **References:** when he shares a reference edit, take only the ideas he names (a placement, a background). Keep our
  animation system and add animations where they explain the line.
- **Old videos are not re-edited** unless he asks.
- **Finish end to end** and list what is still open, rather than stopping to ask small questions.
- **One heavy render at a time** on this Mac.

## 8. The gate (every edit, before the template is written)

1. **Read** this file, then the preset README (or `kit/presets/README.md` to choose one).
2. **Plan scenes from meaning:** kit/refs/SCENES.md → `visual_plan.json` (one passage per idea: type, technique, the
   box beat). Then check it with `python3 kit/hf/plan_check.py visual_plan.json`. It must have 0 errors, and every
   warning is either fixed or answered in the brief. It flags:
   - a technique that doesn't fit its passage or the look;
   - too few distinct techniques;
   - one box layout over 35 %;
   - too many words-only passages.
3. **Build from the plan.** Then run `node kit/qa/precheck.mjs <hf>/index.html` and get 0 HIGH. Its ambition section
   (component count, layout share, the longest still stretch, lingering parts) is gated like the defects.
   `--no-ambition` is only for checking a film made before 2026-10-20.
4. **Draft render, qa.py and the fresh critic,** with the retention and ambition block (yt-shorts-dj). Then the one 4K
   render (`uv run python kit/hf/render4k.py films/<video>` for anything over ~2 min).

**A new film runs on `kit/film` (2026-10-20, kit/film/README.md):** no copied `edl.py` / `build.py` / `audio.py`.
The film is `films/<name>/film.py` (sources, KEEP, judged joins, fixes, spellings, music, Reels), `visual_plan.json` and
`src/template.html`, and the gate above is its commands: `uv run python -m kit.film films/<name> prep` (words, the
cleaned voice, its EQ), `cut --plan`, `cut --voice`, `joins` (whisper on every join), `cut`, `grade` (look v2, the room
as shot), `build`, `draft` (lint, cues, precheck, mix, 1080p, qa.py),
`render` (4K in chunks), `reels`. The worked example is `kit/film/example`. A Reel from its own single take stays on
`kit/reel`.
