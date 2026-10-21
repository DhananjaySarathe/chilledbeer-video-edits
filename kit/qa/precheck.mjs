// Pre-render layout check of a built HyperFrames page: catches in ~2 min what used to cost a 4K render to find.
//
//   node kit/qa/precheck.mjs <hf>/index.html [--fps=5] [--from=0] [--to=<s>] [--json=<out.json>] [--allow=12.0-14.5,...]
//                            [--holds-out=<holds.json>] [--min-text=<px>]
//
// Works on 16:9 (1920x1080) and 9:16 (1080x1920) pages: the frame size comes from the page's root.
// The page is stepped forward in time (like the renderer, never jumping back) at --fps and measured at every step:
//   offscreen   visible text outside the safe frame (24 px in from the sides, 20 px from top/bottom; chrome exempt) HIGH
//   small       text a phone can't read: rendered size under --min-text (32 px on 16:9, 36 px on 9:16) for >= 0.8 s.
//               Labels marked data-decor, .lbl kickers and window title bars are exempt. Zoom in (S.focus) or set it
//               bigger. Judged per card or line: half its letters under the floor = MEDIUM, half under 75 % of
//               it = HIGH (one small timestamp in a readable card is fine)                                      MEDIUM
//   under-box   text on a layer under the speaker box, covered by it (the box is opaque video)               MEDIUM
//   read        a block of 4+ words (not spoken type) that leaves before it can be read: on screen for less than
//               0.6 s + 0.24 s a word (about 250 words a minute)                                               MEDIUM
//   face        text over the speaker's face (the box's face zone: 42 % down the box, from window.__box.rect)  HIGH
//   overlap     two separate text blocks overlapping (one over the other)                                     MEDIUM
//   on-card     text over a card it is not part of (mark intended overlays with data-over, e.g. a stamp)      MEDIUM
//   blank       the box hidden and nothing on screen but the world for >= 0.6 s                               HIGH (>= 1 s) / MEDIUM
//   error       page errors while building or seeking                                                         HIGH
//   linger      a part placed straight on a full-frame layer (a strike, a stamp, a note, a toast) still up after 20 s:
//               it was never given an end (films/xchakra draft 2: two red strike lines for 4 minutes)            HIGH
//   mount       a HyperFrames catalog piece (film.py MOUNTS) this check could not fill, so its text went unchecked MEDIUM
// Catalog pieces are filled in here the way HyperFrames' compiler fills them, so every check above reads their text
// too; a piece counts as one block (like a card) and its findings start "catalog <piece>:".
// Ambition (2026-10-20, kit/refs/AUDIT_2026-10-20.md: films used ~4 of ~60 components). Printed for every page, gated
// (HIGH) unless --no-ambition:
//   layout      the speaker box in one layout for more than 35 % of the runtime (full, card left/right, corner, off)
//   variety     fewer distinct visual components in the film's script than the length needs (Reels 4, long-form 2 a
//               minute, 8-12), counted from kit/hf/registry.json (128); plan them first (kit/refs/SCENES.md)
//   still       the longest stretch with nothing new entering the frame (a block, a card, a line of type, a box move):
//               over 10 s on 16:9 / 5 s on 9:16 HIGH, over 6 s / 3 s MEDIUM (captions and single words don't count)
// Findings are merged into spans with a timecode and the text involved. Exit 3 when anything HIGH is found.
// --holds-out writes the reading holds for qa.py --holds: every stretch where readable text (4+ words, not spoken type,
// big enough) is on screen, with the time it needs, plus the holds the page declared (S.hold, layer({ read: true })).
// A still frame while the viewer reads is a hold, not a freeze; nothing should float just to pass the freeze check.
// It does not judge motion or sound: render a 1080p draft and run kit/qa/qa.py for those (frozen holds, flashes,
// dropouts), and for anything that only shows in the frame-by-frame renderer.
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=").slice(1).join("=") : d; };
const src = args.find((a) => !a.startsWith("--"));
if (!src) { console.error("usage: node kit/qa/precheck.mjs <index.html> [--fps=5] [--json=out.json]"); process.exit(2); }
const fps = +opt("fps", 5), from = +opt("from", 0), jsonOut = opt("json", null), holdsOut = opt("holds-out", null);
const allow = (opt("allow", "") || "").split(",").filter(Boolean).map((r) => r.split("-").map(Number));
const allowed = (t) => allow.some(([a, b]) => t >= a && t <= b);
const gateAmbition = !args.includes("--no-ambition");

