"""Renders: the 1080p draft (for qa.py and the critic) and the one 4K render, each muxed with the mix and checked.

  draft    build -> lint -> cues -> precheck (stops on HIGH) -> mix -> `hyperframes render --quality draft` at 1080p
           -> renders/draft_av.mp4 -> kit/qa/qa.py (cuts, duration, size, holds). Returns qa's exit code (3 = FAIL)
  render   the same checks, then kit/hf/render4k.py (30 s chunks, videos kept from streaming; a finished chunk is
           skipped on a re-run) -> renders/raw.mp4 -> mux -> output/final/<video>/<OUT> -> qa.py again
  mux      renders/raw.mp4 (or draft.mp4 with --draft) + work/mix.wav -> the deliverable (AAC 320k, -aac_pns 0)

One heavy render at a time on this Mac (OWNER_DEFAULTS §7): `render` waits for nothing, so check first.
"""
from __future__ import annotations

import sys

from kit.film import build as B
from kit.film import mix as M
from kit.paths import ROOT


def prepare(Fm, force=False, ambition=True):
    """build, lint, cues, precheck, mix: everything a render needs, in the order that fails fastest."""
    B.build(Fm)
    B.lint(Fm)
    B.cues(Fm)
    B.precheck(Fm, force=force, ambition=ambition)
    M.run(Fm)


def mux(Fm, draft=False):
    src = Fm.F.renders / ("draft.mp4" if draft else "raw.mp4")
    out = (Fm.F.renders / "draft_av.mp4") if draft else (Fm.F.final / Fm.OUT)
    if not src.exists():
        raise SystemExit(f"no {src}: render first")
    out.parent.mkdir(parents=True, exist_ok=True)
    B.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-i", Fm.work / "mix.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy",
           "-c:a", "aac", "-aac_pns", "0", "-b:a", "320k", "-ar", "48000", "-shortest", "-movflags", "+faststart", out], check=True)
    print("->", out)
    return out


def qa(Fm, video, size):
    edl = Fm.edl()
    holds = ",".join(str(p) for p in (Fm.work / "holds.json", Fm.work / "cues.holds.json") if p.exists())
    r = B.run([sys.executable, ROOT / "kit/qa/qa.py", video, f"--cuts={Fm.work / 'cuts.json'}", f"--expect-duration={edl['total']:.3f}",
               f"--expect-size={size}", f"--fps={Fm.FPS}", f"--voice={Fm.work / 'vo.wav'}", f"--json={Fm.work / ('qa_' + video.stem + '.json')}"]
              + ([f"--holds={holds}"] if holds else [])
              + ([f"--music={Fm.work / 'music.json'}"] if (Fm.work / "music.json").exists() else []), cwd=ROOT)
    return r.returncode


def draft(Fm, force=False, ambition=True, workers=None):
    prepare(Fm, force, ambition)
    out = Fm.F.renders / "draft.mp4"
    portrait = Fm.H > Fm.W
    r = B.run(["npx", "hyperframes", "render", Fm.F.hf, "-o", out, "--fps", str(Fm.FPS), "--quality", "draft",
               "--workers", str(workers or Fm.DRAFT_WORKERS)] + ([] if portrait else ["--resolution", "1080p"]), cwd=ROOT, env=B.ENV)
    if r.returncode:
        raise SystemExit("draft render failed")
    av = mux(Fm, draft=True)
    return qa(Fm, av, f"{Fm.W}x{Fm.H}" if portrait else "1920x1080")


def render(Fm, force=False, ambition=True, skip_checks=False):
    """The one 4K render (16:9: 3840x2160; a Reel renders at its page size, 1080x1920)."""
    stale = [why for name in Fm.edl().get("tracks", {}) for why in [Fm.track_file(name)[1]] if why]
    if stale and not force:
        raise SystemExit("render: " + "; ".join(stale) + " (or --force to render the ungraded cut)")
    if not skip_checks:
        prepare(Fm, force, ambition)
    raw = Fm.F.renders / "raw.mp4"
    if Fm.H > Fm.W:
        r = B.run(["npx", "hyperframes", "render", Fm.F.hf, "-o", raw, "--fps", str(Fm.FPS), "--quality", "delivery",
                   "--workers", str(Fm.WORKERS)], cwd=ROOT, env=B.ENV)
        size = f"{Fm.W}x{Fm.H}"
    else:
        r = B.run([sys.executable, ROOT / "kit/hf/render4k.py", Fm.F.hf, f"--out={raw}", f"--fps={Fm.FPS}", f"--workers={Fm.WORKERS}",
                   f"--chunk={Fm.CHUNK}"], cwd=ROOT)
        size = "3840x2160"
    if r.returncode:
        raise SystemExit("render failed")
    return qa(Fm, mux(Fm), size)
