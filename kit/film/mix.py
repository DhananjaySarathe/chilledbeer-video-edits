"""The mix: vo.wav + the MUSIC beds + the page's cues (work/cues.json, cues.quiet.json) -> work/mix.wav, mastered to
-14 LUFS / -1.5 dBTP by kit/audio/mix.py (music ~18 dB under the voice on a film, ~12 on a Reel, while he talks, lifted in pauses, out in quiet
moments; small cues thinned; every sound's attack or peak on its cue).

A MUSIC bed is a dict (as kit/reel's): file (under kit/music), a, b, and where the track starts:
  start=12.0          track seconds at a; moved to the nearest downbeat within half a bar (snap=False keeps it as typed)
  drop="auto", at=…   the track's biggest rise (a drop, a build landing) lands on the moment `at`
  drop="section:2"    its 2nd section start lands on `at`
  drop=52.42, at=…    a hand-measured drop (track seconds) lands on `at`; never moved
  end_on="track_end"  the track's own ending lands on b (the last bed of a film or Reel)
under, gap, fade_in, fade_out, even, end_fade as kit/audio/mix.py Bed. a / b / at take seconds, "w<id>" (that word's
start on the cut), "tag:<tag>" (the first piece with that KEEP tag), "end" or "end-<s>"; "w<id>-3.2" / "tag:<tag>+1"
offsets one by seconds (a bed that starts 3.2 s before the word its drop lands on).

The drops, sections and downbeats come from the music map (kit/audio/beats.py -> kit/music/beats.json). music_map()
gives them in film time: build.py hands them to the page as D.music (HF.music.snap lands a card on the beat), and
run() writes work/music.json with the findings qa.py reports (--music): a bed that enters off its downbeat, and a
section change in the music (6 dB or more) with no story sound near it (nothing happens on screen as the music turns;
a fall into the outro in the film's last 8 s is its ending, not a finding).

    uv run python -m kit.film <film> mix
"""
from __future__ import annotations

import json
import re

import numpy as np

from kit.audio import beats as BT
from kit.audio.mix import SMALL, Bed, mix as kmix
from kit.paths import ROOT

MUSIC_DIR = ROOT / "kit/music"
TURN_DB = 6.0           # a section change this loud (either way) is a turn the viewer hears
NEAR = 0.6              # ... and a story sound within this many seconds of it makes it motivated
OFF_BEAT = 0.08         # a bed entering further than this from a downbeat starts mid-bar


def when(edl, v):
    if isinstance(v, (int, float)):
        return float(v)
    m = re.match(r"^(w\d+|tag:[\w-]+)([+-][0-9.]+)$", v)                # "w250-3.2": 3.2 s before word 250
    if m:
        return when(edl, m.group(1)) + float(m.group(2))
    if v == "end":
        return edl["total"]
    if v.startswith("end-"):
        return edl["total"] - float(v[4:])
    if v.startswith("tag:"):
        return next(p["out_a"] for p in edl["pieces"] if p.get("tag") == v[4:])
    if v.startswith("w"):
        i = int(v[1:])
        return next(w["t"] for w in edl["words"] if w["i"] == i)
    return float(v)


def snap_start(e, start, limit=None):
    """The downbeat nearest `start` within half a bar (not past `limit`), or `start` when the map can't say."""
    if not e or not e["steady"] or not e["downbeats"]:
        return start
    d = np.array(e["downbeats"])
    if limit is not None:
        d = d[d <= limit]
    if not len(d):
        return start
    k = float(d[np.argmin(np.abs(d - start))])
    return k if abs(k - start) <= 2 * 60 / e["bpm"] else start


def resolve(m, a, b, edl, tracks):
    """(start, how) for one MUSIC bed: the track second that plays at film time a."""
    e = BT.entry(m["file"], tracks)
    span = b - a
    if "start" in m:
        s = float(m["start"])
        if m.get("snap", True) and e:
            t = snap_start(e, s)
            return t, f"start {s:g} -> downbeat {t:g}" if abs(t - s) > 1e-3 else f"start {s:g} (a downbeat)"
        return s, f"start {s:g}" + ("" if e else " (no music map: not snapped)")
    if m.get("end_on") == "track_end":
        if not e:
            raise SystemExit(f"{m['file']}: end_on needs the music map (python -m kit.audio.beats --check)")
        d = [x for x in (e["downbeats"] if e["steady"] else []) if x <= e["duration"] - span]
        s = max(d) if d else max(0.0, e["duration"] - span)            # the last downbeat that still fits the bed
        return s, f"the track's ending on {b:.2f} s (start {s:g}, {e['duration'] - s - span:.2f} s of it after the end)"
    if "drop" in m and not isinstance(m["drop"], str):
        return m["drop"] - (when(edl, m["at"]) - a), f"drop {m['drop']} on {m['at']} (hand-measured)"
    if "drop" in m:
        if not e:
            raise SystemExit(f"{m['file']}: drop={m['drop']!r} needs the music map (python -m kit.audio.beats --check)")
        at = when(edl, m["at"])
        lead = at - a
        secs = e["sections"]
        if m["drop"].startswith("section:"):
            cands = [secs[int(m["drop"].split(":")[1]) - 1]]
        else:
            cands = sorted(secs, key=lambda s: -s["rise"])
        fit = [s for s in cands if s["t"] - lead >= 0 and s["t"] - lead + span <= e["duration"] - 0.3]
        if not fit:
            raise SystemExit(f"{m['file']}: no section start fits drop={m['drop']!r} at {at:.2f} s for a {span:.1f} s bed "
                             f"(sections: {', '.join(str(s['t']) for s in secs)}); pick another track or a shorter bed")
        s = fit[0]
        return s["t"] - lead, f"its section at {s['t']} s ({s['rise']:+.1f} dB) on {m['at']} ({at:.2f} s)"
    return 0.0, "start 0"