const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true,
  args: ["--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
const errs = [];
page.on("pageerror", (e) => errs.push(String(e.message || e)));
await page.goto("file://" + path.resolve(src), { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__timelines && Object.keys(window.__timelines).length > 0, { timeout: 60000 });
// the frame: the root's own size (a 9:16 Reel is 1080x1920)
const [FW, FH] = await page.evaluate(() => { const r = document.getElementById("root") || document.body;
  return [+(r.dataset.width || r.offsetWidth || 1920), +(r.dataset.height || r.offsetHeight || 1080)]; });
if (FW !== 1920 || FH !== 1080) await page.setViewport({ width: FW, height: FH, deviceScaleFactor: 1 });
const minText = +opt("min-text", FH > FW ? 36 : 32);          // EDITING.md §11 (the 32 px floor from the first critic run)
const total = await page.evaluate(() => Object.values(window.__timelines)[0].duration());
const to = Math.min(total, +opt("to", total));

// HyperFrames catalog pieces (film.py MOUNTS, kit/hf/mounts.py) are sub-compositions HyperFrames fills when it compiles
// the page, so this load sees each mount empty and their text went unchecked. Fill them the way the compiler does
// (2026-10-20): the piece's markup inside its mount, its CSS's #root and its script's getElementById("root") pointed at
// that copy, its variables from the mount's data-variable-values, its timeline kept apart and seeked in its own time
// while the mount is on screen (window.__pcSeek, called by the probe). A piece that can't be filled is reported, not fatal.
const fillMounts = (pieces) => {
  window.__pcMounts = [];
  for (const p of pieces) {
    const host = document.getElementById(p.id), a = +host.dataset.start;
    const m = { name: host.dataset.mount, a, b: a + +host.dataset.duration, el: host, tl: null, err: p.err || null };
    window.__pcMounts.push(m);
    if (!p.html) continue;
    try {
      const doc = new DOMParser().parseFromString(p.html, "text/html"), tpl = doc.querySelector("template");
      const frag = tpl ? tpl.content : doc.body, rid = "pc-" + p.id, scoped = (css) => css.replace(/#root\b/g, "#" + rid);
      // a piece keeps its <style> and <script> inside its root or beside it in the template (agent-cursor,
      // cursor-text-select, cursor-zoom-follow): take them all, in order
      const code = [...frag.querySelectorAll("script")].map((s) => s.textContent);
      const piece = document.importNode(frag.querySelector("[data-composition-id]"), true);
      piece.id = rid;
      piece.querySelectorAll("script").forEach((s) => s.remove());
      piece.querySelectorAll("style").forEach((s) => { s.textContent = scoped(s.textContent); });
      [...frag.querySelectorAll("style")].filter((s) => !s.closest("[data-composition-id]"))
        .forEach((s) => { const c = document.createElement("style"); c.textContent = scoped(s.textContent); host.append(c); });
      host.append(piece);
      // and its rules under its mount, as HyperFrames' scopeCssToComposition does (hyperframes 0.8.181): every selector
      // becomes a descendant of the mount; a bare *, html, body and :root, @keyframes and @font-face stay global
      const scopeRules = (rules) => { for (const r of rules) {
        if (r instanceof CSSStyleRule) r.selectorText = r.selectorText.split(",").map((s) => s.trim())
          .map((s) => (s === "*" || /^(html|body|:root)$/i.test(s) ? s : `#${host.id} ${s}`)).join(", ");
        else if (r.cssRules && !(r instanceof CSSKeyframesRule)) scopeRules(r.cssRules);
      } };
      host.querySelectorAll("style").forEach((s) => s.sheet && scopeRules(s.sheet.cssRules));
      let vars = {};
      try { vars = JSON.parse(host.dataset.variableValues || "{}"); } catch (e) { vars = {}; }
      const bind = (t, k) => { const v = Reflect.get(t, k, t); return typeof v === "function" && !/^[A-Z]/.test(String(k)) ? v.bind(t) : v; };
      const doc2 = new Proxy(document, { get: (t, k) => {
        if (k === "getElementById") return (id) => (id === "root" ? piece : piece.querySelector("#" + CSS.escape(id)) || document.getElementById(id));
        if (k === "querySelector" || k === "querySelectorAll") return (sel) => document[k](scoped(String(sel)));
        if (k === "documentElement") return doc.documentElement;                // the piece's own <html>: its declared defaults
        return bind(t, k); } });
      const reg = new Proxy({}, { set: (o, k, tl) => { o[k] = tl; m.tl = tl; return true; } });   // the piece's own __timelines
      const win = new Proxy(window, {
        get: (t, k) => (k === "__hyperframes" ? { getVariables: () => vars } : k === "__hfVariables" ? vars : k === "__timelines" ? reg
          : k === "document" ? doc2 : bind(t, k)),
        set: (t, k, v) => (k === "__timelines" ? true : Reflect.set(t, k, v)) });
      for (const c of code) new Function("document", "window", "globalThis", c)(doc2, win, win);
    } catch (e) { m.err = String(e.message || e); }
  }
  window.__pcSeek = (t) => { for (const m of window.__pcMounts) {
    const on = t >= m.a - 1e-6 && t < m.b;
    m.el.style.visibility = on ? "" : "hidden";
    if (on && m.tl) m.tl.seek(Math.max(0, t - m.a), false);
  } };
};
const pieces = (await page.evaluate(() => [...document.querySelectorAll(".hf-mount[data-composition-src]")].map((m) => ({ id: m.id, src: m.dataset.compositionSrc }))))
  .map((m) => { try { return { ...m, html: fs.readFileSync(path.join(path.dirname(path.resolve(src)), m.src), "utf8") }; } catch (e) { return { ...m, html: null, err: e.message }; } });
let mountState = [];
if (pieces.length) {
  await page.evaluate(fillMounts, pieces);
  // some pieces build their timeline once the fonts are in (document.fonts.ready): give them a moment
  await page.waitForFunction(() => window.__pcMounts.every((m) => m.tl || m.err), { timeout: 15000 }).catch(() => {});
  mountState = await page.evaluate(() => window.__pcMounts.map((m) => ({ name: m.name, a: m.a, ok: !!m.tl, err: m.err })));
}

// one measurement at time t, inside the page
const probe = (t, FW, FH, minText) => {
  const tl = Object.values(window.__timelines)[0];
  tl.seek(t, false);
  if (window.__pcSeek) window.__pcSeek(t);                                        // the catalog pieces, in their own time
  const root = document.getElementById("root") || document.body;
  const layers = [...root.children];
  const zOf = (e) => { let p = e; while (p && p.parentElement !== root) p = p.parentElement; return p ? +(getComputedStyle(p).zIndex || 0) : 0; };
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
  const alpha = (e) => { let a = 1, p = e; while (p && p !== root) { a *= +getComputedStyle(p).opacity; p = p.parentElement; } return a; };
  const R = (r) => ({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
  const box4 = (l, t, r, b) => ({ left: l, top: t, right: r, bottom: b, width: Math.max(0, r - l), height: Math.max(0, b - t) });
  // what is left of a rect after every clipping ancestor below #root (overflow, clip-path inset): masks, wipes, cards
  const clipTo = (e, r) => {
    let x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom;
    for (let p = e.parentElement; p && p !== root; p = p.parentElement) {
      const cs = getComputedStyle(p), m = cs.clipPath.match(/^inset\(([^)]*)\)/);
      if (cs.overflow === "visible" && !m) continue;
      const b = p.getBoundingClientRect();
      let l = b.left, t = b.top, rr = b.right, bb = b.bottom;
      if (m) {
        const v = m[1].split(/\s+/).slice(0, 4).map((x) => x.trim());
        while (v.length < 4) v.push(v[v.length === 1 ? 0 : v.length - 2]);
        const px = (x, full) => (x.endsWith("%") ? (parseFloat(x) / 100) * full : parseFloat(x) || 0);
        t += px(v[0], b.height); rr -= px(v[1], b.width); bb -= px(v[2], b.height); l += px(v[3], b.width);
      }
      x0 = Math.max(x0, l); y0 = Math.max(y0, t); x1 = Math.min(x1, rr); y1 = Math.min(y1, bb);
      if (x1 <= x0 || y1 <= y0) return box4(0, 0, 0, 0);
    }
    return box4(x0, y0, x1, y1);
  };
  // the glyphs' own box (a label div can be far wider than its text)
  const glyphs = (e) => { let u = null;
    for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(n);
      const r = rg.getBoundingClientRect(); if (r.width && r.height) u = u ? box4(Math.min(u.left, r.left), Math.min(u.top, r.top), Math.max(u.right, r.right), Math.max(u.bottom, r.bottom)) : box4(r.left, r.top, r.right, r.bottom); }
    return u; };
  const chromeZ = Math.max(...layers.map((l) => +(getComputedStyle(l).zIndex || 0)));
  // text leaves: elements with their own text, visible, not in the chrome, not clipped away by a mask
  const texts = [];
  root.querySelectorAll("*").forEach((e) => {
    if (e.tagName === "SCRIPT" || e.tagName === "STYLE") return;
    const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(" ");
    if (!own) return;
    const z = zOf(e);
    if (z >= chromeZ || z <= 1) return;
    if (!shown(e) || alpha(e) < 0.3) return;                                      // fading ghosts below 30 % don't read
    const er = e.getBoundingClientRect();
    if (er.width < 1 || er.height < 1) return;                                    // not rendered (an SVG group set to display:none)
    const g = glyphs(e);
    if (!g || g.width < 2 || g.height < 2) return;
    const r = clipTo(e, g);                                                       // masks, wipes and cards clip it
    if (r.width < 4 || r.height < 4) return;
    // a catalog piece is one unit, like a card: judged by most of its text, never overlapping itself, named in findings
    const mnt = e.closest(".hf-mount");
    const block = mnt || e.closest(".sv,.card,.chip,.pill,[data-over],[data-block]") || e.parentElement;   // data-block: one text unit (a stamped headline)
    const card = e.closest(".card,.chip");
    // the size it is drawn at: font size times every scale above it (an entrance, a push, a focus zoom)
    const sc = e.offsetWidth > 0 ? er.width / e.offsetWidth : 1;
    const px = parseFloat(getComputedStyle(e).fontSize) * sc;
    const spoken = !!(e.closest("[data-w]") || e.querySelector("[data-w]"));
    const decor = !!e.closest("[data-decor],.lbl,.tbar,.mono");
    texts.push({ kc: e.dataset ? e.dataset.kc : undefined, e, text: own.slice(0, 40), pre: mnt ? `catalog ${mnt.dataset.mount}: ` : "", r, block, card,
      over: !!e.closest("[data-over]"), px, spoken, decor, letter: !!mnt && own.length === 1 });
  });
  const out = [];
  // per block (a card, a chip, a type line): its words, the smallest size it is drawn at, spoken or not, and how much of
  // its text is under the phone floor (a card is judged by most of its text, not by one small timestamp)
  const blocks = new Map();
  for (const t1 of texts) {
    const b = t1.block;
    if (!b.__pcid) b.__pcid = (window.__pcn = (window.__pcn || 0) + 1);
    // a catalog piece is labelled by its text in reading order (its leaves split a line around the marked word)
    const k = b.__pcid, cur = blocks.get(k) || { id: k, words: 0, px: 1e9, spoken: false, decor: true, n: 0, lo: 0, vlo: 0, rect: t1.r,
      text: t1.pre ? (t1.pre + b.innerText.replace(/\s+/g, " ").trim()).slice(0, 72) : "", pre: t1.pre };
    // a kinetic char split (kit/hf/kinetic.js marks each letter data-kc), or a piece's letter spans: one word per word
    cur.words += (t1.kc != null && t1.kc !== "0") || t1.letter ? 0 : t1.text.split(/\s+/).filter(Boolean).length; cur.px = Math.min(cur.px, t1.px);
    cur.spoken = cur.spoken || t1.spoken; cur.decor = cur.decor && t1.decor;
    if (!t1.pre && cur.text.length < 48) cur.text = (cur.text + " " + t1.text).trim().slice(0, 48);
    if (!t1.decor && !t1.spoken) { const n = t1.text.replace(/[^\p{L}\p{N}]/gu, "").length; cur.n += n; if (t1.px < minText) cur.lo += n; if (t1.px < 0.75 * minText) cur.vlo += n; }
    blocks.set(k, cur);
  }
  for (const b of blocks.values()) {
    if (b.n < 3 || b.lo < 0.5 * b.n) continue;
    out.push({ kind: "small", sev: b.vlo >= 0.5 * b.n ? "HIGH" : "MEDIUM", px: Math.round(b.px), text: b.text, key: b.pre || undefined, rect: R(b.rect) });
  }
  out.push({ kind: "_blocks", list: [...blocks.values()].filter((b) => !b.decor) });
  for (const t1 of texts) {
    const r = t1.r;
    if (t1.decor) continue;                                                       // texture may bleed off the frame
    if (r.left < 24 || r.right > FW - 24 || r.top < 20 || r.bottom > FH - 20) {
      const line = t1.pre + (t1.block.textContent || t1.text).replace(/\s+/g, " ").trim().slice(0, 48);
      if (!out.some((f) => f.kind === "offscreen" && f.text === line)) out.push({ kind: "offscreen", sev: "HIGH", text: line, key: t1.pre || undefined, rect: R(r) });
    }
  }
  // the face zone of the speaker box (HF.box: cover crop, face at 42 % of the box height)
  const bx = window.__box && window.__box.rect ? window.__box.rect(t) : null;
  let face = null;
  if (typeof window.__faceRect === "function") face = window.__faceRect(t);   // the page knows the real face (night_reel.js)
  else if (bx && bx.op > 0.5 && bx.w > 120) {
    const fw = Math.min(bx.w, bx.h) * 0.34, fh = bx.h * 0.4;
    face = { left: bx.cx - fw / 2, right: bx.cx + fw / 2, top: bx.cy - bx.h / 2 + bx.h * 0.42 - fh / 2, bottom: bx.cy - bx.h / 2 + bx.h * 0.42 + fh / 2 };
  }
  // text on an opaque full-frame card (a chapter or title card, [data-cover]) is above the box: the face is not visible
  const opaqueBg = (x) => { const c = getComputedStyle(x); const m = c.backgroundColor.match(/rgba?\(([^)]+)\)/);
    const a = m ? (m[1].split(",")[3] != null ? +m[1].split(",")[3] : 1) : 0; return a > 0.9 || (c.backgroundImage !== "none" && !c.backgroundImage.includes("gradient(")); };
  const onCover = (e) => {
    if (e.closest("[data-cover]")) return true;
    for (let p = e.parentElement; p && p !== root; p = p.parentElement) {
      const r = p.getBoundingClientRect();
      if (r.width < 0.9 * FW || r.height < 0.9 * FH) continue;
      if (opaqueBg(p)) return true;
      for (const c of p.children) { const rr = c.getBoundingClientRect(); if (rr.width >= 0.9 * FW && rr.height >= 0.9 * FH && opaqueBg(c) && shown(c) && !c.contains(e)) return true; }
    }
    return false;
  };
  if (face) {
    for (const t1 of texts) {
      if (onCover(t1.e)) continue;
      const r = t1.r, ix = Math.max(0, Math.min(r.right, face.right) - Math.max(r.left, face.left)), iy = Math.max(0, Math.min(r.bottom, face.bottom) - Math.max(r.top, face.top));
      if (ix * iy > 0.25 * r.width * r.height && !t1.over) out.push({ kind: "face", sev: "HIGH", text: t1.pre + t1.text, key: t1.pre || undefined, rect: R(r) });
    }
  }
  // text the speaker box covers: it is on a layer under the box and the box sits on it (the box is opaque video)
  if (bx && bx.op > 0.5 && bx.w > 120) {
    const v = document.getElementById("aroll") || root.querySelector("video");
    const boxZ = v ? zOf(v) : 0;
    const br = { left: bx.cx - bx.w / 2, right: bx.cx + bx.w / 2, top: bx.cy - bx.h / 2, bottom: bx.cy + bx.h / 2 };
    for (const t1 of texts) {
      if (zOf(t1.e) >= boxZ || t1.decor) continue;
      const r = t1.r, ix = Math.max(0, Math.min(r.right, br.right) - Math.max(r.left, br.left)), iy = Math.max(0, Math.min(r.bottom, br.bottom) - Math.max(r.top, br.top));
      if (ix * iy > 0.5 * r.width * r.height) out.push({ kind: "under-box", sev: "MEDIUM", text: t1.pre + (t1.block.textContent || t1.text).replace(/\s+/g, " ").trim().slice(0, 44), key: t1.pre || undefined, rect: R(r) });
    }
  }
  // overlaps between separate blocks, and text over a card it isn't part of
  const inter = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j];
    if (a.block === b.block || a.block.contains(b.block) || b.block.contains(a.block) || a.over || b.over || a.decor || b.decor) continue;   // texture (data-decor) may sit under anything
    const k = inter(a.r, b.r), small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
    if (k > 0.2 * small) out.push({ kind: "overlap", sev: "MEDIUM", text: `${a.pre}${a.text} / ${b.pre}${b.text}`,
      key: a.pre || b.pre ? `${a.pre || a.text} / ${b.pre || b.text}` : undefined, rect: R(a.r) });
  }
  const cards = [...root.querySelectorAll(".card")].filter((c) => zOf(c) < chromeZ && shown(c) && alpha(c) > 0.5);
  for (const t1 of texts) {
    if (t1.over) continue;
    for (const c of cards) {
      if (c.contains(t1.e) || (t1.card && (t1.card.contains(c) || c.contains(t1.card)))) continue;
      const cr = clipTo(c, c.getBoundingClientRect());
      if (inter(t1.r, cr) > 0.3 * t1.r.width * t1.r.height && zOf(t1.e) >= zOf(c)) { out.push({ kind: "on-card", sev: "MEDIUM", text: t1.pre + t1.text, key: t1.pre || undefined, rect: R(t1.r) }); break; }
    }
  }
  // blank: no big visible thing besides the world, the grain and the chrome
  let content = 0;
  if (bx && bx.op > 0.3 && bx.w * bx.h > 60000) content++;
  else for (const L of layers) {
    const z = +(getComputedStyle(L).zIndex || 0);
    if (z <= 1 || z >= chromeZ || L.tagName === "VIDEO") continue;
    for (const e of L.querySelectorAll("*")) {
      const r0 = e.getBoundingClientRect();
      if (r0.width * r0.height < 20000) continue;
      const r = clipTo(e, r0);
      if (r.width * r.height < 20000 || r.right < 0 || r.left > FW || r.bottom < 0 || r.top > FH) continue;
      const cs = getComputedStyle(e);
      const painted = cs.backgroundColor !== "rgba(0, 0, 0, 0)" || cs.backgroundImage !== "none" || e.tagName === "svg" || e.tagName === "CANVAS" || e.tagName === "IMG" || (e.textContent || "").trim();
      if (painted && shown(e) && alpha(e) > 0.3) { content++; break; }
    }
    if (content) break;
  }
  if (!content) out.push({ kind: "blank", sev: "MEDIUM", text: "", rect: null });
  // ---- ambition: the box's layout, a signature of what is on screen, and the parts placed straight on a full-frame layer
  const amb = { kind: "_amb", slot: null, sig: [], persist: [] };
  // inked: something of it can be seen. A part with text needs a visible run of text (a say() line whose words are all
  // still hidden is not on screen); a graphic goes by its own visibility.
  const hasText = (x) => [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const inked = (e) => {
    const txt = [...e.querySelectorAll("*")].filter(hasText);
    if (hasText(e)) txt.push(e);
    return txt.length ? txt.some((x) => shown(x) && alpha(x) >= 0.3) : true;
  };
  if (bx && window.__box) {
    if (bx.op < 0.5) amb.slot = "off (graphic)";
    else if (bx.w >= 0.9 * FW && bx.h >= 0.9 * FH) amb.slot = "full";
    else {
      const a = (bx.w * bx.h) / (FW * FH), size = a >= 0.28 ? "card" : a >= 0.1 ? "small card" : "corner";
      const pos = FW > FH ? (bx.cx < 0.42 * FW ? "left" : bx.cx > 0.58 * FW ? "right" : "centre") : (bx.cy < 0.42 * FH ? "top" : bx.cy > 0.58 * FH ? "bottom" : "centre");
      amb.slot = `${size} ${pos}`;
    }
    amb.sig.push(`box:${amb.slot}:${Math.round(bx.cx / 40)},${Math.round(bx.cy / 40)},${Math.round(bx.w / 40)}`);
  }
  for (const L of layers) {
    const z = +(getComputedStyle(L).zIndex || 0);
    if (z <= 1 || z >= chromeZ || L.tagName === "VIDEO" || L.closest("[data-decor]") || L.querySelector("#aroll")) continue;
    for (const c of L.children) {                                                  // placed straight on the layer
      if (c.tagName === "VIDEO" || c.dataset.decor || !shown(c) || alpha(c) < 0.3 || !inked(c)) continue;
      const r = clipTo(c, c.getBoundingClientRect());
      if (r.width * r.height < 4) continue;
      if (!c.__lid) c.__lid = (window.__lidn = (window.__lidn || 0) + 1);
      amb.persist.push({ id: c.__lid, frac: +((r.width * r.height) / (FW * FH)).toFixed(4), label: `${String(c.className || c.tagName).slice(0, 18)} ${(c.textContent || "").replace(/\s+/g, " ").trim().slice(0, 28)}`.trim() });
    }
    for (const e of L.querySelectorAll("div,svg,img,video,canvas")) {              // something new: blocks, graphics, media, type
      if (e.closest(".cap,[data-decor]") || !shown(e) || alpha(e) < 0.3) continue;
      const big = ["card", "chip", "cv-card", "cv-chip", "strike"].some((k) => e.classList.contains(k)) || e.tagName !== "DIV";   // cv-: the canvas's own
      if (!big && !e.classList.contains("sv")) { const r = e.getBoundingClientRect(); if (r.width * r.height < 40000) continue; }
      if (!inked(e)) continue;
      const r = clipTo(e, e.getBoundingClientRect());
      if (r.width < 8 || r.height < 4) continue;
      if (!e.__sid) e.__sid = (window.__sidn = (window.__sidn || 0) + 1);
      amb.sig.push(e.__sid);
    }
  }
  out.push(amb);
  return out;
};

const raw = [], seen = [], ambS = [];   // seen: per sample, the readable blocks on screen (reading time + holds); ambS: ambition samples

const step = 1 / fps;
const t0 = Date.now();
for (let t = from; t <= to + 1e-6; t += step) {
  const tt = Math.round(t * 1000) / 1000;
  if (allowed(tt)) continue;
  let res;
  try { res = await page.evaluate(probe, tt, FW, FH, minText); } catch (e) { errs.push(`probe at ${tt}: ${e.message}`); continue; }
  for (const f of res) { if (f.kind === "_blocks") seen.push({ t: tt, list: f.list }); else if (f.kind === "_amb") ambS.push({ t: tt, ...f }); else raw.push({ t: tt, ...f }); }
}
const declared = await page.evaluate(() => window.__holds || []);
const pace = await page.evaluate(() => window.__pace || null);
await browser.close();

// reading time: a block of 4+ words (not spoken type) must stay long enough to read
const need = (w) => Math.min(8, 0.6 + 0.24 * w);
const vis = new Map();                  // block id -> [{a, b, words, text, px}]
for (const smp of seen) for (const b of smp.list) {
  if (b.spoken || b.words < 4) continue;
  const runs = vis.get(b.id) || [];
  const last = runs[runs.length - 1];
  if (last && smp.t - last.b <= step * 1.5 + 1e-6) { last.b = smp.t; last.words = Math.max(last.words, b.words); }
  else runs.push({ a: smp.t, b: smp.t, words: b.words, text: b.text, px: b.px });
  vis.set(b.id, runs);
}
for (const runs of vis.values()) for (const r of runs) {
  const dur = r.b - r.a + step;
  if (r.b + step >= to - 1e-6) continue;                                       // still up at the end of the range
  if (dur < 0.8 * need(r.words)) raw.push({ t: r.a, kind: "read", sev: "MEDIUM", text: `${r.words} words up ${dur.toFixed(1)} s (needs ~${need(r.words).toFixed(1)} s): ${r.text}`, rect: null, _a: r.a, _b: r.b });
}
// HyperFrames catalog mounts (kit/hf/mounts.py) are sub-compositions HyperFrames fills at render time, so this page load
// sees them empty: read them from the HTML. Each counts as something new entering the frame (the still check), and one
// whose variables carry text is a reading hold for qa.py (the viewer reads the quote, the notes, the chat).
const MOUNTS = [...fs.readFileSync(src, "utf8").matchAll(/<div id="mount-\d+"[^>]*>/g)].map((m) => {
  const at = (k) => { const r = m[0].match(new RegExp(`${k}="([^"]*)"`)); return r ? r[1] : null; };
  let vars = {};
  try { vars = JSON.parse((at("data-variable-values") || "{}").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#x27;/g, "'")); } catch (e) { vars = {}; }
  const a = +at("data-start"), b = a + +at("data-duration");
  const words = ["text", "title", "lines", "messages", "label", "phrase", "detail_text", "headline"]
    .map((k) => String(vars[k] || "")).join(" ").split(/[\s|:]+/).filter((w) => w.length > 1).length;
  return { name: at("data-mount"), a, b, words };
});
// reading holds for qa.py: stretches with readable text on screen, the time they need, plus the declared holds
if (holdsOut) {
  const H = [];
  for (const smp of seen) {
    const rd = smp.list.filter((b) => !b.spoken && b.words >= 4 && b.px >= minText);
    if (!rd.length) continue;
    const last = H[H.length - 1];
    if (last && smp.t - last.b <= step * 1.5 + 1e-6) { last.b = smp.t; rd.forEach((b) => (last._ids[b.id] = b.words)); }
    else { const o = { a: smp.t, b: smp.t, _ids: {}, why: "reading: " + rd[0].text }; rd.forEach((b) => (o._ids[b.id] = b.words)); H.push(o); }
  }
  const hs = H.map((h) => ({ a: +h.a.toFixed(2), b: +(h.b + step).toFixed(2), need: +Math.min(12, 0.6 + 0.24 * Object.values(h._ids).reduce((x, y) => x + y, 0)).toFixed(1), why: h.why }))
    .concat(declared.map((d) => ({ ...d, declared: true })))
    .concat(MOUNTS.filter((m) => m.words >= 4).map((m) => ({ a: +m.a.toFixed(2), b: +m.b.toFixed(2), need: +Math.min(12, 0.6 + 0.24 * m.words).toFixed(1), why: `reading: catalog ${m.name}` })));
  fs.writeFileSync(holdsOut, JSON.stringify(hs.sort((x, y) => x.a - y.a), null, 0));
  console.log(`holds: ${hs.length} (${declared.length} declared) -> ${holdsOut}`);
}

// merge consecutive samples of the same finding into spans
const spans = [];
for (const f of raw) {
  const key = `${f.kind}|${f.key || f.text}`;                                  // a catalog piece: by the piece
  const last = spans.findLast((s) => s.key === key && f.t - s.b <= step * 1.5 + 1e-6);
  if (f.kind === "read") { spans.push({ key, kind: f.kind, sev: f.sev, text: f.text, rect: null, a: f._a, b: f._b, fixed: true }); continue; }
  if (last) { last.b = f.t; last.text = f.text; if (f.px) last.px = Math.min(last.px, f.px); if (f.sev === "HIGH") last.sev = "HIGH"; }
  else spans.push({ key, kind: f.kind, sev: f.sev, text: f.text, rect: f.rect, a: f.t, b: f.t, px: f.px });
}
for (const s of spans) {
  s.dur = +(s.b - s.a + step).toFixed(2);
  if (s.kind === "blank") s.sev = s.dur >= 1.0 ? "HIGH" : s.dur >= 0.6 ? "MEDIUM" : "NIT";
  if (s.kind === "overlap" || s.kind === "on-card" || s.kind === "offscreen" || s.kind === "face" || s.kind === "under-box") s.sev = s.dur >= 0.4 ? s.sev : "NIT";
  if (s.kind === "small") s.sev = s.dur >= 0.8 ? s.sev : "NIT";
}
const kept = spans.filter((s) => s.sev !== "NIT");
// ---------------------------------------------------------------- ambition (2026-10-20, kit/refs/AUDIT_2026-10-20.md)
const portrait = FH > FW, runtime = Math.max(step, to - from);
const AMB = [];
// linger: a part placed straight on a full-frame layer that stays up (no end): small parts over 20 s
{
  const runs = new Map();
  for (const smp of ambS) for (const p of smp.persist) {
    const r = runs.get(p.id);
    if (r && smp.t - r.b <= step * 1.5 + 1e-6) { r.b = smp.t; r.frac = Math.max(r.frac, p.frac); }
    else if (!r || smp.t - r.b > step * 1.5 + 1e-6) runs.set(p.id, { a: smp.t, b: smp.t, frac: p.frac, label: p.label });
  }
  for (const r of runs.values()) if (r.b - r.a + step >= 20 && r.frac < 0.2 && !(r.b + step >= to - 1e-6 && r.a > to - Math.min(30, 0.2 * runtime)))   // a sign-off up to the end is fine
    kept.push({ kind: "linger", sev: "HIGH", text: `up ${(r.b - r.a + step).toFixed(0)} s with no end (give it an end or put it in a layer): ${r.label}`, a: r.a, b: r.b, dur: +(r.b - r.a + step).toFixed(2) });
}
// layout share
const share = {};
for (const smp of ambS) if (smp.slot) share[smp.slot] = (share[smp.slot] || 0) + step;
const shareList = Object.entries(share).sort((x, y) => y[1] - x[1]);
if (shareList.length) {
  const [top, secs] = shareList[0];
  if (secs / runtime > 0.35) AMB.push({ kind: "layout", sev: "HIGH", text: `the speaker box is "${top}" for ${Math.round((100 * secs) / runtime)} % of the runtime (max 35 %): vary it (beside, corner, hero, a takeover, a punch)`, a: from, b: to, dur: secs });
}
// still: the longest stretch with nothing new entering the frame
let lastEvent = from, longest = 0, la = from, prev = new Set();
for (const smp of ambS) {
  const cur = new Set(smp.sig);
  const fresh = [...cur].some((x) => !prev.has(x)) || MOUNTS.some((m) => m.a > smp.t - step - 1e-6 && m.a <= smp.t + 1e-6);
  if (fresh) { if (smp.t - lastEvent > longest) { longest = smp.t - lastEvent; la = lastEvent; } lastEvent = smp.t; }
  prev = cur;
}
if (to - lastEvent > longest) { longest = to - lastEvent; la = lastEvent; }
const [stillHigh, stillMed] = portrait ? [5, 3] : [10, 6];
if (longest > stillMed) AMB.push({ kind: "still", sev: longest > stillHigh ? "HIGH" : "MEDIUM", text: `${longest.toFixed(1)} s with nothing new entering the frame (max ${stillMed}-${stillHigh} s): land a card, a line, a move`, a: la, b: la + longest, dur: +longest.toFixed(2) });
// variety: the distinct visual components the film's own script calls (not the inlined kit)
const html = fs.readFileSync(src, "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((x) => x.includes("__timelines[") && /const D = /.test(x));
const film = scripts.length ? scripts[scripts.length - 1] : "";
// the components are kit/hf/registry.json's (kit/hf/tools/registry.py): each entry's `match` (and the factory it `needs`)
// found in the film's script; words-only ids (say, line, kinetic...) and the speaker camera/box and quiet don't count
const REG = JSON.parse(fs.readFileSync(new URL("../hf/registry.json", import.meta.url), "utf8")).components || {};
const NOT_VISUAL = new Set(["box", "camera", "quiet"]);
const comps = new Set();
for (const [id, c] of Object.entries(REG)) {
  if (c.words_only || NOT_VISUAL.has(id) || !c.match) continue;
  const where = c.scope === "html" ? html : film;                     // catalog mounts sit in the page's HTML (kit/hf/mounts.py)
  if (new RegExp(c.match).test(where) && (!c.needs || new RegExp(c.needs).test(where))) comps.add(id);
}
const minutes = runtime / 60, compNeed = runtime < 120 ? 4 : Math.min(12, Math.max(8, Math.round(2 * minutes)));
if (film && comps.size < compNeed) AMB.push({ kind: "variety", sev: "HIGH", text: `${comps.size} distinct visual components in the script (needs ${compNeed} for ${minutes.toFixed(1)} min): pick by what each passage does (kit/refs/SCENES.md; python3 kit/hf/tools/registry.py --unused)`, a: from, b: to, dur: 0 });
for (const f of AMB) { if (!gateAmbition && f.sev === "HIGH") f.sev = "MEDIUM"; kept.push(f); }
if (errs.length) kept.unshift({ kind: "error", sev: "HIGH", text: [...new Set(errs)].slice(0, 5).join(" | "), a: 0, b: 0, dur: 0 });
// a catalog piece this check could not fill: its text went unchecked (look at its frames), the render may still be fine
for (const m of mountState) if (!m.ok) kept.push({ kind: "mount", sev: "MEDIUM", text: `catalog ${m.name}: not checked (${m.err || "it never registered a timeline"})`, a: m.a, b: m.a, dur: 0 });
const order = { HIGH: 0, MEDIUM: 1 };
kept.sort((x, y) => order[x.sev] - order[y.sev] || x.a - y.a);
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const high = kept.filter((s) => s.sev === "HIGH").length;
console.log(`${high ? "FAIL" : kept.length ? "WARN" : "PASS"}: ${path.basename(path.dirname(path.resolve(src)))}  ${Math.round(to - from)} s at ${fps} fps in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${high} HIGH, ${kept.length - high} MEDIUM`);
for (const s of kept) console.log(`  ${s.sev.padEnd(6)} ${s.kind.padEnd(9)} ${mmss(s.a)}-${mmss(s.b)} (${s.a.toFixed(2)}-${s.b.toFixed(2)} s)  ${s.px ? s.px + " px: " : ""}${s.text}${s.rect ? `  @${s.rect.x},${s.rect.y} ${s.rect.w}x${s.rect.h}` : ""}`);
if (mountState.length) console.log(`  catalog pieces: ${mountState.filter((m) => m.ok).length}/${mountState.length} filled and checked [${mountState.map((m) => m.name).join(", ")}]`);
console.log(`  ambition: components ${comps.size}/${compNeed} [${[...comps].sort().join(", ")}]`);
if (shareList.length) console.log(`  ambition: layouts ${shareList.map(([k, v]) => `${k} ${Math.round((100 * v) / runtime)}%`).join(", ")}`);
console.log(`  ambition: longest stretch with nothing new ${longest.toFixed(1)} s at ${mmss(la)}` + (pace ? `; box: face ${Math.round(100 * pace.faceShare)}%, full ${Math.round(100 * pace.fullShare)}%, ${pace.perMin} moves/min, longest away ${pace.maxAway} s` : ""));
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ total, fps, findings: kept, catalog: mountState, ambition: { components: [...comps], need: compNeed, layouts: Object.fromEntries(shareList), longestStill: longest, pace } }, null, 1));
process.exit(high ? 3 : 0);
