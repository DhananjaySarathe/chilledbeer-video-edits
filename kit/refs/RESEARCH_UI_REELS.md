# UI-heavy "AI agent does X for you" Reels: research + recipe (2026-10-10, for films/agent-reel v3)

Why: the owner rejected v2 of the Instinct Reel: too much plain face, the agent/UI barely shown ("take the whole screen
for that, or even use a split screen in some cases. Use a combination"), pauses and thinking moments left in.
This file builds on `RESEARCH.md` § "Viral Shorts in the AI-agent-applies-to-jobs niche" (frames inspected earlier
today) and does not repeat it.

**Evidence labels.** *Observed* = we inspected frames. *Reported* = a third-party article says so. *Vendor* = a tool
company's blog, no method shown. *Inference* = my judgement. Almost no measured data exists on cut pace or layout
share in Shorts; most public numbers are vendor claims. Treat them as a starting point, then check the retention graph.

---

## 0. A fact that changes the UI design: what "Instinct" is

*Reported:* Instinct (Spear Street Technology, founder Noah Shinn) is an invite-only personal AI agent you **text or
call**; it works through connected accounts and "its own computer", with "almost no visible machinery"
([usecarly](https://www.usecarly.com/blog/what-is-instinct-ai/), [Fortune, 2026-09-30](https://fortune.com/2026/09/30/noah-shinn-instinct-ai-assistant-meta-muse-alexandr-wang-tech-series-c-ai-agent-mark-zuckerberg/),
[cellcog](https://cellcog.ai/blog/what-is-instinct-ai/)). No source mentions job applications; that use is his friend's.
*Inference:* if this is the same Instinct (ask the owner), the honest UI is a **message thread** ("Apply" →
the agent's replies) plus the **job sites it acts on** and the **result** (inbox/calendar). A SaaS dashboard with a
kanban would be inventing a product UI that doesn't exist. Keep it generic (no Instinct logo, no copied branding);
platform names as plain wordmark text.

**Best asset by far** (RESEARCH.md: the top niche Short, Varun Mayya 8YuGkHTWf3Q, is mostly REAL screen recordings):
ask the friend for 10-30 s of the actual thread / a screenshot of the scheduled interviews (blur names). Animate mocks
only where no real capture exists.

## 1. How the niche edits face vs UI

- *Observed* (RESEARCH.md): Varun Mayya, "This AI Agent Got Him 12 Interviews…" (430k, [8YuGkHTWf3Q](https://www.youtube.com/shorts/8YuGkHTWf3Q)):
  frame 0 is the agent running; **most of the runtime is screen** (agent terminal, listings, resume diff, LinkedIn);
  while he talks: plain split (screen top, him below) or his face; ends on footage of the hired person.
  "Reddit user applied to 1000 jobs in 24 h" (257k, [F57l22yz4NE](https://www.youtube.com/shorts/F57l22yz4NE)): frame 0
  split (laptop with the post on top, him below), a new shot every ~1.5-3 s.
- *Reported:* AIApply's TikToks (7.3M / 3.4M / 1.6M views) are text-overlay hooks over the product working or a
  skit; the hooks are the outcome/attitude ("Job market is cooked", "I finally got a job offer cause I used AI…"),
  not features ([Playkit teardown](https://playkit.substack.com/p/aiapply-app)).
- *Reported:* the viral 1,000-applications story's payoff is the ratio (1000 → 50 interviews) and "while he slept"
  ([DNA India](https://www.dnaindia.com/viral/report-man-applies-for-1000-jobs-through-ai-in-sleep-gets-shocking-number-of-interview-calls-3126113),
  [MJW Careers](https://mjwcareers.com/this-guy-automatically-applied-to-1000-jobs-in-24-hours-and-got-50-interviews/)).
- Green-screen (creator cut out over the evidence) is the default explainer grammar because it pairs a face (trust)
  with evidence (substance) in one frame ([Socialync glossary](https://www.socialync.io/glossary/green-screen),
  [Neal Schaffer](https://nealschaffer.com/tiktok-green-screen/)); *no retention data* compares it with other layouts.
- **Face share** (*inference from the observed Shorts*): face-dominant frames ≈ 20-35 % of runtime; the face is
  otherwise present small (split bottom, PIP, cut-out). Switches happen on sentence boundaries and on the noun that
  names the thing shown ("…on LinkedIn" → LinkedIn appears). v2 was ≈ 57 % face-dominant (FACE + type-behind 45 % +
  face plain 12 %): that is the gap the owner felt.

## 2. UI animation patterns that read on a phone

| Pattern | Use it for | Duration (inference unless noted) |
|---|---|---|
| Message thread: bubble types in, sent, agent replies stream in | the "say Apply" moment; Instinct's real interface | 2-4 s |
| Mock browser/app window + cursor click ripple + zoom to the clicked element | "connect LinkedIn / Wellfound…" | 1.5-2.5 s per site; zoom ramp 1-2 s, cosine ease ([Screen Studio guide](https://www.temperstack.com/learn/screen-studio/add-zoom-effects/), [screenstudio-alt](https://claudskills.com/skills/screenstudio-alt/SKILL.md)) |
| Auto-typing / file drop into a slot | resume + portfolio upload | 1.5-2.5 s |
| Rows/cards flying into an "Applied" list, ticks per platform | the daily run | 2-3 s |
| Counter ticking up with tiny ticks, chime on the final value ([invideo](https://invideo.io/faq/can-ai-add-sound-design-to-motion-graphics-and-ui-animations/)) | "around 250 applies a day" | 1.2-2 s to land, then **hold ≥ 1.5 s** |
| Red error toasts / "account restricted" banners stacking | "blocked everywhere" | 1.5-2.5 s |
| Notification stack ("Interview scheduled" x5) or a calendar filling | the payoff | 2-3 s |
| Cut-out speaker over full-screen UI | he explains while the UI works | 3-6 s |
| PIP face (circle/rounded) over full-screen UI | long UI passages | 4-8 s |
| Split UI top / face bottom | sentences where both matter | 3-6 s |

Readability: on-screen text needs ~0.3 s/word and ≥ 1.5-2 s per block ([EU captions spec](https://op.europa.eu/documents/d/accessibility/accessible-publishing-captions-requirements),
[headstart.gov](https://headstart.gov/web-standards/ohs-web-communication-standards/captioning),
[Unimelb](https://www.unimelb.edu.au/accessibility/video-captioning/style-guide)). UI text ≥ 40 px on 1080 wide; one
focal element per beat; crop/zoom the UI so the element fills ≥ 50 % of the panel (RESEARCH.md: Ali Abdaal crops to
one column, ~2x). Vendor SaaS-demo guides agree on "one scenario, the key result, highlight clicks, clean demo data"
([darvideo](https://darvideo.tv/blog/best-product-demo-videos-for-saas-tech/), [advids](https://advids.co/blog/saas-ui-demo-videos)).

**Rhythm** (*vendor + inference*): something new on screen every 1-3 s ([OpusClip](https://www.opus.pro/blog/ideal-youtube-shorts-length-format-retention):
"one cut every 2-4 seconds"; Hormozi-style 1-3 s per [Choppity](https://www.choppity.com/tools/recreate-video-editing-style/alex-hormozi/));
**layout changes 2-3 per 10 s**, with intra-layout motion (a click, a row, a counter) between them. Don't change
layout inside a UI action; let the action finish.

## 3. Pacing and trimming

- Pause removal (*vendor*): "cut every pause over 0.3 s and every false start" ([Jupitrr](https://jupitrr.com/how-to/edit-talking-head-videos));
  tools range from 0.1 s ("fast jump cuts") to 0.8 s ([PaceCut](https://play.google.com/store/apps/details?id=com.app.pacecut&hl=en)),
  padding 0.1-0.3 s.
- Speed (*vendor*): speech-only speed-ups of 5-20 % (PaceCut), TimeBolt "turbo" ≈ 12 % ([TimeBolt](https://www.timebolt.io/)).
- Speaking rate (*measured, long-form only*): overperformers and flops both ≈ 180 wpm in 349 videos' first 45 s
  (Prepublish hook study, reported in search; page 403). Pace alone doesn't win; dead air loses.
- Over-cutting backfires, esp. for 35+ viewers ([air.io](https://air.io/en/youtube-hacks/advanced-retention-editing-cutting-patterns-that-keep-viewers-past-minute-8),
  [Pixflow](https://pixflow.net/blog/youtube-video-retention-editing/)); punch-ins 10-20 % at sentence breaks hide jumps, not on every line.
- Captions: +15-25 % retention claimed (*vendor*, OpusClip).
- Instagram ranking (*reported*, Mosseri Jan 2025): watch time first, then likes/reach and sends/reach
  ([Socialinsider](https://socialinsider.io/blog/instagram-reels-algorithm/)).

## 4. Hooks for "my friend got interviews with AI"

No study isolates result-first vs stakes-first. Largest sample (*reported*, 46,605 TikTok hooks): curiosity-gap and
urgency beat direct-address/instructional ([Klap](https://klap.app/blog/hook-examples)). Niche winners put a **number +
the real thing on frame 0** (RESEARCH.md) and AIApply leads with the outcome. *Inference:* the strongest open here is
**contrast in one frame**: the stakes number and the result number together (0 replies → 5 interviews), with a UI
object on screen at frame 0 (an empty inbox/30-day counter that flips to interview invites) and his face in the
split; the friend in the background is proof by 3 s.

## 5. Sound

Three layers: SFX for actions, music for pace ([Motion the Agency](https://www.motiontheagency.com/blog/sound-design-examples-before-after-in-motion)).
Sound only the actions the viewer should notice, same action = same sound, quiet gaps between (invideo). Click: short,
clean transient; pop for appear (0.1-0.3 s); light typing; counter = accelerating ticks + one chime. Our mixer budget
(EDITING.md) is 6-12 cues/min; a UI-heavy Reel will want ~10-14: count the counter tick-run as one cue. Music:
steady 115-130 BPM bed (*inference*), drop on "Apply" and "250", out for "blocked" (keep from v2).

## 6. Split vs full screen in 9:16

Safe zones (community figures for organic Reels: 108 top / 320 bottom / 60 left / 120 right px,
[Outfy](https://www.outfy.com/blog/instagram-safe-zone/), [First Pier](https://www.firstpier.com/resources/instagram-ad-safe-zones);
Meta ads spec is stricter, 14 % / 35 % / 6 %, [Hopper](https://www.hopperhq.com/blog/instagram-reel-size/)). Our house
rule: text in y 270-1250.
- **Full-screen UI + PIP** when the UI has detail to read or an action to watch. UI focal area x 60-960, y 200-1250.
  PIP: circle ~320 px, **left** side (the right rail is covered), centre ≈ (230, 1430): above the bottom 320 px.
- **Split** (UI top 0-1100 ≈ 57 %, face 1100-1920) when his face carries the meaning (warning, emotion) and the UI
  is one simple object. Eyes at y ≈ 1350-1450 so they clear the caption/UI zone; captions on the seam (y ≈ 1050-1150).
- **Full face** only for the human beats (stakes, warning, friend), always with a punch-in or type behind him.

---

## 7. Recipe for the Instinct Reel (target 50-54 s, down from 57.7)

**Layout mix:** UI full-screen + face PIP **30 %** · split UI-top/face-bottom **28 %** · face full (punch-ins, type
behind) **22 %** · kinetic number/text takeovers **10 %** · friend footage (real proof) **10 %**. Face-dominant
≈ 30 % (v2 ≈ 57 %). No layout > 35 %.

| # | Beat (his words) | ~s | Layout | Picture |
|---|---|---|---|---|
| 1 | Month of applying, zero replies | 0-3 | split | top: mail inbox, day counter 1→30, every row "No reply"; red **0 replies**. Him below |
| 2 | One AI agent → 5 interviews tonight; friend preparing | 3-8 | split → full face → friend | inbox flips: 5 "Interview invite" rows slide in (ping each); crash zoom to the friend, tag "interview #1 · tonight" |
| 3 | "The agent is Instinct" | 8-10 | takeover | **INSTINCT** wordmark (plain type), phone thread opens |
| 4 | Connect LinkedIn, Wellfound, Naukri, Indeed, cold mail | 10-16 | full UI + PIP | five site cards, cursor click → "Connected ✓" on each name as he says it, ~1 s each |
| 5 | Give it resume + portfolio | 16-20 | full UI + PIP | PDF + portfolio drop into the thread, "Got it" reply |
| 6 | Every day just say "Apply" | 20-25 | full UI + PIP → takeover | thread: "Apply" types + sends (typing SFX, music drop); agent streams "Applying… LinkedIn 3/10" |
| 7 | Set limits; unlimited → blocked everywhere; 10 per platform | 25-34 | full face → split → split | face punch on "limits"; top: red "Account restricted" toasts stack (music out, S.quiet); then the settings row "10 / day" per platform |
| 8 | Around 250 applies a day | 34-39 | takeover | counter 0→250 (tick run + chime), hold 1.5 s; "/ day" |
| 9 | A week → interviews scheduled; 5 tonight, he's preparing | 39-52 | split → friend → face | calendar fills (5 slots, pings), crash zoom to the friend, end on **5 tonight** echoing frame 0 (loop) |

Show "250" exactly as he says it (5 × 10 = 50 conflicts; owner check stays open).

**Trimming targets:** inter-sentence gaps to 0.08-0.15 s; mid-sentence thinking pauses > 0.25 s cut to ~0.06 s
where quiet both sides; fillers ("uh", hums) out when quiet both sides; edges on the envelope, never mid-word, no
silence inside a breath (house rules); speech 1.10-1.12x if pitch-corrected voice stays natural (re-listen); a jump
cut every 2-4 s, half hidden by layout changes, the rest by 8-15 % punch-ins; no hold over 2 s except the two
readable numbers (250, 5 tonight).
