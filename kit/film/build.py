"""The page: the film's template with the kit inlined (kit/hf/vendor.py) and the cut's data, staged as a HyperFrames
project in F.hf; the words on screen (spellings, respelled text placed on its sound); captions.srt; the page's sound
cues; precheck (the defect and ambition gate, OWNER_DEFAULTS §8).

MOUNTS (film.py) are HyperFrames catalog pieces (kit/hf/catalog), written into the page's root composition as static
sub-compositions (kit/hf/mounts.py: a mount made by the page's script is never rendered).
The template gets D = { total, talk, pieces, words, caps, tracks, faces?, music?, ...DATA } at /*DATA*/ (music: the
MUSIC beds' beats, downbeats and sections in film time, kit/film/mix.py music_map, read by HF.music), and __TOTAL__ /
__TALK__ / __END-<s>__ (the total minus s: a closing clip's static data-start, memory hf-kit-gotchas 12) in its text.
Each picture track is assets/<name>.mp4 (a hard link to work/<name>.mp4), so a static
<video id="aroll" src="assets/aroll.mp4" data-start="0" data-duration="__TOTAL__" ...> plays the cut.

    uv run python -m kit.film <film> build | cues | precheck | snap --at=3,12.5
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

from kit.paths import ROOT

sys.path.insert(0, str(ROOT / "kit/hf"))
import vendor  # noqa: E402

CUES_JS = ROOT / "kit/presets/paper_studio/example/cues.mjs"
ENV = dict(os.environ, HYPERFRAMES_NO_UPDATE_CHECK="1")


def run(cmd, **kw):
    print("$", " ".join(str(c) for c in cmd)[:220], flush=True)
    return subprocess.run([str(c) for c in cmd], **kw)


def link(src, dst):
    """The big media in the HF project are hard links (no second copy)."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.exists() and dst.stat().st_ino == src.stat().st_ino:
        return
    dst.unlink(missing_ok=True)
    os.link(src, dst)


# ---------------------------------------------------------------- the words on screen
def respelled(Fm, edl):
    """RESPELL texts placed on their own sound (kit/cut/respell.py place(): a forced alignment of the whole text on the
    range's cleaned voice; ranges that follow each other in one take aligned as one run; a crowded slot spills only
    inside its own piece). -> ({edit id: text}, {edit id: (t, e) on the film}). Cached in work/words_respelled.json
    until edl.json or the texts change. From films/reverse-engineer/shorts/cut.py film_respelled() (2026-10-18: an
    even spread put captions up to 1.5 s off)."""
    if not Fm.RESPELL:
        return {}, {}
    key = hashlib.sha1(json.dumps({str(k): v for k, v in Fm.RESPELL.items()}, sort_keys=True).encode()).hexdigest()[:12]
    stamp = f"{Fm.edl_path.stat().st_mtime}-{key}"
    cache = Fm.work / "words_respelled.json"
    if cache.exists():
        c = json.loads(cache.read_text())
        if c.get("stamp") == stamp:
            return {int(k): v for k, v in c["text"].items()}, {int(k): tuple(v) for k, v in c["times"].items()}
    from kit.cut.respell import place
    from kit.film.cut import voice
    from shorts.analyze.align import Aligner, load_vocab
    al, vocab = Aligner(), load_vocab()
    have = {w["i"] for w in edl["words"]}
    piece_of = {}
    for p in edl["pieces"]:
        for i in range(p["w"][0], p["w"][1] + 1):
            piece_of.setdefault(i, p)
    def norm(k):                                   # (src, first, last[, "copy"]), or (first, last[, "copy"]) with one source
        copy, k = "copy" in k, [x for x in k if x != "copy"]
        return (next(iter(Fm.SOURCES)), k[0], k[1], copy) if len(k) == 2 else (k[0], k[1], k[2], copy)
    keys = sorted(Fm.RESPELL, key=lambda k: (str(norm(k)[0]), norm(k)[3], norm(k)[1]))
    runs = []
    for k in keys:
        c, a, b, copy = norm(k)
        if runs and norm(runs[-1][-1])[0] == c and norm(runs[-1][-1])[3] == copy and norm(runs[-1][-1])[2] + 1 == a:
            runs[-1].append(k)
        else:
            runs.append([k])
    v16, words, texts, times = {}, {}, {}, {}
    for r in runs:
        c, _, _, copy = norm(r[0])
        ids = [i for k in r for i in range(norm(k)[1], norm(k)[2] + 1)]
        eids = [Fm.eid(c, i, copy) for i in ids]
        if not any(e in have for e in eids):
            continue                                            # ranges the cut no longer keeps
        if c not in v16:
            words[c] = Fm.words(c)
            v16[c] = voice(Fm, c, sr=16000)
        W = words[c]
        slots = [(W[i]["start"], W[i]["end"]) for i in ids]
        nxt = W[ids[-1] + 1]["start"] if ids[-1] + 1 < len(W) else slots[-1][1] + 1.5
        t0, t1 = max(0.0, slots[0][0] - 0.4), min(slots[-1][1] + 1.5, max(slots[-1][1] + 0.3, nxt + 0.15))
        grp = [id(piece_of[e]) if e in piece_of else -1 for e in eids]
        tx, tm = place(" ".join(Fm.RESPELL[k] for k in r), v16[c][int(t0 * 16000):int(t1 * 16000)], t0, slots, al, vocab, group=grp)
        for e, s_, m in zip(eids, tx, tm):
            if e not in have:
                continue
            texts[e] = s_
            p = piece_of.get(e)
            if m and p:
                sp = p.get("speed", 1.0) or 1.0
                fa = min(max(p["out_a"] + (m[0] - p["src_a"]) / sp, p["out_a"]), p["out_b"] - 0.03)
                fb = min(p["out_b"], max(p["out_a"] + (m[1] - p["src_a"]) / sp, fa + 0.03))
                times[e] = (round(fa, 3), round(fb, 3))
    cache.write_text(json.dumps({"stamp": stamp, "text": {str(k): v for k, v in texts.items()}, "times": {str(k): v for k, v in times.items()}}))
    print(f"respelled: {len(texts)} words placed ({len(times)} re-timed on their sound)")
    return texts, times


