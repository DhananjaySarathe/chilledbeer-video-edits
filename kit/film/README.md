# kit/film: the shared film pipeline

Built 2026-10-20 (kit/refs/AUDIT_2026-10-20.md, phase 4). Before it, every film copied its own `edl.py`, `build.py`
and `audio.py` (2,265 lines of `edl.py` alone), so each fix (the Framecast frame offset, aligner drift at joins,
chunked 4K) was re-learned film by film. Now a film is three things:

```
films/<name>/film.py              the settings: SOURCES, KEEP, JUDGED, fixes, spellings, MUSIC, REELS   (~40-120 lines)
films/<name>/visual_plan.json     the scene plan (kit/refs/SCENES.md -> python3 kit/hf/plan_check.py, 0 errors)
films/<name>/src/template.html    the scenes on the look's frame, timed to word ids (W(id)) and KEEP tags
films/<name>/assets/              screenshots (blurred copies only)
films/<name>/reels/<r>/template.html   each Reel's page (its sentences are in film.py REELS)
```

Read `kit/refs/OWNER_DEFAULTS.md` first; this is its §8 gate as commands. kit/reel stays the engine for a Reel made
from its own single take; a long film and the Reels cut from it use this.

## The run

```
uv run python -m kit.film films/<name> prep       # words (shorts probe + analyze), the 4K picture copy, the cleaned voice
                                                  # and its measured EQ, for each source that needs them
uv run python -m kit.film films/<name> cut --plan # cutcheck gate + the pieces, nothing written (fix KEEP / JUDGED here)
uv run python -m kit.film films/<name> cut --voice  # edl.json + vo.wav only: listen before any picture work
uv run python -m kit.film films/<name> joins      # each edge on the voice envelope, then whisper on every join (exit 2)
uv run python -m kit.film films/<name> cut        # + one picture track per track name, faces
uv run python -m kit.film films/<name> grade --sheet=12.5   # one frame in every look, to choose GRADE's look
uv run python -m kit.film films/<name> grade      # look v2 on the cut's camera track (only what the edit keeps)
uv run python -m kit.film films/<name> build      # the HyperFrames page (F.hf) + captions.srt; then `snap --at=...`
uv run python -m kit.film films/<name> draft      # build, lint, cues, precheck (stops on HIGH), mix, 1080p draft, qa.py
                                                  # -> the fresh critic on renders/draft_av.mp4 (kit/qa/CRITIC.md)
uv run python -m kit.film films/<name> render     # the same checks, the 4K render in 30 s chunks, mux, qa.py
uv run python -m kit.film films/<name> reels      # each Reel from the finished film, by whole sentences
uv run python -m kit.film films/<name>/reels/a draft | render     # a Reel's own page, mix, render (1080x1920)
```
Also `mix`, `cues`, `precheck`, `mux [--draft]`, `snap --at=3,12.5`, `paths` (W, HF, R, FINAL, EDL). Everything it
writes is under output/ (kit/paths.py), edl.json and cuts.json included: `output/temp/films/<name>/work/`. One heavy
render at a time on this Mac.

## What each step does (and the lesson it carries)

- **prep** (prep.py, from films/reverse-engineer prep.py + voice_eq.py, films/ai-workflows prep.py, kit/reel prep.py):
  - words: `shorts probe [--landscape]` + `shorts analyze` for a source with a `file` and no words yet;
  - picture (`picture=True`): a CFR SDR copy of the original at the film's FPS, HLG tone-mapped. shorts probe keeps a
    16:9 take at 1080p, so a 4K film cuts from this;
  - voice (`clean=True` or `dict(mic, declip, dereverb, eq)`): optional de-clipping, two-mic WPE, then DeepFilterNet3.
    WPE runs only when the channels really differ: on identical channels it cancelled a take to −61 LUFS, and the
    example's identical channels are skipped with a note;
  - eq: each cleaned voice measured against one speech target (a smooth correction capped at −8 / +6 dB, a gain to
    −21 LUFS). The cut's chain becomes that EQ, an expander, a de-esser, compression and −19 LUFS, so different mics sit
    together.
