/*
 * kit/hf/canvas.js: one big studio canvas with a camera (2026-10-20, films/chakra-redline v2). Built after the owner
 * called a slide-style edit "awesomely stupid" and after studying premium talking-head edits frame by frame:
 * Enrico Tartarotti (a white seamless studio, macro UI, a gradient highlighter, exploded 3D layers, a glowing beam
 * between two ideas), Ali Abdaal (a 3D tri-fold of panels with his live video in one, speaker cards with a glow,
 * stat cards), Ishan Sharma (giant condensed type behind the figure, the speaker shrinking into a card beside a
 * headline, one card branching into three), Think School (one diagram that builds on one canvas). Their common
 * thread is that nothing is a slide. Everything sits on one lit stage, and a camera moves between the parts:
 *
 *   const C = HF.canvas(K, ROOT, { w: 5760, h: 3240 });              // the world (px); the camera starts at its centre
 *   C.cam(t, { x, y, z }, { dur, ease })                              // glide / push / whip (motion blur by speed)
 *   const L = C.layer("mid")                                           // layers: bg 0.2, far 0.75, mid 1, near 1.2 parallax
 *   C.window(L, x, y, w, h, { img, url, ry, rx })                       a light browser window in 3D
 *   C.card(L, x, y, w, h, t, { html, ry, from })                        a 3D card that lands (z -420, rotateY) and drifts
 *   C.highlight(L, [x, y, w, h], t)                                     a gradient highlighter sweep (multiply)
 *   C.beam(L, [[x, y], ...], t, { dur })                                a glowing gradient line that draws
 *   C.big(L, "GRINDING DSA", x, y, t, { size })                         giant condensed caps (put on "far": behind him)
 *   C.speaker("cutout", [{ t, mode: "stage" | "card", x, y, s, w, h, at }], { plate: "room" })   his cut-out on the stage
 *                                                                       (a soft floor shadow), or his real room in a glowing card
 *                                                                       (a card shot's `at`: its own focus in source px, e.g. a
 *                                                                       screen recording's cam bubble or the post's video;
 *                                                                       `off`: the card hidden, and the next shot fades it in
 *                                                                       over its dur: a card that arrives with its footage)
 *   C.chart(L, x, y, w, h, { pts, keys: [{ t, u, dur }], land })        a line chart: gradient stroke, a glowing tip that
 *                                                                       draws in steps (u 0..1) and lands with a pop
 *   C.at("far", { x, y, z }, sx, sy)                                    a layer's px that sit at screen px (sx, sy) for a camera
 *   C.blocks(L, [[x, y, w, h, colour]], t)                              pastel blocks that pop in (decor, for depth on "far")
 *   C.dof(a, b, { fade: [t, dur] })                                     a macro lens: the frame's edges blurred, sharp centre
 *   C.adopt(st, "marker-highlight")                                     a catalog piece (film.py MOUNTS) rides the camera: it
 *                                                                       moves into st, a flat station (station with [x, y]),
 *                                                                       its box then in the station's px
 * Rules: one accent gradient (C.G) on a warm paper seamless (C.PAPER); entrances ease out (HF.E.in), moves on screen ease in-out (HF.E.move), exits ease
 * in; camera moves 0.5-1.2 s; a held frame keeps a slow push (never a still slide); sound on every move that carries
 * meaning (a whoosh under the camera, a pop when a card lands), all of it pure functions of time.
 */
