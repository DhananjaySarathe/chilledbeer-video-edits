"""The grade: look v2 (kit/look/grade.py --v2) on the cut's camera track, so only what the edit keeps is graded and the
cut is never re-graded (films/ai-workflows/grade_cut.py, kit/reel/prep.py; 2026-10-20). film.py:

    GRADE = dict(look="natural", room="woodoffice", tracks=["aroll"], vignette=0.0, matte=False, reel=None, set="")

  - each shot gets its own exposure and white balance: a shot is a stretch of one take and one view kind (the shots are
    the pieces' take / kind changes, so a café take and a screen recording are never balanced together);
  - the face track is the cut's own (work/<track>.face.json, YuNet in the track's pixels: kit/film/cut.py faces());
  - his room stays as shot (OWNER_DEFAULTS §2: "no blur, dimming, vignette or background replacement"): vignette 0 and
    no matte by default. `matte=True` (personseg masks: the room set back and desaturated per the look) and a vignette
    are opt-ins for a film he asked that of. `set` passes any other look v2 number (GRADE_V2_SET, kit/look/v2.py);
  - the graded track is work/<track>_graded.mp4 (the same frames: checked); build and reels use it while it is newer
    than the cut, and the 4K render refuses an ungraded track when GRADE is set (--force to override).

    uv run python -m kit.film <film> grade [--sheet=12.5] [--force]     (--sheet: one frame in every look, to choose)
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys

from kit.film.cut import frames
from kit.paths import ROOT

DEFAULTS = dict(look="natural", room=None, tracks=None, vignette=0.0, matte=False, reel=None, set="", workers=4)


def cfg(Fm) -> dict:
    if not Fm.GRADE:
        raise SystemExit(f"{Fm.dir}: set GRADE in film.py (e.g. GRADE = dict(look=\"natural\", room=\"woodoffice\"))")
    g = dict(DEFAULTS, **Fm.GRADE)
    g["tracks"] = g["tracks"] or [Fm.FACE_TRACK]
    return g


def shots(Fm, edl, name):
    """Output times where the track's picture changes take or view kind (each such stretch is balanced on its own)."""
    from kit.film.cut import vf_for
    key = lambda p: (str(p["clip"]), p["kind"], vf_for(Fm, name, p["clip"], p["kind"]) is None)   # noqa: E731
    P = edl["pieces"]
    return [round(q["out_a"], 3) for p, q in zip(P, P[1:]) if key(p) != key(q)]


def matte(Fm, src, d, chunk=900):
    """personseg person masks of every frame (from 1920-wide frames), f00001.png ..."""
    n = frames(src)
    if d.exists() and len(list(d.glob("f*.png"))) >= n:
        return d
    d.mkdir(exist_ok=True)
    tmp = d.parent / (d.name + "_frames")
    for a in range(0, n, chunk):
        b = min(n, a + chunk)
        shutil.rmtree(tmp, ignore_errors=True)
        tmp.mkdir()
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{(a - 0.5) / Fm.FPS:.5f}" if a else "0", "-i", str(src), "-frames:v", str(b - a),
                        "-vf", "scale=1920:-2:flags=area", "-start_number", str(a + 1), str(tmp / "f%05d.png")], check=True)
        subprocess.run([str(ROOT / "kit/bin/personseg"), str(tmp), str(d), "--mask"], check=True, stdout=subprocess.DEVNULL)
        print(f"masks {a + 1}-{b} of {n}", flush=True)
    shutil.rmtree(tmp, ignore_errors=True)
    return d


def run(Fm, sheet=None, force=False):
    g = cfg(Fm)
    edl = Fm.edl()
    env = dict(os.environ, GRADE_WORKERS=os.environ.get("GRADE_WORKERS", str(g["workers"])),
               GRADE_PRESET=os.environ.get("GRADE_PRESET", "veryfast"),          # an intermediate: the render re-encodes it
               GRADE_V2_SET=",".join(x for x in (f"vignette={g['vignette']}", g["set"]) if x))
    reel = g["reel"] if g["reel"] is not None else Fm.H > Fm.W
    for name in g["tracks"]:
        src, out = Fm.work / f"{name}.mp4", Fm.work / f"{name}_graded.mp4"
        log = Fm.work / f"{name}_grade.log"
        if not src.exists():
            raise SystemExit(f"no {src}: run the cut first")
        track = Fm.work / f"{name}.face.json"
        if not track.exists():
            subprocess.run([sys.executable, str(ROOT / "kit/look/faces.py"), str(src), str(track)], check=True, cwd=ROOT)
        sh = shots(Fm, edl, name)
        args = [src, out, "--v2", f"--look={g['look']}", f"--track={track}"] + ([f"--room={g['room']}"] if g["room"] else []) + \
            ([f"--shots={','.join(f'{s:.3f}' for s in sh)}"] if sh else []) + (["--reel"] if reel else [])
        if g["matte"]:
            args.append(f"--matte={matte(Fm, src, Fm.work / f'{name}_matte')}")
        if sheet:
            jpg = Fm.work / f"{name}_grade_sheet.jpg"
            subprocess.run([sys.executable, ROOT / "kit/look/grade.py", src, jpg, f"--sheet={sheet}", *args[2:]], check=True, cwd=ROOT, env=env)
            print("->", jpg)
            continue
        if out.exists() and out.stat().st_mtime > src.stat().st_mtime and log.exists() and "frames graded" in log.read_text() and not force:
            print(f"{name}: graded already ({out.name})")
            continue
        print(f"$ grade.py {name}.mp4 -> {out.name} ({len(sh) + 1} shots, look {g['look']}, room {g['room'] or 'paper'}, "
              f"GRADE_V2_SET={env['GRADE_V2_SET']})", flush=True)
        with open(log, "w") as lf:
            r = subprocess.run([sys.executable, str(ROOT / "kit/look/grade.py"), *map(str, args)], stdout=lf, stderr=subprocess.STDOUT, cwd=ROOT, env=env)
        tail = log.read_text().strip().splitlines()[-1:] or [""]
        if r.returncode:
            raise SystemExit(f"grade failed: see {log}")
        a, b = frames(src), frames(out)
        if a != b:
            raise SystemExit(f"{out.name}: {b} frames, the cut has {a}")
        print(f"-> {out} ({b} frames; {tail[0]})")
