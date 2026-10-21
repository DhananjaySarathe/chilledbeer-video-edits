"""The film mix: cleaned voice + music beds + the composition's sound cues, mastered to -14 LUFS / -1.5 dBTP.

Generalised from films/ai-workflows/audio.py (2026-10-10). A film's audio.py only lists its beds:

    from kit.audio.mix import Bed, mix
    beds = [Bed(M / "tech/tech__mixkit__electro-dreams.mp3", 0.0, CH1, start=DROP - PR),       # the hook: its drop on PR
            Bed(M / "chill/chill__lakey-inspired__chill.mp3", CH1, CH2, start=35.0), ...]
    mix(F.work / "cut", ED, beds, total=TOTAL)          # reads vo.wav + cues.json there, writes mix.wav

Rules it enforces (each one a finding on a real film):
  - every bed is set relative to the voice: `under` dB under it while he talks (the owner's rule: about -12 on Reels, -18 with a calm bed on long-form films),
    `gap` dB in the pauses; a bed's level comes from its own body loudness, not its file gain;
  - beds crossfade (`xfade` s, default 0.2) where one ends and the next begins: no hole between chapters;
  - scan(): a bed's used range is checked for its own silent gaps (a track's breakdown fell under a line and the mix
    dropped to digital silence). mix() prints them before mixing; choose another `start` when it reports any;
  - a dropout guard: 50 ms windows under -50 dBFS mid-film are printed (single windows inside a gated synth intro
    are the music's rhythm; a run of them is a hole);
  - small UI cues are thinned to the playbook's 6-12 a minute (none within 0.8 s of a kept cue, at most 2 small ones
    in any 10 s); story sounds (hits, whooshes, stamps) and cues marked `keep` (a result landing) always play;
  - a cue's time is when it should be HEARD (2026-10-11): each sound is shifted so its audible attack (UI sounds,
    impacts) or its peak (whooshes) lands on the cue (a riser starts on its cue and builds), measured from the file itself. Unshifted, the library's
    check hit 100 ms late, the bass hit 85 ms and the chapter whoosh peaked 1.07 s after its card. A cue may say
    align: "start" | "onset" | "peak"; mix(..., align=False) is the old placement;
  - quiet moments (kit/hf/evidence.js S.quiet, written to <cues>.quiet.json by cues.mjs): the music steps back
    (default: out, 0.35 s ramps) so a price, a failure or a reaction lands on the voice alone;
  - the measured music-under-speech level is printed (the owner's rule, measured, not assumed);
  - `even` (dB, default 0 = off; 2026-10-18): a slow leveler on the bed (1.5 s windows) lifts the track's own quieter
    passages toward its body level by up to that much, at the same average level. A critic heard the music "18-22 dB
    under" where the track itself dipped while the film sat at -11.8 overall; even=3 keeps it near the rule there.
    Real silences (25 dB under its body: breaks, fades) are left alone; scan() still reports them.
  - `end_fade` (s, default None = 2.5 s; 2026-10-18): the last bed fades out over the film's last 2.5 s (and the whole
    music over its last 1.2 s), right for a film's outro. A Short that ends on its drop sets it on the last bed (~0.4):
    both fades then take that length, so the drop is heard instead of fading under the last word.
"""
import json
import subprocess
from dataclasses import dataclass
from pathlib import Path

import numpy as np

KIT = Path(__file__).resolve().parents[1]
SR = 48000
SMALL = ("ui__", "whoosh__air-woosh", "whoosh__technology-transition-slide", "typing__")


@dataclass
class Bed:
    file: Path
    a: float                  # film time it starts (the chapter card)
    b: float                  # film time it ends (the next chapter card)
    start: float = 0.0        # track time at `a`
    gap: float = -5.0         # dB vs the voice in pauses
    under: float = -12.0      # dB vs the voice while he talks
    fade_in: float = 0.3
    fade_out: float = 0.3
    even: float = 0.0         # dB: lift the track's own quiet passages toward its body level (0 = off)
    end_fade: float = None    # s: the last bed's fade at the film's end (None = the film default, 2.5 s)
    allow_silence: tuple = () # track-time (a, b) spans whose silence is meant (the break before a placed drop): not warned