- **cut** (cut.py, from films/ai-workflows, reverse-engineer and xchakra edl.py):
  - the gate: kit.cut.cutcheck on KEEP before any media (FAIL or an unjudged REVIEW stops it, exit 3);
  - words with TIME_FIX / START_FIX / END_FIX (the aligner drifts up to 1 s; the example's "The" was stretched over a 1.2 s
    pause);
  - edges in real quiet on the cleaned voice (kit/cut/edges.py): consecutive words lose only the quiet between them or stay
    continuous; a pause over MAX_GAP inside a range becomes a SLIVER;
  - the frame grid: a piece starts on a frame and lasts whole output frames at its speed;
  - the picture per piece: `-ss` a quarter frame early, then `fps=FPS:round=down,trim=end_frame=n`. That handles
    Framecast's 0.02 s offset and the 4-decimal rounding that skipped a frame on every piece starting at frame 2 mod 3.
    The source plays on through the pause after a piece; black where a track has nothing. HOLD_GAP = {tags} (or True)
    holds a scene's last frame to the next scene and through the tail instead: a screen recording plays on into
    whatever was on his screen next (kit-v10-sample: the CEO video's next caption, the recorder's UI);
  - the voice cut once at the measured edges, half-sine fades, none inside a continuous run;
  - ROOM_TONE (dB, 0.0 = as in the take): each source's quietest 0.8 s with no word, looped under its own stretches.
    DeepFilterNet leaves digital silence in the pauses (the example: 175 windows down to −118 dB); with it, the
    quietest window in vo.wav is −76 dB;
  - YuNet faces per piece. Every track is checked for its exact frame count.
- **grade** (grade.py, from films/ai-workflows/grade_cut.py): look v2 on `work/<track>.mp4` → `<track>_graded.mp4`
  (same frames, checked):
  - one shot per take and view kind, so each gets its own balance; the face track is the cut's own;
  - his room stays as shot by default (OWNER_DEFAULTS §2): vignette 0 through `GRADE_V2_SET` (kit/look/v2.py), and no
    matte. `matte=True`, a vignette or `set="bg_stops=-0.5"` are opt-ins;
  - build and reels use the graded track while it is newer than the cut (a NOTE otherwise), and `render` refuses an
    ungraded track while GRADE is set.
- **joins**: the envelope audit (an edge inside a sound), then `kit.cut.relisten` on vo.wav (what was meant vs what
  whisper hears at each join). Fix with TIME_FIX / IN_AT / OUT_AT and cut again.
- **build** (build.py):
  - vendor.inline and the data: `D = { total, talk, pieces, words, caps, tracks, faces?, ...DATA }`, plus `__TOTAL__`,
    `__TALK__` and `__END-<s>__`;
  - the words as shown: RESPELL placed on its own sound (kit/cut/respell.py, never an even spread), then TEXT, then SPELL;
  - captions.srt (a sentence end, 42 characters, a 0.6 s pause or 3.2 s: CAPTIONS).
- **mix** (mix.py): MUSIC beds for kit/audio/mix.py. a / b / at can be seconds, `w<id>`, `tag:<tag>`, `end` or
  `end-<s>`. The music sits ~18 dB under the voice on a film (calm beds, no drops: OWNER_DEFAULTS §4) and ~12 dB on a Reel, and the page's cues and quiet moments come from `cues`. Read its
  WARNING and dropout lines.
  - **The music map** (2026-10-20): kit/music/beats.json (kit/audio/beats.py) holds every track's beats, downbeats
    and section starts with how much each one rises or falls. With it, a bed's `start` snaps to the nearest downbeat
    (no bed starts mid-bar; `snap=False` keeps it as typed); `drop="auto", at="w142"` lands the track's biggest rise on
    word 142 (`drop="section:2"` a given section), so nobody measures drops by hand; `end_on="track_end"` puts the
    track's own ending on the bed's end. Each bed prints how its start was chosen.
  - mix writes work/music.json: the beds' beats, downbeats and sections in film time, and its findings, which qa.py
    reports (MEDIUM): a bed entering off its downbeat, and a section change of 6 dB or more with no story sound near
    it (the music turns while nothing happens). build hands the same map to the page as D.music (HF.music).
  - A new track: `uv run --no-project --python 3.13 --with all-in-one-mlx==1.0.14 python -m kit.audio.beats --all`
    (~15 s a track, run it alone); `uv run python -m kit.audio.beats --check` lists what is missing.
