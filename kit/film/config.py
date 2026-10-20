"""Load a film's film.py (or one of its Reels) into one settings object with defaults, plus the folders it uses.

A film is a folder with film.py (the settings below), src/template.html and visual_plan.json (and assets/ for its
screenshots). A Reel cut from the finished film is the folder <film>/reels/<name>/ with its own template.html; its
settings are the film's REELS[<name>] entry over the film's own (kit/film/reels.py). Everything generated goes to
output/ (kit/paths.py), the cut's edl.json and cuts.json included: work/edl.json, never the film folder.
"""
from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
from kit.paths import FILMS, Film, job_dir  # noqa: E402

# the voice chain when a source gives none: kit/reel's (EQ for a close mic, a gentle compressor, -19 LUFS); a film whose
# takes need more (a room's boom, an iPhone a metre away) sets the source's "chain", measured as films/ai-workflows did
VOICE_CLEAN = ("highpass=f=80,"
               "equalizer=f=220:t=q:w=1:g=-2,equalizer=f=3200:t=q:w=1.2:g=2.5,equalizer=f=9000:t=h:w=1:g=1.5,"
               "acompressor=threshold=-26dB:ratio=3:attack=6:release=110:makeup=4,loudnorm=I=-19:TP=-3:LRA=7")

DEFAULTS = dict(
    # ---- the sources: {key: dict} (the key is the "clip" of each piece; word ids are base + the take's word index)
    #   job     the `shorts probe` job of the take (its analysis.json gives the words)
    #   file    the recording, for `prep` (probe + analyze when the job has no analysis yet)
    #   landscape  probe it as 16:9 (default True: films are 16:9)
    #   video   the picture to cut (default: prep's take<c>.mp4 when `picture` is set, else the job's working file)
    #   picture True (or (w, h)): prep makes a CFR SDR copy of the original at FPS (a 4K take; HLG tone-mapped)
    #   clean   True or dict(mic="mono"|"mid"|"right", declip, dereverb, eq=True): prep cleans the voice (WPE when
    #           the two mics differ, DeepFilterNet3) and measures its EQ; the cut then uses both (kit/film/prep.py)
    #   voice   a cleaned voice file to cut (default: prep's, or the video's own audio); chain: its ffmpeg filter
    #           (default: the measured chain for a cleaned source, else VOICE_CLEAN)
    #   base    word-id offset (0, 2000, 4000...); speed: this source's speed (default SPEED; 1.0 for a clip that keeps
    #           its own timing); kind: what the picture is ("cam", "screen", "clip"...)
    #   views   [(a, b, kind)] in source seconds: what the recording shows when (a piece is split at their edges)
    #   tracks  {track name: vf} or {track name: {kind: vf}}: the picture tracks this source feeds and the ffmpeg filter
    #           for each (crop, grade, scale); a kind missing from the dict shows black on that track
    SOURCES={},
    FPS=30, SR=48000,
    W=1920, H=1080,        # the page (16:9); the render is 4K (render4k.py), the draft 1080p
    SPEED=1.0,             # talk speed (1.05-1.06 for a chatty take)
    TRACK_SIZE={},         # {track: (w, h)}: each track's frame size (default: the first source's video size)
    TRACK_CRF=12,
    # ---- the cut (kit/film/cut.py)
    KEEP=[],               # [(src, first id, last id, tag[, gap s after][, "copy"])], or (first, last, tag[, gap]) with
                           # one source. Whole sentences only. "copy" = the same words played twice (a cold open): id + COPY
    COPY=10000,
    JUDGED={},             # {(left id, right id): why} for cutcheck REVIEW/FAIL joins the editor accepted, with the evidence
    TIME_FIX={},           # {(src, i) or i: (start, end)} measured on the voice envelope (the aligner drifts up to 1 s)
    START_FIX={}, END_FIX={},   # {(src, i) or i: s}
    IN_AT={}, OUT_AT={},   # {edit word id: source s}: a piece that starts / ends on that word cuts exactly there (a
                           # screen move it must open on, a run-together edge measured by hand); wins over the search
    LEAD=0.04, SIB_LEAD=0.10,   # in-point pad before a word's sound (more before a hiss)
    SLIVER=0.16, MAX_GAP=0.30,  # a quiet pause longer than MAX_GAP inside a kept range becomes a SLIVER
    SLIVER_AT={},          # {word id: s}: keep a longer pause before that word (a timed beat)
    NOTRIM=set(),          # word ids whose pause before them is never trimmed
    GAP=0.11,              # silence between two kept ranges (source seconds), on top of the edge pads
    HOLD_GAP=set(),        # tags whose picture holds its last frame from the scene's end to the next scene (and through
                           # the film's tail) instead of playing on: a screen recording that runs into another scene
                           # (a caption, the next video, the recorder's UI). True = every scene end. Jump cuts inside a
                           # scene still play on
    VOICE_GAIN={},         # {tag: dB} on that range's voice (a quieter second voice; measure on vo.wav)
    ROOM_TONE=None,        # dB vs natural: each source's own room tone looped under its stretches of vo.wav (a cleaned
                           # voice leaves digital silence in every pause: mix.py's dropout RUNS); 0.0 = as it was in the take
    GRADE=None,            # dict(look="natural", room=None, tracks=[FACE_TRACK], vignette=0.0, matte=False, reel=None):
                           # `grade` runs look v2 on the cut's tracks (kit/film/grade.py). The room stays as shot by
                           # default (OWNER_DEFAULTS §2: no vignette, no matte dimming or blur); opt in per film
    TAIL=0.6,              # after the last word (a film's fade; a Reel loops with ~0.4)
    FACES=True,            # YuNet (kit/look/faces.py) on FACE_TRACK: each piece's median face for the speaker box
    FACE_TRACK="aroll",
    FACE=[960.0, 430.0, 330.0],   # [cx, cy, size] in page pixels where no face is found (a screen, a test pattern)
    HINGLISH=False,        # the re-listen's whisper prompt
    # ---- the words on screen (kit/film/build.py)
    SPELL={},              # {"heard": "right"} for every word with that text
    TEXT={},               # {word id: "text"} one word ("" hides it from captions and say())
    RESPELL={},            # {(src, first, last[, "copy"]): "what he said, spelled right"}: placed on its own sound
                           # (kit/cut/respell.py: a forced alignment, never an even spread)
    CAPTIONS=dict(chars=42, pause=0.6, span=3.2),   # a caption ends at a sentence end, at `chars`, a pause, or `span` s
    CAPTIONS_FILE="captions.srt",
    DATA={},               # extra JSON for the page (D.x)
    MOUNTS=[],             # HyperFrames catalog pieces on the page: [dict(name, at, dur, box, vars, z, fit)] (kit/hf/mounts.py)
    STICKMAN=True,         # inline the stickman rig
    # ---- the sound (kit/film/mix.py): beds for kit/audio/mix.py
    MUSIC=[],              # [dict(file, a, b, start | drop + at, under, gap, fade_in, fade_out, even, end_fade)]
                           # a / b / at: seconds, "w<id>", "tag:<tag>", "end", "end-<s>"
    # ---- the render (kit/film/render.py)
    OUT="film_4k.mp4",
    DRAFT_WORKERS=4, WORKERS=3, CHUNK=30,
    # ---- Reels cut from the finished film (kit/film/reels.py): {name: dict(sentences=[(first id, last id)], ...)}
    REELS={},
)