def fixed_words(Fm, edl):
    """The cut's words as shown: RESPELL text (and its measured times), then TEXT (one word; "" hides it), then SPELL."""
    texts, times = respelled(Fm, edl)
    out = []
    for w in edl["words"]:
        w = dict(w)
        if w["i"] in texts:
            w["text"] = texts[w["i"]]
        if w["i"] in times:
            w["t"], w["e"] = times[w["i"]]
        if w["i"] in Fm.TEXT:
            w["text"] = Fm.TEXT[w["i"]]
        elif w["text"] in Fm.SPELL:
            w["text"] = Fm.SPELL[w["text"]]
        out.append(w)
    return out


def caption_groups(Fm, words):
    """[{t, e, ids, text}]: a caption ends at a sentence end, at CAPTIONS chars, at a pause or after `span` s
    (films/xchakra and films/ai-workflows build.py); each starts on its first word and ends just before the next."""
    cfg = {**dict(chars=42, pause=0.6, span=3.2), **(Fm.CAPTIONS or {})}
    caps, cur = [], []
    for w in [w for w in words if w["text"]]:
        if cur and (len(" ".join(x["text"] for x in cur + [w])) > cfg["chars"] or w["t"] - cur[-1]["e"] > cfg["pause"]
                    or w["e"] - cur[0]["t"] > cfg["span"]):
            caps.append(cur)
            cur = []
        cur.append(w)
        if w["text"].endswith((".", "?", "!", '."', '?"', "!\"")):
            caps.append(cur)
            cur = []
    if cur:
        caps.append(cur)
    out, prev = [], 0.0
    for k, c in enumerate(caps):
        a = max(c[0]["t"], prev + 0.02)
        b = min(c[-1]["e"] + 0.25, caps[k + 1][0]["t"] - 0.02) if k + 1 < len(caps) else c[-1]["e"] + 0.4
        b = max(b, a + 0.4)
        out.append({"t": round(a, 3), "e": round(b, 3), "ids": [x["i"] for x in c], "text": " ".join(x["text"] for x in c)})
        prev = b
    return out


def srt(Fm, caps):
    def ts(t):
        ms = int(round(t * 1000))
        return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
    p = Fm.F.final / Fm.CAPTIONS_FILE
    p.write_text("\n".join(f"{k + 1}\n{ts(c['t'])} --> {ts(c['e'])}\n{c['text']}\n" for k, c in enumerate(caps)))
    print(f"-> {p}: {len(caps)} captions")