def decode(p, start=None, dur=None, ch=2):
    cmd = ["ffmpeg", "-v", "error"] + (["-ss", f"{max(0, start):.4f}"] if start is not None else []) + (["-t", f"{dur:.4f}"] if dur else [])
    raw = subprocess.run(cmd + ["-i", str(p), "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).copy()


def db(x):
    return 20 * np.log10(np.sqrt(np.mean(np.square(x))) + 1e-9)


def level(x, body, most, win=1.5, hop=0.1):
    """Bed.even: lift the passages of x quieter than `body` dB by up to `most` dB (1.5 s RMS windows, smoothed over
    ~1.2 s, so it rides the track's sections, never its beats); windows 25 dB or more under the body stay as they are."""
    h, w = int(hop * SR), int(win * SR)
    if len(x) < w:
        return x
    c = np.arange(0, len(x) - w + 1, h)
    sq = np.concatenate([[0.0], np.cumsum(np.square(x[:, 0].astype(np.float64)))])
    st = 10 * np.log10((sq[c + w] - sq[c]) / w + 1e-12)
    lift = np.where(st < body - 25, 0.0, np.clip(body - st, 0, most))
    k = np.hanning(13); k /= k.sum()
    lift = np.convolve(np.pad(lift, 6, mode="edge"), k, mode="valid")
    g = np.interp(np.arange(len(x)), c + w // 2, lift)
    return x * (10 ** (g / 20))[:, None]


def scan(bed, xfade=0.2, floor=-45.0):
    """Silent 50 ms windows inside the part of the track a bed will play (its fades excluded): [(film_t, track_t)]."""
    dur = bed.b - bed.a + xfade
    x = decode(bed.file, bed.start, dur + 0.1, ch=1)[:, 0]
    w = int(0.05 * SR)
    out = []
    for i in range(int(bed.fade_in * SR), len(x) - w - int(bed.fade_out * SR), w):
        if db(x[i:i + w]) < floor:
            out.append((round(bed.a + i / SR, 2), round(bed.start + i / SR, 2)))
    return out


def thin(cues, near=0.8, window=10.0, per_window=2):
    """Small cues to the playbook's 6-12 a minute: a small cue is dropped when a kept cue is within `near` s of it or
    `per_window` small ones already played in the last `window` s. Story sounds and `keep` cues always play."""
    kept = []
    is_small = lambda c: any(s in c["name"] for s in SMALL) and not c.get("keep")
    for c in sorted(cues, key=lambda c: c["at"]):
        if is_small(c) and (any(abs(k["at"] - c["at"]) < near for k in kept) or
                            sum(1 for k in kept if is_small(k) and c["at"] - window < k["at"] <= c["at"]) >= per_window):
            continue
        kept.append(c)
    return kept


_OFFSETS = {}


def sfx_offset(x, align):
    """Seconds from a sound file's start to the moment that should land on its cue: "onset" = the attack (the first
    5 ms window within 20 dB of the loudest), "peak" = the loudest 5 ms window, "start" = 0."""
    if align == "start":
        return 0.0
    m = x if x.ndim == 1 else x.mean(axis=1)
    w = int(0.005 * SR)
    env = np.sqrt(np.convolve(m * m, np.ones(w) / w, mode="valid")[::w])
    if not len(env) or env.max() <= 0:
        return 0.0
    i = int(np.argmax(env > env.max() * 0.1)) if align == "onset" else int(env.argmax())
    return i * w / SR


def align_of(name, cue=None):
    """How a cue lines up: whooshes by their peak, risers from their start (a riser builds up TO the moment after its
    cue: the caller gives the start of the build), everything else by its attack."""
    if cue and cue.get("align"):
        return cue["align"]
    if any(k in name for k in ("riser", "swell")):
        return "start"
    return "peak" if "whoosh" in name else "onset"


def quiet_env(quiet, total, sr=SR):
    """Gain (linear, per sample) for the music: 1, dipping to `depth` dB inside each quiet window with `ramp` s ramps."""
    t = np.arange(int(total * sr)) / sr
    g_db = np.zeros(len(t), np.float32)
    for q in quiet:
        a, b, d, r = q["a"], q["b"], q.get("depth", -60.0), q.get("ramp", 0.35)
        w = np.clip(np.minimum((t - (a - r)) / r, ((b + r) - t) / r), 0, 1)        # 0 outside, 1 inside, linear ramps
        g_db = np.minimum(g_db, d * w)
    return (10 ** (g_db / 20)).astype(np.float32)


def master(pre: Path, out: Path, lufs=-14.0, tp=-1.5):
    """Two-pass loudnorm (linear) + a 4x-oversampled limiter -> 24-bit WAV."""
    m = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(pre), "-af", f"loudnorm=I={lufs}:TP={tp}:LRA=11:print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    m = json.loads(m[m.rindex("{"):m.rindex("}") + 1])
    lim = 10 ** ((tp - 0.5) / 20)
    af = (f"loudnorm=I={lufs}:TP={tp}:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
          f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,aresample=192000,alimiter=limit={lim:.3f}:level=false,aresample=48000")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(pre), "-af", af, "-c:a", "pcm_s24le", str(out)], check=True)


def mix(work: Path, edl: dict, beds, total: float, out_name="mix.wav", xfade=0.2, sfx_dir=KIT / "sfx", cues_name="cues.json", align=True):
    """work/vo.wav + beds + work/cues.json -> work/mix.wav. edl: the film's edl.json (words with t/e, talk_end)."""
    n = int(total * SR)
    vo = decode(work / "vo.wav", ch=1)[:n, 0]
    vo = np.pad(vo, (0, max(0, n - len(vo))))
    vo_db = db(vo[np.abs(vo) > 1e-3])
    rate = 100
    tt = np.arange(int(total * rate) + 1) / rate
    sp = np.zeros(len(tt))                                              # 1 while he talks (words padded), smoothed
    for w in edl["words"]:
        sp[int((w["t"] - 0.12) * rate):int((w["e"] + 0.2) * rate)] = 1
    k = np.hanning(31); k /= k.sum()
    sp = np.clip(np.convolve(sp, k, mode="same") * 1.6, 0, 1)
    beds = sorted(beds, key=lambda b: b.a)
    music = np.zeros((n, 2), np.float32)
    for j, bd in enumerate(beds):
        last = j == len(beds) - 1
        a = max(0.0, bd.a - (xfade / 2 if j else 0))                     # crossfade: the next bed starts before this one ends
                                                                         # (never before 0: a second layer from 0, e.g. a game's
                                                                         # own sound under the music, went to a negative index)
        b = min(total, bd.b + (0 if last else xfade / 2))
        holes = scan(Bed(bd.file, a, b, bd.start - (bd.a - a), bd.gap, bd.under, bd.fade_in, bd.fade_out), 0)
        holes = [h for h in holes if not any(x <= h[1] <= y for x, y in bd.allow_silence)]
        if holes:
            print(f"WARNING {bd.file.name}: the track is silent at film {holes[0][0]} s (track {holes[0][1]} s) and {len(holes) - 1} more: pick another start")
        dur = b - a
        x = decode(bd.file, bd.start - (bd.a - a), dur + 0.5)[: int(dur * SR)]
        x = np.pad(x, ((0, int(dur * SR) - len(x)), (0, 0)))
        body = db(x[int(min(2, dur / 3) * SR):])
        if bd.even > 0:
            x = level(x, body, bd.even)
            body = db(x[int(min(2, dur / 3) * SR):])
        t = a + np.arange(len(x)) / SR
        g = vo_db + (bd.gap + (bd.under - bd.gap) * np.interp(t, tt, sp)) - body
        fi, fo = (bd.fade_in if j else 0.02), (bd.fade_out if not last else (bd.end_fade if bd.end_fade is not None else 2.5))
        env = np.clip((t - a) / max(fi, 1e-3), 0, 1) * np.clip((b - t) / max(fo, 1e-3), 0, 1)
        i = int(a * SR)
        seg = x * (10 ** (g / 20) * env)[:, None]
        e = min(n, i + len(seg))
        music[i:e] += seg[: e - i]
    tq = np.arange(n) / SR
    tail = beds[-1].end_fade if beds and beds[-1].end_fade is not None else 1.2
    music *= np.clip((total - 0.05 - tq) / max(tail, 1e-3), 0, 1)[:, None]
    quiet_p = work / cues_name.replace(".json", ".quiet.json")
    quiet = json.load(open(quiet_p)) if quiet_p.exists() else []
    if quiet:
        music *= quiet_env(quiet, total)[:n, None]
        spans = ", ".join("%.1f-%.1f" % (q["a"], q["b"]) for q in quiet)
        print(f"quiet: music steps back at {spans}")
    sfx = np.zeros((n, 2), np.float32)
    cues_p = work / cues_name
    raw = json.load(open(cues_p)) if cues_p.exists() else []
    cues = thin(raw)
    print(f"cues: {len(raw)} asked, {len(cues)} played ({len(cues) / (total / 60):.1f} a minute)")
    cache, seen, shifts = {}, set(), []
    for c in cues:
        key = (c["name"], round(c["at"], 2))
        if key in seen:
            continue
        seen.add(key)
        if c["name"] not in cache:
            x = decode(sfx_dir / f"{c['name']}.wav")
            cache[c["name"]] = x / (np.abs(x).max() + 1e-9) * 10 ** (-3 / 20)
        x = cache[c["name"]] * 10 ** (c["gain_db"] / 20)
        mode = align_of(c["name"], c) if align else "start"
        key2 = (c["name"], mode)
        if key2 not in _OFFSETS:
            _OFFSETS[key2] = sfx_offset(cache[c["name"]], mode)
        off = _OFFSETS[key2]
        shifts.append(off)
        i = int(round((c["at"] - off) * SR))
        if i < 0:                                                    # the sound would start before 0: drop its head
            x, i = x[-i:], 0
        e = min(n, i + len(x))
        if i < n:
            sfx[i:e] += x[: e - i]
    if shifts:
        print(f"sfx aligned ({'attack/peak on the cue' if align else 'file start on the cue'}): shifts {min(shifts) * 1000:.0f}-{max(shifts) * 1000:.0f} ms, median {np.median(shifts) * 1000:.0f} ms")
    mixed = vo[:, None] + music + sfx
    fr = int(0.05 * SR)
    holes = [round(i / SR, 2) for i in range(SR, int(edl["talk_end"] * SR) - fr, fr) if db(mixed[i:i + fr, 0]) < -50]
    runs = [h for h in holes if any(abs(h - g - 0.05) < 1e-6 for g in holes)]
    print(f"dropouts (50 ms below -50 dBFS): {holes if holes else 'none'}{'  RUNS (holes, fix them): ' + str(runs) if runs else ''}")
    pre = work / "mix_pre.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "pcm_s24le", str(pre)],
                   input=mixed.astype(np.float32).tobytes(), check=True)
    master(pre, work / out_name)
    pre.unlink()
    on = np.array([sp[min(len(sp) - 1, int(i / SR * rate))] > 0.9 for i in range(0, n - fr, fr)])
    v = np.array([db(vo[i:i + fr]) for i in range(0, n - fr, fr)]); mu = np.array([db(music[i:i + fr, 0]) for i in range(0, n - fr, fr)])
    under = float(np.median(mu[on]) - np.median(v[on])) if on.any() else float("nan")
    print(f"voice {vo_db:.1f} dBFS; music under speech: {under:.1f} dB vs the voice; {len(seen)} sfx -> {work / out_name}")
    return {"under_db": under, "dropouts": holes, "cues": len(cues)}
