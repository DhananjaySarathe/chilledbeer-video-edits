# Presets

Named, approved edit styles. When the user names one, read its README first and follow it; its numbers win over the
generic defaults in `kit/refs/EDITING.md`.

Every preset starts from `kit/refs/OWNER_DEFAULTS.md` (the owner's standing taste) and the planning gate in its §8
(`visual_plan.json` → `kit/hf/plan_check.py`, then precheck with its ambition section at 0 HIGH).

| Preset | For | First used |
|---|---|---|
| [`preset_paper_studio`](paper_studio/README.md) | talking-head tech explainers: 16:9 YouTube long-form plus a 9:16 teaser reel. Real room graded and lit (no cut-out), warm paper + ink + orange design, serif headlines, calm lo-fi bed, beat-cut launch film | `films/how-i-edit` (2026-10-02), approved by the user |
| [`preset_canvas_studio`](canvas_studio/README.md) | talking-head edits, 16:9 long-form and samples. **The default** when no preset is named (since 2026-10-20). One warm seamless stage with a camera (whips, a push through, hard cuts, an overview of the canvas), real pages and logos with dated facts on 3D cards, converging beams, a giant-type hero with a strike, a chart that lands on his last word, and him only in a circle or a card, never cut out (`kit/hf/canvas.js`; skill `canvas-studio`) | `films/chakra-redline` v4 (2026-10-20), "Yeah, it's a nice edit" |
| [`preset_pastel_box`](pastel_box/README.md) | talking-head long-form (16:9, 4K or 1080p) in the owner's reference look: pastel aurora world, the speaker as a moving box (HF.box), serif type on the spoken word, tested UI cards (`kit/hf/studio.js` + `studio_ui.js`). The default from 2026-10-10 to 2026-10-20: draft-first QA, one 4K render, a film is its cut + a scene list | `films/ai-workflows` (2026-10-10), "really, really good" |
| [`preset_redline`](redline/README.md) | minimal long-form and Reels for build / reverse-engineer / model-compare videos: warm graph paper that never moves, Schibsted Grotesk headlines, ONE red pen (underline, circle, strike) only on claim words, pencil sketches, real screens as numbered figures marked on a tracing sheet, his real room in square framed windows, hard cuts, quiet sound (`kit/hf/redline.js`; demo `kit/hf/demos/redline`) | built 2026-10-19 from his `github/reverse-engineer` thumbnail; stills only so far |
| [`preset_paper_collage`](paper_collage/README.md) | Reel hooks and explainer beats in a paper-collage look: photoreal cut-out objects on aged paper, stamped Anton headlines, tape labels, tickets, a drawn chart, red marker ink (`kit/hf/paper.js`, `kit/look/objects.py`; skill `paper-collage`). Not yet used on a real film | reference studied 2026-10-11 (the owner: "I love this kind of thing") |