def plan(Fm, edl):
    """[(MUSIC dict, a, b, start, how, map entry)] in film order."""
    tracks = BT.load()
    out = []
    for m in Fm.MUSIC:
        a, b = when(edl, m.get("a", 0.0)), min(edl["total"], when(edl, m.get("b", "end")))
        start, how = resolve(m, a, b, edl, tracks)
        out.append((m, a, b, max(0.0, start), how, BT.entry(m["file"], tracks)))
    return out


def music_map(Fm, edl, planned=None):
    """The beds' musical events in film time: {beds, beats, downbeats, sections: [{t, rise}], drops: [t]} (D.music)."""
    M = {"beds": [], "beats": [], "downbeats": [], "sections": [], "drops": []}
    for m, a, b, start, how, e in planned or plan(Fm, edl):
        bed = {"file": m["file"], "a": round(a, 3), "b": round(b, 3), "start": round(start, 3), "how": how}
        if e:
            film = lambda x: a + (x - start)
            inb = lambda t: a - 1e-6 <= t <= b
            # a bed placed by its drop starts where the drop puts it (the entry sits under the crossfade): only a bed
            # given a start or end_on is held to its downbeat
            placed = "drop" in m
            bed["entry_ms"] = None if placed or not e["downbeats"] else round(min(abs(np.array(e["downbeats"]) - start)) * 1000)
            bed["steady"] = e["steady"]
            M["beats"] += [round(film(x), 3) for x in e["beats"] if inb(film(x))]
            if e["steady"]:
                M["downbeats"] += [round(film(x), 3) for x in e["downbeats"] if inb(film(x))]
            M["sections"] += [{"t": round(film(s["t"]), 3), "rise": s["rise"]} for s in e["sections"] if a + 0.5 < film(s["t"]) < b - 0.5]
            if isinstance(m.get("drop"), str) or isinstance(m.get("drop"), (int, float)):
                M["drops"].append(round(when(edl, m["at"]), 3))
        M["beds"].append(bed)
    for k in ("beats", "downbeats", "drops"):
        M[k] = sorted(set(M[k]))
    M["sections"].sort(key=lambda s: s["t"])
    return M


def findings(M, cues):
    """What qa.py reports from the music map: [{t, id, detail, fix}] (MEDIUM)."""
    story = sorted(c["at"] for c in cues if c.get("keep") or not any(s in c["name"] for s in SMALL))
    out = []
    for bed in M["beds"]:
        if bed.get("steady") and bed.get("entry_ms") is not None and bed["entry_ms"] > OFF_BEAT * 1000:
            out.append({"t": bed["a"], "id": f"music-entry@{bed['a']:.1f}", "detail": f"{bed['file'].split('/')[-1]} enters "
                        f"{bed['entry_ms']} ms off its downbeat (mid-bar)", "fix": "drop snap=False, or start on a downbeat"})
    end = max((b["b"] for b in M["beds"]), default=0.0)
    for s in M["sections"]:
        if s["rise"] < 0 and s["t"] > end - 8.0:                       # the music falling into its outro as the film ends
            continue
        if abs(s["rise"]) >= TURN_DB and not any(abs(t - s["t"]) <= NEAR for t in story + M["drops"]):
            out.append({"t": s["t"], "id": f"music-turn@{s['t']:.1f}", "detail": f"the music turns at {s['t']:.2f} s "
                        f"({s['rise']:+.1f} dB) with no story sound near it", "fix": "land a reveal or a card there "
                        "(HF.music.near), or move the bed's start so the turn falls on a moment"})
    return out


def beds(Fm, edl, planned=None):
    out = []
    for m, a, b, start, how, e in planned or plan(Fm, edl):
        # a placed drop's own break (a riser, half a second of nothing, then the hit) is meant: up to 2.5 s before it
        drop_t = start + (when(edl, m["at"]) - a) if "drop" in m else None
        out.append(Bed(MUSIC_DIR / m["file"], a, b, start, m.get("gap", -5.0), m.get("under", -12.0 if Fm.reel else -18.0),   # OWNER_DEFAULTS §4
                       m.get("fade_in", 0.3), m.get("fade_out", 0.3), even=m.get("even", 0.0), end_fade=m.get("end_fade"),
                       allow_silence=((drop_t - 2.5, drop_t + 0.05),) if drop_t is not None else ()))
    return out


def run(Fm):
    edl = Fm.edl()
    if not Fm.MUSIC:
        print("NOTE: no MUSIC beds (the owner's default: a calm bed ~18 dB under the voice on a film, ~12 on a Reel): voice and cues only")
    planned = plan(Fm, edl)
    for m, a, b, start, how, e in planned:
        print(f"music {m['file'].split('/')[-1]} {a:.2f}-{b:.2f} s: {how}")
    M = music_map(Fm, edl, planned)
    cues_p = Fm.work / "cues.json"
    M["findings"] = findings(M, json.load(open(cues_p)) if cues_p.exists() else [])
    for f in M["findings"]:
        print(f"MUSIC {f['id']}: {f['detail']} -> {f['fix']}")
    (Fm.work / "music.json").write_text(json.dumps(M, indent=1))
    return kmix(Fm.work, edl, beds(Fm, edl, planned), total=edl["total"])