# ---------------------------------------------------------------- the page
def build(Fm):
    edl = Fm.edl()
    F = Fm.F
    F.stage()
    if not (F.hf / "hyperframes.json").exists():
        (F.hf / "hyperframes.json").write_text(json.dumps({"name": F.name, "paths": {"assets": "assets"}}) + "\n")
    vendor.copy_assets(F.hf)
    tracks = {}
    for name in edl.get("tracks", {}):
        src, why = Fm.track_file(name)
        if not src.exists():
            raise SystemExit(f"no {src}: run the cut first")
        if why:
            print("NOTE:", why, "(this page shows the ungraded cut)")
        link(src, F.assets / f"{name}.mp4")
        tracks[name] = f"assets/{name}.mp4"
    words = fixed_words(Fm, edl)
    caps = caption_groups(Fm, words)
    total = edl["total"]
    D = {"total": total, "talk": edl["talk_end"], "pieces": edl["pieces"], "words": words, "caps": caps, "tracks": tracks}
    if edl.get("faces"):
        D["faces"] = edl["faces"]
    if Fm.MUSIC:                                   # the beds' beats, downbeats and sections in film time (HF.music)
        from kit.film import mix as MX
        D["music"] = MX.music_map(Fm, edl)
    D.update(Fm.DATA)
    tpl = Fm.template.read_text()
    if Fm.MOUNTS:                                  # catalog pieces, written into the root composition (kit/hf/mounts.py)
        import mounts
        from kit.film.mix import when
        tpl = mounts.install(F.hf, Fm.MOUNTS, [when(edl, m["at"]) for m in Fm.MOUNTS], tpl)
        print(f"mounts: {', '.join(m['name'] for m in Fm.MOUNTS)} ({mounts.look_of(tpl)} look)")
    html = vendor.inline(tpl, stickman=Fm.STICKMAN)
    html = html.replace("/*DATA*/", "const D = " + json.dumps(D) + ";").replace("__TOTAL__", f"{total}").replace("__TALK__", f"{edl['talk_end']}")
    html = re.sub(r"__END-([0-9.]+)__", lambda m: f"{total - float(m.group(1)):.4f}", html)
    (F.hf / "index.html").write_text(html)
    credits(Fm, tpl)                               # the film's own template: the inlined kit mentions HF.emoji in its docs
    print(f"-> {F.hf / 'index.html'}: {len(edl['pieces'])} pieces, {len(words)} words, {len(caps)} captions, total {total:.2f} s")
    srt(Fm, caps)
    return F.hf


def credits(Fm, html):
    """output/final/<film>/credits.txt: every credit the film owes, to paste into the description: the MUSIC beds whose
    licence asks for one (kit/music/library.json "credit") and the animated emoji (Noto, CC BY 4.0) when the page uses any."""
    lib = {t["file"]: t for t in json.loads((ROOT / "kit/music/library.json").read_text())}
    lines = []
    for m in Fm.MUSIC:
        t = lib.get("music/" + m["file"])
        if t and "none" not in t["credit"].lower() and t["credit"] not in lines:
            lines.append(t["credit"])
    if vendor.emoji_used(html):
        lines.append("Animated emoji: Google Noto Emoji (CC BY 4.0)")
    out = Fm.F.final / (f"reel_{Fm.reel}_credits.txt" if Fm.reel else "credits.txt")   # a Reel shares the film's final folder
    if lines:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text("\n\n".join(lines) + "\n")
        print(f"credits: {len(lines)} -> {out} (paste into the description)")
    elif out.exists():
        out.unlink()


def lint(Fm):
    r = run(["npx", "hyperframes", "lint", Fm.F.hf], cwd=ROOT, env=ENV, capture_output=True, text=True)
    print(r.stdout[-1500:], r.stderr[-600:])
    return r.returncode


def cues(Fm):
    """The page's sound cues (sfx() calls) -> work/cues.json, plus cues.holds.json (declared holds) and cues.quiet.json
    (where the music steps back). The page needs at least one cue (cues.mjs waits for one)."""
    out = Fm.work / "cues.json"
    r = run(["node", CUES_JS, Fm.F.hf / "index.html", out], cwd=ROOT, capture_output=True, text=True)
    print(r.stdout.strip(), r.stderr.strip()[-400:])
    if r.returncode or "ERRORS" in r.stdout:
        raise SystemExit("cues: page errors (above): fix the template")
    return out


def precheck(Fm, force=False, ambition=True):
    """kit/qa/precheck.mjs on the page (defects + ambition, OWNER_DEFAULTS §8). A HIGH stops the draft unless --force."""
    r = run(["node", ROOT / "kit/qa/precheck.mjs", Fm.F.hf / "index.html", "--fps=5", f"--holds-out={Fm.work / 'holds.json'}",
             f"--json={Fm.work / 'precheck.json'}"] + ([] if ambition else ["--no-ambition"]), cwd=ROOT, capture_output=True, text=True)
    print(r.stdout[-3500:], r.stderr[-400:])
    if r.returncode == 3 and not force:
        raise SystemExit("precheck: HIGH findings (above). Fix the template, or pass --force to go on anyway")
    return r.returncode


def snap(Fm, times):
    out = Fm.F.renders / "snap"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    r = run(["npx", "hyperframes", "snapshot", Fm.F.hf, "-o", out, "--no-end", "--describe", "false", "--at", ",".join(f"{t}" for t in sorted(times))],
            cwd=ROOT, env=ENV, capture_output=True, text=True)
    print(r.stdout[-800:], r.stderr[-800:])
    return out