# a Reel's own defaults (the film's settings fill the rest)
REEL_DEFAULTS = dict(W=1080, H=1920, TAIL=0.4, OUT=None, MUSIC=[], DATA={}, MOUNTS=[], FACES=False,
                     START_AT={}, END_AT={}, SENTENCES=[], CAPTIONS_FILE=None)


def _load(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class FilmConfig:
    """films/<name>/film.py (or kit/film/example/film.py) as one object: every DEFAULTS key as an attribute, plus
    .dir (the recipe folder), .F (kit.paths.Film: work, hf, renders, final), .reel (None, or the Reel's name)."""

    def __init__(self, film):
        p = Path(film)
        if not p.exists():
            p = FILMS / film
        p = p.resolve()
        if p.is_file():
            p = p.parent
        self.dir, self.reel, self.parent = p, None, None
        if (p / "film.py").exists():
            mod = _load(p / "film.py", "film_" + p.name.replace("-", "_"))
            for k, v in DEFAULTS.items():
                setattr(self, k, getattr(mod, k, v))
            self.mod = mod
            self.template = p / "src/template.html"
            self.F = Film(p / "film.py")
        elif p.parent.name == "reels" and (p.parent.parent / "film.py").exists():
            self._as_reel(p)
        else:
            raise SystemExit(f"{p}: no film.py (and not <film>/reels/<name>)")
        if not self.SOURCES:
            raise SystemExit(f"{self.dir}: set SOURCES in film.py")
        self.work = self.F.work

    def _as_reel(self, p: Path):
        parent = FilmConfig(p.parent.parent)
        spec = parent.REELS.get(p.name)
        if spec is None:
            raise SystemExit(f"{p}: the film has no REELS[{p.name!r}]")
        for k in DEFAULTS:
            setattr(self, k, getattr(parent, k))
        for k, v in REEL_DEFAULTS.items():
            setattr(self, k, v)
        # the Reel's words are the film's finished ones (spelled, placed): only its own `text` fixes apply on top
        self.SPELL, self.RESPELL, self.TEXT = {}, {}, {}
        for k, v in spec.items():                       # REELS entries use lower-case keys: sentences, music, out, text...
            setattr(self, k.upper(), v)
        self.mod, self.dir, self.reel, self.parent = parent.mod, p, p.name, parent
        self.template = p / "template.html"
        self.F = Film(p / "template.html")
        self.OUT = self.OUT or f"reel_{p.name}.mp4"
        self.CAPTIONS_FILE = self.CAPTIONS_FILE or f"reel_{p.name}_captions.srt"

    # ---- sources and words
    def src(self, c) -> dict:
        s = dict(self.SOURCES[c])
        s.setdefault("base", 0)
        s.setdefault("kind", "cam")
        s.setdefault("speed", self.SPEED)
        s.setdefault("tracks", {"aroll": ""})
        s.setdefault("views", [])
        s.setdefault("landscape", True)
        return s

    def voice_file(self, c) -> Path:
        """What the cut's voice is cut from: the source's `voice`, prep's cleaned voice (`clean`), or the video's audio."""
        s = self.src(c)
        if s.get("voice"):
            return Path(s["voice"])
        if s.get("clean"):
            p = self.work / f"voice{c}_df.wav"
            if not p.exists():
                raise SystemExit(f"source {c}: `clean` is set but there is no {p.name}: run `python -m kit.film {self.dir} prep`")
            return p
        return self.video(c)

    def voice_chain(self, c) -> str:
        """The source's `chain`; for a cleaned source with eq (the default), the measured chain from prep's voice_eq.json."""
        if "chain" in self.SOURCES[c]:
            return self.SOURCES[c]["chain"]
        from kit.film.prep import clean_opts, measured_chain
        o = clean_opts(self.SOURCES[c])
        if o and o["eq"]:
            mc = measured_chain(self, c)
            if mc is None:
                raise SystemExit(f"source {c}: eq is on but voice_eq.json has no entry for it: run `python -m kit.film {self.dir} prep`")
            return mc
        return VOICE_CLEAN

    def video(self, c) -> Path:
        s = self.src(c)
        if s.get("video"):
            return Path(s["video"])
        if s.get("picture"):                           # prep's CFR SDR intermediate (a 4K take)
            p = self.work / f"take{c}.mp4"
            if not p.exists():
                raise SystemExit(f"source {c}: `picture` is set but there is no {p.name}: run `python -m kit.film {self.dir} prep`")
            return p
        probe = job_dir(s["job"]) / "probe.json"
        if not probe.exists():
            raise SystemExit(f"source {c}: no {probe}: run `python -m kit.film {self.dir} prep` (or `shorts probe`)")
        return Path(json.loads(probe.read_text())["working_path"])

    def size(self, c) -> tuple[int, int]:
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0",
                            str(self.video(c))], capture_output=True, text=True, check=True).stdout.strip().split(",")
        return int(r[0]), int(r[1])

    def track_size(self, name) -> tuple[int, int]:
        if name in self.TRACK_SIZE:
            return tuple(self.TRACK_SIZE[name])
        c = next(c for c in self.SOURCES if name in self.src(c)["tracks"])
        return self.size(c)

    def tracks(self) -> list[str]:
        return list(dict.fromkeys(t for c in self.SOURCES for t in self.src(c)["tracks"]))

    def key(self, c, i):
        """A fix map's key for word i of source c: (c, i), or i alone when the film has one source."""
        return (c, i) if len(self.SOURCES) > 1 else i

    def fix(self, table, c, i, default=None):
        return table.get((c, i), table.get(i, default) if len(self.SOURCES) == 1 else default)

    def words(self, c) -> list[dict]:
        """Source c's words (analysis.json) with TIME_FIX / START_FIX / END_FIX applied."""
        s = self.src(c)
        W = json.loads((job_dir(s["job"]) / "analysis.json").read_text())["words"]
        for w in W:
            tf = self.fix(self.TIME_FIX, c, w["i"])
            if tf:
                w["start"], w["end"] = tf
            w["start"] = self.fix(self.START_FIX, c, w["i"], w["start"])
            w["end"] = self.fix(self.END_FIX, c, w["i"], w["end"])
        return W

    def keep(self) -> list[dict]:
        """KEEP as dicts {c, a, b, tag, gap, copy}."""
        one = next(iter(self.SOURCES)) if len(self.SOURCES) == 1 else None
        out = []
        for k in self.KEEP:
            k = list(k)
            if one is not None and isinstance(k[2], str):          # (first, last, tag, ...) with one source
                k = [one] + k
            c, a, b, tag = k[:4]
            gap = next((x for x in k[4:] if isinstance(x, (int, float))), None)
            out.append({"c": c, "a": a, "b": b, "tag": tag, "gap": gap, "copy": "copy" in k[4:]})
        return out

    def eid(self, c, i, copy=False) -> int:
        return self.src(c)["base"] + i + (self.COPY if copy else 0)

    def of_eid(self, e):
        """Edit word id -> (source, word index, copy)."""
        copy = e >= self.COPY
        e0 = e % self.COPY
        c = max((c for c in self.SOURCES if self.src(c)["base"] <= e0), key=lambda c: self.src(c)["base"])
        return c, e0 - self.src(c)["base"], copy

    # ---- generated files (all under output/)
    def track_file(self, name) -> tuple[Path, str | None]:
        """A picture track the page and the Reels use: the graded one (grade step) while it is newer than the cut, else
        the cut's. -> (path, why it is not graded or None)."""
        cut, graded = self.work / f"{name}.mp4", self.work / f"{name}_graded.mp4"
        if graded.exists() and cut.exists() and graded.stat().st_mtime > cut.stat().st_mtime:
            return graded, None
        wants = self.GRADE and name in (self.GRADE.get("tracks") or [self.FACE_TRACK])
        if not wants or self.reel:                     # a Reel's tracks are cut from the film's graded ones
            return cut, None
        return cut, f"{name}: GRADE is set but {graded.name} is " + ("older than the cut" if graded.exists() else "missing") + ": run `grade`"

    @property
    def edl_path(self) -> Path:
        return self.work / "edl.json"

    def edl(self) -> dict:
        if not self.edl_path.exists():
            raise SystemExit(f"no {self.edl_path}: run `python -m kit.film {self.dir} {'reels' if self.reel else 'cut'}` first")
        return json.loads(self.edl_path.read_text())