(function (root) {
  const HF = root.HF;
  if (!HF || !HF.kit || !HF.keyed) throw new Error("kit/hf/canvas.js needs core.js first");
  const NS = "http://www.w3.org/2000/svg";
  const G = { a: "#6C5CE7", b: "#FF4D6D", c: "#FFB86B" };              // the one accent gradient (violet -> rose -> amber)
  const GRAD = `linear-gradient(90deg, ${G.a} 0%, ${G.b} 70%, ${G.c} 100%)`;
  // the studio: a warm paper seamless (a cool grey one read as a template; the critic, 2026-10-20), pastel blocks for depth
  const PAPER = { seamless: "radial-gradient(ellipse 70% 75% at 50% 40%, #FFFEFC 0%, #F6F3EE 45%, #E9E4DB 100%)", edge: "#EEEAE3",
    pastel: { lilac: "#E7E1FF", peach: "#FFE3D6", mint: "#D9F2E6", butter: "#FFF1C2", sky: "#DCEBFF" } };
  const CSS = `
    .cv-win { position: absolute; border-radius: 22px; background: #fff; overflow: hidden; transform-style: preserve-3d;
      box-shadow: 0 1px 0 rgba(255,255,255,.9) inset, 0 0 0 1px rgba(20,20,40,.08), 0 30px 80px rgba(30,30,60,.16), 0 8px 22px rgba(30,30,60,.08); }
    .cv-bar { position: absolute; left: 0; top: 0; right: 0; height: 54px; background: #F4F4F7; border-bottom: 1px solid #E7E7EC;
      display: flex; align-items: center; gap: 10px; padding: 0 22px; }
    .cv-bar i { width: 14px; height: 14px; border-radius: 50%; display: inline-block; }
    .cv-url { margin-left: 18px; flex: 1; height: 32px; border-radius: 9px; background: #fff; border: 1px solid #E5E5EA; font: 500 18px/30px "Atkinson", sans-serif;
      color: #6b6b75; padding: 0 14px; white-space: nowrap; overflow: hidden; }
    .cv-card { position: absolute; border-radius: 28px; background: rgba(255,255,255,.92); transform-style: preserve-3d;
      box-shadow: 0 0 0 1px rgba(20,20,40,.07), 0 30px 70px rgba(30,30,60,.14), 0 6px 18px rgba(30,30,60,.07); }
    .cv-big { position: absolute; font-family: "ArchivoCond", sans-serif; font-weight: 900; text-transform: uppercase; line-height: .86;
      letter-spacing: -0.01em; white-space: nowrap; color: #16161C; }
    .cv-t { font-family: "Schibsted", sans-serif; font-weight: 800; color: #16161C; letter-spacing: -0.02em; }
    .cv-s { font-family: "Atkinson", sans-serif; font-weight: 700; color: #4A4A55; }
    .cv-chip { position: absolute; display: inline-flex; align-items: center; gap: 12px; padding: 12px 20px; border-radius: 999px; background: #fff;
      box-shadow: 0 0 0 1px rgba(20,20,40,.08), 0 10px 30px rgba(30,30,60,.12); font: 700 32px/1 "Atkinson", sans-serif; color: #2a2a33; white-space: nowrap; }`;

  HF.canvas = function (K, ROOT, o = {}) {
    const tl = K.tl, Q = K.Q, el = K.el, WD = K.width, HT = K.height;
    const CW = o.w || WD * 3, CH = o.h || HT * 3;
    if (!document.getElementById("hf-canvas-css")) { const s = document.createElement("style"); s.id = "hf-canvas-css"; s.textContent = CSS; document.head.append(s); }
    if (o.look !== false) HF.look("canvas_studio", HF.lookOver(o.palette));    // the kit's components take the canvas's ink, type and accent
    ROOT.style.background = PAPER.edge;
    // ---------------------------------------------------------------- the studio: a white seamless, lit from the front
    const back = el(ROOT, `left:0;top:0;width:${WD}px;height:${HT}px;z-index:0;background:${PAPER.seamless}`);
    back.dataset.decor = "1";
    // the camera's view: every layer is inside, each with its own parallax (depth); the motion blur filter rides on it
    const svg = document.createElementNS(NS, "svg"); svg.setAttribute("width", 0); svg.setAttribute("height", 0); svg.style.position = "absolute";
    svg.innerHTML = `<defs><filter id="cv-mb" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur id="cv-mbg" stdDeviation="0 0"/></filter>
      <linearGradient id="cv-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${G.a}"/><stop offset=".7" stop-color="${G.b}"/><stop offset="1" stop-color="${G.c}"/></linearGradient></defs>`;
    ROOT.append(svg);
    const view = el(ROOT, `left:0;top:0;width:${WD}px;height:${HT}px;z-index:2;overflow:hidden`);
    const P = { bg: 0.2, far: 0.75, mid: 1, spk: 1, near: 1.2 };
    const Z = { bg: 1, far: 2, mid: 3, spk: 5, near: 6 };
    const layers = {};
    Object.keys(P).forEach((n) => { layers[n] = el(view, `left:0;top:0;width:${CW}px;height:${CH}px;transform-origin:0 0;z-index:${Z[n]};transform-style:preserve-3d;perspective:2200px`); });
    // ---------------------------------------------------------------- the camera
    const c0 = { x: o.x != null ? o.x : CW / 2, y: o.y != null ? o.y : CH / 2, z: o.z || 1 };
    const keys = [];
    let at = null;
    // a whip (0.7 s or less) lands on the nearest beat within 0.12 s when the page has a music map (D.music); x.beat = false
    // keeps t. Slower glides and pushes are left alone.
    const cam = (t, v, x = {}) => { const d0 = x.dur || 0.9; if (x.beat !== false && d0 <= 0.7) t = HF.music.snap(t + d0, { early: 0.12, late: 0.12 }) - d0;
      keys.push({ t: Q(t), dur: x.dur || 0.9, ease: x.ease || HF.E.move, v }); at = null;
      if (x.sfx !== false && (x.whoosh || (x.dur || 0.9) <= 0.7)) K.sfx(x.whoosh || "whoosh/whoosh__fast-transitions-swoosh__mixkit-3115", t + (x.dur || 0.9) * 0.45, x.db != null ? x.db : -20); };
    // slow pushes while a frame holds (added to z). Each one lets go during the next camera move after it, eased with
    // that move (kept for good, they added up: 1.22x by the end of v2, and cards fell off the frame's edges)
    const pushes = [];
    const state = (t) => { if (!at) { at = HF.keyed(keys, c0, { log: o.logZoom === false ? [] : ["z"] });   // zoom at an even pace
        for (const p of pushes) { const nx = keys.filter((k) => k.t >= p.b - 0.05).sort((x, y) => x.t - y.t)[0];
          p.rel = nx ? { t: nx.t, dur: nx.dur, e: typeof nx.ease === "function" ? nx.ease : gsap.parseEase(nx.ease) } : null; } }
      const s = at(t);
      for (const p of pushes) if (t > p.a) {
        const u = Math.min(1, (t - p.a) / (p.b - p.a));
        let k = p.dz * (0.5 - 0.5 * Math.cos(Math.PI * u));
        if (p.rel && t > p.rel.t) k *= 1 - p.rel.e(Math.min(1, (t - p.rel.t) / p.rel.dur));
        s.z += k;
      }
      return s; };
    const mbg = svg.querySelector("#cv-mbg");
    K.onFrame((t) => {
      const s = state(t), s2 = state(t + 1 / 30);
      Object.keys(P).forEach((n) => {
        const p = P[n], z = 1 + (s.z - 1) * p, cx = c0.x + (s.x - c0.x) * p, cy = c0.y + (s.y - c0.y) * p;
        layers[n].style.transform = `translate(${WD / 2}px,${HT / 2}px) scale(${z.toFixed(5)}) translate(${(-cx).toFixed(2)}px,${(-cy).toFixed(2)}px)`;
      });
      // motion blur from the camera's speed (screen px per frame), along the move; a zoom blurs a little both ways
      const vx = Math.abs(s2.x - s.x) * s.z, vy = Math.abs(s2.y - s.y) * s.z, vz = Math.abs(s2.z - s.z) * 900;
      const bx = Math.min(22, vx * 0.45 + vz * 0.3), by = Math.min(22, vy * 0.45 + vz * 0.3);
      if (bx + by > 0.6) { mbg.setAttribute("stdDeviation", `${bx.toFixed(2)} ${by.toFixed(2)}`); view.style.filter = "url(#cv-mb)"; }
      else view.style.filter = "none";
    });
    // a slow push while holding (never a still slide): dz over [a, b] on top of the keyed camera
    const hold = (a, b, dz = 0.04) => { pushes.push({ a, b: Math.max(a + 0.3, b), dz }); at = null; };

    // ---------------------------------------------------------------- pieces
    const show = (e, a, b) => K.show(e, a, b);
    const land3d = (e, t, x = {}) => {                                   // a 3D landing: from depth and a turn, settling
      const ry = x.ry || 0, rx = x.rx || 0;
      e.style.visibility = "hidden";
      tl.set(e, { visibility: "visible" }, Q(t));
      tl.fromTo(e, { opacity: 0, rotateY: ry + (x.fromRy != null ? x.fromRy : -32), rotateX: rx + (x.fromRx || 8), z: x.fromZ != null ? x.fromZ : -420, y: x.fromY || 40, filter: "blur(10px)" },
        { opacity: 1, rotateY: ry, rotateX: rx, z: 0, y: 0, filter: "blur(0px)", duration: x.dur || 0.9, ease: HF.E.in, immediateRender: false }, Q(t));
      if (x.drift !== false) tl.to(e, { rotateY: ry + (x.drift || 2.2), duration: x.hold || 6, ease: "sine.inOut", immediateRender: false }, Q(t + (x.dur || 0.9)));
      if (x.sfx !== false) K.sfx(x.sfx || "pop", t + 0.12, x.db != null ? x.db : -24);
    };
    const window3d = (L, x, y, w, h, wo = {}) => {
      const d = el(L, `left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform:rotateY(${wo.ry || 0}deg) rotateX(${wo.rx || 0}deg)`, "", "cv-win");
      const bar = el(d, "", `<i style="background:#FF5F57"></i><i style="background:#FEBC2E"></i><i style="background:#28C840"></i><div class="cv-url">${HF.esc(wo.url || "")}</div>`, "cv-bar");
      bar.dataset.decor = "1";
      const body = el(d, `left:0;top:54px;width:${w}px;height:${h - 54}px;overflow:hidden;background:#fff url(${wo.img}) ${wo.pos || "center top"}/${wo.fit || "cover"} no-repeat`);
      d.body = body;
      return d;
    };
    const card = (L, x, y, w, h, t, co = {}) => {
      const d = el(L, `left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform:rotateY(${co.ry || 0}deg) rotateX(${co.rx || 0}deg)`, co.html || "", "cv-card");
      if (t != null) land3d(d, t, co);
      return d;
    };
    // a highlighter sweep behind text (a box in the layer's px): the accent gradient, multiplied over the page
    const highlight = (L, b, t, x = {}) => {
      const d = el(L, `left:${b[0]}px;top:${b[1]}px;width:${b[2]}px;height:${b[3]}px;background:${GRAD};opacity:${x.op || 0.42};mix-blend-mode:multiply;border-radius:6px;transform-origin:0 50%`);
      d.dataset.decor = "1";
      tl.fromTo(d, { scaleX: 0 }, { scaleX: 1, duration: x.dur || 0.5, ease: HF.E.in, immediateRender: true }, Q(t));
      if (x.sfx !== false) K.sfx("ui/ui__select-click__mixkit-1109", t, -26);
      return d;
    };
    // a glowing beam through points: the gradient stroke draws on, a soft glow under it, a bright head while it moves
    let uid = 0;                                                         // svg ids: never a decimal time (an invalid selector)
    const beam = (L, pts, t, x = {}) => {
      const id = "b" + (++uid);
      const s = document.createElementNS(NS, "svg"); s.setAttribute("width", CW); s.setAttribute("height", CH); s.style.cssText = "position:absolute;left:0;top:0;overflow:visible;pointer-events:none";
      s.dataset.decor = "1";
      const A = pts[0], B = pts[pts.length - 1], kc = (B[0] - A[0]) * (x.curve === true ? 0.5 : x.curve || 0);
      const d = x.curve ? `M${A[0]} ${A[1]} C${A[0] + kc} ${A[1]} ${B[0] - kc} ${B[1]} ${B[0]} ${B[1]}` : "M" + pts.map((p) => p.join(" ")).join(" L");
      s.innerHTML = `<defs><linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="${pts[0][0]}" y1="0" x2="${pts[pts.length - 1][0]}" y2="0"><stop offset="0" stop-color="${G.a}"/><stop offset=".7" stop-color="${G.b}"/><stop offset="1" stop-color="${G.c}"/></linearGradient>
        <filter id="${id}f" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="${x.glow || 14}"/></filter></defs>
        <path d="${d}" fill="none" stroke="url(#${id}g)" stroke-width="${(x.w || 10) * 2.4}" stroke-linecap="round" stroke-linejoin="round" filter="url(#${id}f)" opacity=".55"/>
        <path d="${d}" fill="none" stroke="url(#${id}g)" stroke-width="${x.w || 10}" stroke-linecap="round" stroke-linejoin="round"/>
        ${x.dot ? `<circle r="${(x.w || 10) * 1.1}" fill="#fff" stroke="${G.b}" stroke-width="${(x.w || 10) * 0.55}" opacity="0"/>` : ""}`;
      L.append(s);
      const paths = [...s.querySelectorAll("path")], len = paths[1].getTotalLength(), dur = x.dur || 0.8;
      const ef = typeof (x.ease || HF.E.move) === "function" ? x.ease || HF.E.move : gsap.parseEase(x.ease);
      paths.forEach((p) => { p.style.strokeDasharray = `${len} ${len}`; p.style.strokeDashoffset = len; tl.to(p, { strokeDashoffset: 0, duration: dur, ease: ef, immediateRender: false }, Q(t)); });
      if (x.dot) {                                                       // a bright head that travels with the draw and stays as a node
        const dot = s.querySelector("circle");
        K.onFrame((tt) => { const u = Math.max(0, Math.min(1, (tt - t) / dur)), q = paths[1].getPointAtLength(len * ef(u));
          dot.setAttribute("cx", q.x.toFixed(1)); dot.setAttribute("cy", q.y.toFixed(1)); dot.setAttribute("opacity", tt >= t ? 1 : 0); });
      }
      if (x.sfx !== false) K.sfx(x.sfxName || "whoosh/whoosh__technology-transition-slide__mixkit-3120", t + (x.dur || 0.8) * 0.4, -22);
      return s;
    };
    const big = (L, text, x, y, t, bo = {}) => {
      const d = el(L, `left:${x}px;top:${y}px;font-size:${bo.size || 300}px;${bo.color ? "color:" + bo.color + ";" : ""}${bo.align === "center" ? "transform:translateX(-50%);" : ""}`, HF.esc(text), "cv-big");
      if (t != null) {
        d.style.visibility = "hidden"; tl.set(d, { visibility: "visible" }, Q(t));
        tl.fromTo(d, { opacity: 0, y: 60, scale: 1.06, filter: "blur(14px)" }, { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: bo.dur || 0.7, ease: HF.E.emph, immediateRender: false }, Q(t));
      }
      return d;
    };
    // ---------------------------------------------------------------- the speaker: on the stage, or in a glowing card
    // shots [{ t, mode, x, y, s, w, h, dur }]: "stage" = his cut-out stands at (x, y = his face) at scale s, on the
    // studio; "card" = the same live cut-out inside a rounded card (w x h, centred on x, y) with a soft gradient behind
    // him and a glow on the edge (Ali Abdaal's tri-fold / speaker card). Changes animate (0.7 s, ease-out expo) unless
    // { cut: true }. fo.at: his face in the take px; fo.src: the take's size. fo.plate: the id of a <video> of the whole
    // graded frame (kit/look/cutout.py --plate): the card shows his real room from it, always covering the card (a
    // cut-out on a gradient inside a card reads as a sticker, and a short frame left a strip under him; the critic)
    const speaker = (id, shots, fo = {}) => {
      const v = document.getElementById(id);
      if (!v) throw new Error("HF.canvas.speaker: no <video id=" + id + ">");
      const SRC = fo.src || [WD, HT], F = fo.at || [SRC[0] / 2, SRC[1] * 0.45];
      const pv = fo.plate ? document.getElementById(fo.plate) : null;
      if (fo.plate && !pv) throw new Error("HF.canvas.speaker: no <video id=" + fo.plate + ">");
      const box = el(ROOT, `left:0;top:0;width:10px;height:10px;z-index:4;overflow:hidden;transform-origin:0 0`);
      const bgc = el(box, `left:0;top:0;width:100%;height:100%;background:linear-gradient(160deg,#F3F0FF 0%,#FFF4F0 60%,#FFFFFF 100%);opacity:0`);
      bgc.dataset.decor = "1";
      if (pv) box.append(pv);
      box.append(v);
      [v, pv].forEach((x) => x && Object.assign(x.style, { position: "absolute", left: "0px", top: "0px", width: SRC[0] + "px", height: SRC[1] + "px", transformOrigin: "0 0" }));
      // fo.back: a pastel block offset behind his card ([dx, dy, colour]): colour and depth that belong to the card
      const bk = fo.back ? el(ROOT, `left:0;top:0;width:10px;height:10px;z-index:4;opacity:0;background:${PAPER.pastel[fo.back[2]] || fo.back[2]}`) : null;
      if (bk) { bk.dataset.decor = "1"; ROOT.insertBefore(bk, box); }
      const ring = el(ROOT, `left:0;top:0;width:10px;height:10px;z-index:4;pointer-events:none;border-radius:36px;opacity:0;box-shadow:0 0 0 2px rgba(255,255,255,.9), 0 0 0 4px rgba(108,92,231,.55), 0 0 42px 6px rgba(255,77,109,.28), 0 30px 70px rgba(30,30,60,.18)`);
      ring.dataset.decor = "1";
      const ss = shots.slice().sort((p, q) => p.t - q.t);
      const geo = (s) => {                                              // -> { bx, by, bw, bh, r, card, vs, vx, vy }
        if (s.mode === "card") {
          const bw = s.w || 520, bh = s.h || 620, bx = s.x - bw / 2, by = s.y - bh / 2;
          const vs = Math.max(s.s || Math.max(bw / (SRC[0] * 0.45), bh / (SRC[1] * 0.95)), bw / SRC[0], bh / SRC[1]);   // always covers
          const cl = (n, lo) => Math.min(0, Math.max(lo, n));
          const P = s.at || F;                                          // a shot's own focus (a cam bubble, a post's video)
          return { bx, by, bw, bh, r: s.r != null ? s.r : 36, card: 1, vs, vx: cl(bw / 2 - P[0] * vs, bw - SRC[0] * vs), vy: cl(bh * (s.fy || 0.42) - P[1] * vs, bh - SRC[1] * vs), op: s.off ? 0 : 1 };
        }
        const vs = s.s || 1;                                              // stage: the box is the whole frame
        return { bx: 0, by: 0, bw: WD, bh: HT, r: 0, card: 0, vs, vx: s.x - F[0] * vs, vy: (s.foot != null ? s.foot : HT) - SRC[1] * vs, op: s.off ? 0 : 1 };
      };
      const lerp = (a, b, u) => { const r = {}; for (const k in a) r[k] = a[k] + (b[k] - a[k]) * u; return r; };
      const now = (t) => {
        let k = 0; while (k + 1 < ss.length && ss[k + 1].t <= t + 1e-6) k++;
        const s = ss[k], g = geo(s);
        if (!k || s.cut) return g;
        const d = s.dur || 0.7, u = Math.min(1, Math.max(0, (t - s.t) / d)), ef = s.ease ? (typeof s.ease === "function" ? s.ease : gsap.parseEase(s.ease)) : HF.E.in;
        return u >= 1 ? g : lerp(geo(ss[k - 1]), g, ef(u));
      };
      K.onFrame((t) => {
        const g = now(t);
        Object.assign(box.style, { left: g.bx.toFixed(1) + "px", top: g.by.toFixed(1) + "px", width: g.bw.toFixed(1) + "px", height: g.bh.toFixed(1) + "px",
          borderRadius: g.r.toFixed(1) + "px", opacity: g.op.toFixed(3) });
        const m = `matrix(${g.vs.toFixed(5)},0,0,${g.vs.toFixed(5)},${g.vx.toFixed(2)},${g.vy.toFixed(2)})`;
        v.style.transform = m;
        // on the stage a soft shadow seats him on the seamless; in a card the room plate takes over
        v.style.filter = g.card < 0.99 ? `drop-shadow(0 ${(40 / g.vs).toFixed(1)}px ${(80 / g.vs).toFixed(1)}px rgba(30,30,60,${(0.18 * (1 - g.card)).toFixed(3)}))` : "none";
        if (pv) { pv.style.transform = m; pv.style.opacity = g.card.toFixed(3); v.style.opacity = (1 - g.card).toFixed(3); }
        else bgc.style.opacity = g.card.toFixed(3);
        if (bk) Object.assign(bk.style, { left: (g.bx + fo.back[0]).toFixed(1) + "px", top: (g.by + fo.back[1]).toFixed(1) + "px", width: g.bw.toFixed(1) + "px",
          height: g.bh.toFixed(1) + "px", borderRadius: g.r.toFixed(1) + "px", opacity: (g.card * g.op).toFixed(3) });
        Object.assign(ring.style, { left: g.bx.toFixed(1) + "px", top: g.by.toFixed(1) + "px", width: g.bw.toFixed(1) + "px", height: g.bh.toFixed(1) + "px",
          borderRadius: g.r.toFixed(1) + "px", opacity: (g.card * g.op).toFixed(3) });
      });
      ss.forEach((s, i) => { if (i && !s.cut && s.sfx !== false) K.sfx("whoosh/whoosh__air-woosh__mixkit-1489", s.t + 0.15, -24); });
      window.__faceRect = (t) => { const g = now(t); if (g.op < 0.5) return null; const cx = g.bx + g.vx + F[0] * g.vs, cy = g.by + g.vy + F[1] * g.vs, hw = (fo.head || 300) * g.vs / 2;
        return { left: Math.max(g.bx, cx - hw), right: Math.min(g.bx + g.bw, cx + hw), top: Math.max(g.by, cy - hw * 1.35), bottom: Math.min(g.by + g.bh, cy + hw * 1.15) }; };
      return { box, now };
    };
    // ---------------------------------------------------------------- a line chart: gradient stroke, area, glowing tip
    const chart = (L, x, y, w, h, co = {}) => {
      const pts = co.pts.map(([u, v]) => [x + u * w, y + (1 - v) * h]), a = "c" + (++uid);
      // the reveal: one draw (at, dur) or steps keys [{ t, u, dur, ease }] (u = how much of the width is drawn)
      const ks = co.keys || [{ t: co.at, u: 1, dur: co.dur || 2, ease: co.ease }];
      const prog = HF.keyed(ks.map((k) => ({ t: k.t, dur: k.dur || 1, ease: k.ease || HF.E.move, v: { u: k.u } })), { u: 0 });
      const at0 = ks[0].t, last = ks[ks.length - 1], done = last.t + (last.dur || 1), land = co.land, pop = gsap.parseEase("back.out(2)");
      const s = document.createElementNS(NS, "svg"); s.setAttribute("width", CW); s.setAttribute("height", CH); s.style.cssText = "position:absolute;left:0;top:0;overflow:visible";
      s.dataset.decor = "1";
      const d = "M" + pts.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join(" L");
      const area = d + ` L${(x + w).toFixed(1)} ${y + h} L${x} ${y + h} Z`;
      s.innerHTML = `<defs><linearGradient id="cg${a}" gradientUnits="userSpaceOnUse" x1="${x}" y1="0" x2="${x + w}" y2="0"><stop offset="0" stop-color="${G.a}"/><stop offset=".7" stop-color="${G.b}"/><stop offset="1" stop-color="${G.c}"/></linearGradient>
        <linearGradient id="ca${a}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${G.b}" stop-opacity=".22"/><stop offset="1" stop-color="${G.b}" stop-opacity="0"/></linearGradient>
        <clipPath id="cc${a}"><rect x="${x - 20}" y="${y - 40}" width="0" height="${h + 80}"/></clipPath>
        <filter id="cf${a}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter></defs>
        <g stroke="#D9D9E1" stroke-width="2">${[0.25, 0.5, 0.75].map((f) => `<line x1="${x}" x2="${x + w}" y1="${y + h * f}" y2="${y + h * f}" stroke-dasharray="6 10"/>`).join("")}</g>
        <line x1="${x}" x2="${x + w}" y1="${y + h}" y2="${y + h}" stroke="#16161C" stroke-width="3"/>
        <g clip-path="url(#cc${a})"><path d="${area}" fill="url(#ca${a})"/><path d="${d}" fill="none" stroke="url(#cg${a})" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" filter="url(#cf${a})" opacity=".45"/>
        <path d="${d}" fill="none" stroke="url(#cg${a})" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></g>
        <circle r="26" fill="${G.b}" opacity=".25" filter="url(#cf${a})"/><circle r="12" fill="none" stroke="${G.b}" stroke-width="4" opacity="0"/><circle r="12" fill="#fff" stroke="${G.b}" stroke-width="6"/>`;
      L.append(s);
      const rect = s.querySelector("clipPath rect"), [halo, ring, dot] = s.querySelectorAll("circle");
      const L2 = [0]; for (let i = 1; i < pts.length; i++) L2.push(L2[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      K.onFrame((t) => {
        const e = prog(t).u, xx = x - 20 + (w + 40) * e;
        rect.setAttribute("width", Math.max(0, xx - (x - 20)).toFixed(1));
        let px = pts[0][0], py = pts[0][1];
        for (let i = 1; i < pts.length; i++) { if (pts[i][0] >= xx) { const f = (xx - pts[i - 1][0]) / ((pts[i][0] - pts[i - 1][0]) || 1); px = xx; py = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * Math.max(0, Math.min(1, f)); break; } px = pts[i][0]; py = pts[i][1]; }
        const on = t >= at0 ? 1 : 0, pulse = t > done ? 1 + 0.12 * Math.sin((t - done) * 6) : 1;
        [halo, ring, dot].forEach((c) => { c.setAttribute("cx", Math.min(px, x + w).toFixed(1)); c.setAttribute("cy", py.toFixed(1)); });
        halo.setAttribute("opacity", on ? 0.3 : 0); dot.setAttribute("opacity", on);
        halo.setAttribute("r", (26 * pulse).toFixed(1));
        // the landing: the tip grows with an overshoot and a ring goes out once
        const lu = land != null ? (t - land) / 0.6 : -1;
        dot.setAttribute("r", (12 + (lu >= 0 ? 6 * pop(Math.min(1, lu / 0.75)) : 0)).toFixed(2));
        ring.setAttribute("opacity", lu >= 0 && lu <= 1 ? (0.8 * (1 - lu)).toFixed(3) : 0); ring.setAttribute("r", (14 + 50 * Math.max(0, Math.min(1, lu))).toFixed(1));
      });
      if (co.sfx !== false) K.sfx("riser/riser__short-space-stutter-intro-riser__mixkit-1144", co.sfxAt != null ? co.sfxAt : at0, -26);
      if (land != null && co.landSfx !== false) K.sfx(co.landSfx || "pop", land, -20, true);
      return s;
    };
    const chip = (L, x, y, html, t, x2 = {}) => { const d = el(L, `left:${x}px;top:${y}px`, html, "cv-chip"); if (t != null) land3d(d, t, Object.assign({ fromRy: 0, fromZ: -160, dur: 0.6, drift: false, db: -26 }, x2)); return d; };
    // a layer's own px that sit at screen px (sx, sy) when the camera is at v ({ x, y, z }): place things on far/near layers
    const onLayer = (n, v, sx, sy) => { const p = P[n], z = 1 + ((v.z || 1) - 1) * p, cx = c0.x + (v.x - c0.x) * p, cy = c0.y + (v.y - c0.y) * p;
      return [cx + (sx - WD / 2) / z, cy + (sy - HT / 2) / z]; };
    // pastel blocks (decor): [[x, y, w, h, colour]] that pop in one after another; on "far" they give the stage depth
    const blocks = (L, list, t, x = {}) => list.map(([bx, by, bw, bh, col], i) => {
      const d = el(L, `left:${bx}px;top:${by}px;width:${bw}px;height:${bh}px;border-radius:${x.r || 24}px;background:${PAPER.pastel[col] || col}`);
      d.dataset.decor = "1";
      if (t != null) { const ti = t + i * (x.stagger || 0.07); d.style.visibility = "hidden"; tl.set(d, { visibility: "visible" }, Q(ti));
        tl.fromTo(d, { scale: 0.55, opacity: 0 }, { scale: 1, opacity: 1, duration: x.dur || 0.4, ease: "back.out(1.6)", immediateRender: false }, Q(ti)); }
      return d;
    });
    // a macro lens over the view: the edges blurred, the centre sharp (a radial mask on a backdrop blur); fade: [t, dur]
    const dof = (a, b, x = {}) => {
      const m = `radial-gradient(ellipse ${x.rx || 44}% ${x.ry || 40}% at ${x.cx || 50}% ${x.cy || 46}%, transparent 40%, #000 100%)`;
      const d = el(ROOT, `left:0;top:0;width:${WD}px;height:${HT}px;z-index:3;pointer-events:none;backdrop-filter:blur(${x.blur || 7}px);-webkit-backdrop-filter:blur(${x.blur || 7}px);mask-image:${m};-webkit-mask-image:${m}`);
      d.dataset.decor = "1";
      K.show(d, a, b);
      if (x.fade) tl.to(d, { opacity: 0, duration: x.fade[1], ease: "power1.in", immediateRender: false }, Q(x.fade[0]));
      return d;
    };
    // a station: a group on a layer that exists only while the camera is near it (precheck reads only what can be on
    // screen, and the renderer skips the rest). Pass [a, b] with the camera's travel in and out included. With st (the
    // station's centre in the layer's px) it is one flat frame (WD x HT) there: children use screen px, and 3D turns
    // are seen from the frame's own centre only (with preserve-3d the layer's far-away perspective adds to it and
    // pushes cards off the frame's edge)
    const station = (a, b, n = "mid", st = null) => {
      const d = el(layers[n], st ? `left:${st[0] - WD / 2}px;top:${st[1] - HT / 2}px;width:${WD}px;height:${HT}px;perspective:${o.persp || 2000}px`
        : `left:0;top:0;width:${CW}px;height:${CH}px;transform-style:preserve-3d`);
      K.show(d, a, b); return d; };
    // a HyperFrames catalog piece (film.py MOUNTS, kit/hf/mounts.py) is written into the page over the camera, in screen
    // px; moved into a flat station it rides the camera's whips and pushes (tested 2026-10-20). Pieces by name (the first
    // mount of it), index (mount-<i>) or element
    const adopt = (parent, ...pieces) => pieces.map((p) => {
      const e = typeof p === "number" ? document.getElementById("mount-" + p)
        : typeof p === "string" ? document.querySelector(`.hf-mount[data-mount="${p}"]`) : p;
      if (!e) throw new Error(`C.adopt: no mount ${p} on this page (film.py MOUNTS)`);
      parent.append(e); return e; });
    // the kit's shared pieces on this stage (HF.parts, 2026-10-20): the UI cards (C.ui.pr, C.ui.checklist, ...) and evidence
    // (C.scoreboard, C.flow, C.focus) in the canvas look. Put them in a flat station (station(a, b, n, st)) so their page px
    // are screen px; C.parts.layer(a, b, station, { float: 0, push: 0 }) makes a layer C.focus can zoom. C.parts.FRONT (stamps,
    // pointers, lower thirds) sits over the camera, in screen px.
    const PT = HF.parts ? HF.parts(K, ROOT, { z: 7 }) : null;
    return { layers, layer: (n) => layers[n], station, adopt, at: onLayer, blocks, dof, cam, hold, state, window: window3d, card, land3d, highlight, beam, big, speaker, chart, chip,
      G, GRAD, PAPER, CW, CH, view, back,
      parts: PT, ui: PT ? PT.ui : {}, scoreboard: PT && PT.scoreboard, flow: PT && PT.flow, focus: PT && PT.focus };
  };
  HF.canvas.G = G;
})(typeof window !== "undefined" ? window : globalThis);