- **draft / render / mux** (render.py): 1080p draft → qa.py; the 4K render through kit/hf/render4k.py (chunks, videos
  kept from streaming, a finished chunk skipped on a re-run); `-aac_pns 0`.
- **reels** (reels.py, from films/xchakra/shorts/cut.py):
  - each Reel is the film's sentences by its word ids, lifted from the film's own voice, tracks and spelled words;
  - edges at quiet points on the film's voice, on the frame grid;
  - split at the film's piece starts, so each sentence keeps the pause the film gave it;
  - audio placed by frame (1600 samples a frame at 30 fps), so the voice inside a Reel is the film's, sample for sample.

## film.py (all defaults: config.py DEFAULTS)

```python
SOURCES = {1: dict(job="mytake-cam", file="~/Downloads/take1.mov", picture=True, clean=dict(dereverb=True), kind="cam"),
           2: dict(job="mytake-screen", base=2000, kind="screen", speed=1.0, tracks={"screen": ""},
                   views=[(0, 36.6, "screen"), (36.6, 41.0, "clip")])}                           # what the recording shows
SPEED = 1.06                       # his talk; a clip keeps its own timing (its source's speed=1.0)
GRADE = dict(look="natural", room="woodoffice")   # look v2 on the cut, the room as shot; or a light grade per track:
                                                  # tracks={"aroll": "eq=contrast=1.04:saturation=1.05"}
ROOM_TONE = 0.0
KEEP = [(2, 152, 155, "hook", 0.4, "copy"),     # a cold-open copy (ids + 10000)
        (1, 0, 93, "intro"), (1, 108, 119, "post"), ...]   # (src, first, last, tag[, gap s][, "copy"]); one source: (first, last, tag)
JUDGED = {(4027, 14387): "why the editor accepts this join, with the evidence"}
TIME_FIX = {(1, 100): (34.20, 34.35)}           # measured on the voice envelope; IN_AT / OUT_AT {edit id: source s} for hard edges
SPELL = {"Stryver": "Striver"}; TEXT = {855: "enter"}; RESPELL = {(1, 0, 27): "what he said, spelled right"}
MUSIC = [dict(file="tech/tech__max-brhon__ai.mp3", a=0, b="tag:part1", drop="auto", at="w12"),   # its drop on word 12
         dict(file="tech/tech__mixkit__brainiac.mp3", a="tag:part1", b="end", start=2.0, under=-12.5, gap=-6), ...]
REELS = {"a": dict(sentences=[(138, 155), (0, 17)], out="reel_a_<slug>.mp4", music=[...], end_at={254: 82.7})}
```

The template reads `D.tracks` (`assets/<track>.mp4`: a static `<video id="aroll" src="assets/aroll.mp4" data-start="0"
data-duration="__TOTAL__" ...>`), `K.W(id)` for word times and `K.span(tag)` for a KEEP tag's span. A Reel's page uses
HF.reel with `src: [1920, 1080]` (the film's 16:9 track) and `faces: D.faces`.

## The example: kit/film/example

A check film, not an edit: ffmpeg's test pattern and a synthetic voice (macOS `say`) with a retake, an aside and a
pause for the cut to remove. It runs every step end to end in about 5 minutes (plus the 4K render):

```
uv run python kit/film/example/make_take.py && uv run python -m kit.film kit/film/example prep
uv run python -m kit.film kit/film/example cut && uv run python -m kit.film kit/film/example joins
uv run python -m kit.film kit/film/example draft                  # precheck 0 HIGH / 0 MEDIUM, qa.py PASS
uv run python -m kit.film kit/film/example grade
uv run python -m kit.film kit/film/example reels && uv run python -m kit.film kit/film/example/reels/a draft
uv run python -m kit.film kit/film/example render                 # the 4K film, mux, qa.py
```

Its film.py shows a cold-open copy, a retake left out, a TIME_FIX, a sliver, SPELL and RESPELL, a cleaned voice with
its measured EQ (and the WPE guard), room tone, a look v2 grade, one music bed and one Reel. `render` makes its 4K
film. Its template uses 8 registry components (sketch with its arrows, stickman, checklist, flow, code, numbered cards,
stamp) on HF.studio; its scene plan passes plan_check.
