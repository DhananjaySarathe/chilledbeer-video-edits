"""Footage prep for a 9:16 Reel (from films/youtube-automation-bridge/prep.py, made generic 2026-10-10).

`shorts probe` makes the upright SDR copy (output/jobs/<take>/source.mp4, 1080x1920). Here it goes to CFR, is tracked,
matted and graded WHOLE once (look v2, --reel), so the cut is made from the graded picture and never re-graded.

Steps (each skips when its output exists; --force=<step> redoes one):
  take     work/take.mp4          1080x1920 SDR, CFR (Reel FPS), x264 crf 10 (hflip when FLIP)
  track    work/take.face.json    YuNet face track (kit/look/faces.py)
  matte    work/matte/f00001.png  personseg masks, one per frame (the grade's separation and the cut-outs)
  voice    work/voice_df.wav      WPE dereverb on both mics (kit/reel/dereverb.py, its own venv) then DeepFilterNet3
  grade    work/take_graded.mp4   look v2 --reel with the room profile (kit/look/looks.py)
"""
import os
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TAGS = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"]
STEPS = ("take", "track", "matte", "voice", "grade")


def sh(cmd, **kw):
    print("$", " ".join(str(c) for c in cmd)[:240], flush=True)
    return subprocess.run([str(c) for c in cmd], check=True, **kw)


def nframes(p):
    out = subprocess.run(["ffprobe", "-v", "error", "-count_packets", "-select_streams", "v:0", "-show_entries",
                          "stream=nb_read_packets", "-of", "csv=p=0", str(p)], capture_output=True, text=True, check=True).stdout
    return int(out.strip().split(",")[0])


def take(R, force):
    out = R.work / "take.mp4"
    if out.exists() and not force:
        return
    vf = f"fps={R.FPS},setsar=1" + (",hflip" if R.FLIP else "")
    sh(["ffmpeg", "-v", "error", "-y", "-i", R.source, "-map", "0:v:0", "-an", "-vf", vf, "-fps_mode", "cfr",
        "-c:v", "libx264", "-crf", "10", "-preset", "veryfast", "-g", "30", "-pix_fmt", "yuv420p", *TAGS, "-movflags", "+faststart", out])
    print(f"take: {nframes(out)} frames")


def track(R, force):
    out = R.work / "take.face.json"
    if out.exists() and not force:
        return
    sh(["uv", "run", "python", ROOT / "kit/look/faces.py", R.work / "take.mp4", out], cwd=ROOT)


def matte(R, force):
    d = R.work / "matte"
    n = nframes(R.work / "take.mp4")
    if d.exists() and len(list(d.glob("f*.png"))) >= n and not force:
        return
    d.mkdir(exist_ok=True)
    tmp = R.work / "frames"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir()
    sh(["ffmpeg", "-v", "error", "-y", "-i", R.work / "take.mp4", "-start_number", "1", tmp / "f%05d.png"])
    sh([ROOT / "kit/bin/personseg", tmp, d, "--mask"], stdout=subprocess.DEVNULL)
    shutil.rmtree(tmp, ignore_errors=True)
    print(f"matte: {len(list(d.glob('f*.png')))} masks")


def voice(R, force):
    out = R.work / "voice_df.wav"
    if out.exists() and not force:
        return
    raw, wpe = R.work / "voice_raw.wav", R.work / "voice_wpe.wav"
    sh(["ffmpeg", "-v", "error", "-y", "-i", R.source, "-map", "0:a:0", "-vn", "-ar", "48000", raw])          # both mics
    src = raw
    if R.DEREVERB and (Path.home() / ".venvs/wpe/bin/python").exists():
        sh([Path.home() / ".venvs/wpe/bin/python", ROOT / "kit/reel/dereverb.py", raw, wpe], stdout=subprocess.DEVNULL)
        src = wpe
    sh([Path.home() / ".venvs/df/bin/deepFilter", src, "-o", R.work], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    (R.work / f"{src.stem}_DeepFilterNet3.wav").rename(out)
    raw.unlink(missing_ok=True)
    wpe.unlink(missing_ok=True)
    print("voice ->", out)


def grade(R, force):
    out = R.work / "take_graded.mp4"
    log = R.work / "grade.log"
    if out.exists() and log.exists() and "frames graded" in log.read_text() and not force:
        return
    env = dict(os.environ)
    env.setdefault("GRADE_WORKERS", "4")          # leave room for another session's render
    env.setdefault("GRADE_PRESET", "veryfast")    # the graded take is an intermediate (the cut re-encodes it at crf 12)
    with open(log, "w") as lf:
        sh(["uv", "run", "python", ROOT / "kit/look/grade.py", R.work / "take.mp4", out, "--v2", "--reel", f"--look={R.LOOK}",
            f"--track={R.work / 'take.face.json'}", f"--room={R.ROOM}", f"--matte={R.work / 'matte'}"],
           stdout=lf, stderr=subprocess.STDOUT, cwd=ROOT, env=env)
    print(f"grade: {log.read_text().strip().splitlines()[-1]}")


def run(R, only=None, force=()):
    R.work.mkdir(parents=True, exist_ok=True)
    for step in STEPS:
        if only and step not in only:
            continue
        globals()[step](R, step in force)
