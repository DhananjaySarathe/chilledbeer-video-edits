// Repro checks for the kit bugs in kit/refs/AUDIT_2026-10-20.md §3 (all hit on films/xchakra, 2026-10-20). Each line
// prints ok or FAIL with what was measured; exit 1 if any bug is back.
//
//   node kit/hf/demos/audit/check.mjs            # builds the fixture pages (build.py) first; ~20 s
import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));          // (a URL's pathname keeps "%20" for the space in the repo path)
const ROOT = path.resolve(HERE, "../../../..");
const OUT = path.join(ROOT, "output/temp/demos/audit");
const sh = (cmd, args, o = {}) => execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...o });
sh("python3", [path.join(HERE, "build.py")]);

let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"}  ${name}${got != null ? `  (${got})` : ""}`); };

const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true,
  args: ["--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required"] });
async function open(name) {
  const page = await browser.newPage(), errs = [];
  page.on("pageerror", (e) => errs.push(String(e.message || e)));
  await page.goto("file://" + path.join(OUT, name, "index.html"), { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__timelines && Object.keys(window.__timelines).length > 0, { timeout: 60000 });
  return { page, errs };
}
// in the page: seek, then measure
const at = (page, t, fn) => page.evaluate((t, src) => { Object.values(window.__timelines)[0].seek(t, false); return (0, eval)(src)(window.__audit); }, t, `(${fn})`);
const accents = (A) => [A.acc1, A.acc2].map((b) => ({ text: b.textContent.replace(/\s+/g, " ").trim(),
  it: [...b.querySelectorAll("span > span")].filter((s) => s.style.fontStyle === "italic").map((s) => s.textContent) }));
const accOk = (r) => !r.some((x) => x.text.includes("*")) && r[0].it.join(" ") === "HackerRank?" && r[1].it.join(" ") === "several words";

// ---------------------------------------------------------------- 16:9 (HF.studio)
{
  const { page, errs } = await open("studio");
  const r = await at(page, 2, accents);
  check("studio line(): *word* and *several words* accents, no literal *", accOk(r), r.map((x) => `"${x.text}" [${x.it.join(", ")}]`).join(" / "));
  const z = await at(page, 0, () => [3.8, 4.25].map((t) => { const s = HF.box.at(window.__box.plan, t); return { w: Math.round(s.w * 1920), zoom: +s.zoom.toFixed(3) }; }));
  check("studio box: a jump cut inside a card reframes (footage zoom changes, still a card)", z[0].w < 1700 && z[1].w < 1700 && Math.abs(z[1].zoom - z[0].zoom) > 0.05,
    `3.8 s: w ${z[0].w} zoom ${z[0].zoom}; 4.25 s: w ${z[1].w} zoom ${z[1].zoom}`);
  const st = await at(page, 0, (A) => [3, 5.6].map((t) => { Object.values(window.__timelines)[0].seek(t, false); return +getComputedStyle(A.strikeEnd).opacity; }));
  check("studio strike(..., until): up while drawn, gone after its end", st[0] > 0.9 && st[1] < 0.05, `opacity at 3 s ${st[0]}, at 5.6 s ${st[1]}`);
  const t0 = await at(page, 0, (A) => A.say.t0);
  check("studio say() returns t0 (the first word's time)", t0 === 0.5, t0);
  // precheck on the page: the chapter card over the face is not "text over the face"; HF.code's title bar is window chrome;
  // the strike with no end is a linger; the ambition section prints
  const pc = (() => { try { return sh("node", ["kit/qa/precheck.mjs", path.join(OUT, "studio/index.html"), "--no-ambition"]); } catch (e) { return e.stdout || ""; } })();
  const faceInChapter = pc.split("\n").filter((l) => /\bface\b/.test(l) && /00:(09|10|11)\./.test(l));
  check("precheck: text on an opaque chapter card over the face is not a face finding", !faceInChapter.length, faceInChapter[0] || "none");
  const smallTitle = pc.split("\n").filter((l) => /small/.test(l) && /solution\.py/.test(l));
  check("precheck: HF.code's title bar (window chrome) is not 'small'", !smallTitle.length, smallTitle[0] || "none");
  const lingers = pc.split("\n").filter((l) => /linger/.test(l));
  check("precheck: a strike on FRONT with no end is a 'linger'; the one with an end is not", lingers.length === 1 && /00:01\.[0-4]/.test(lingers[0]), lingers.map((l) => l.trim().slice(0, 70)).join(" | ") || "none");
  check("precheck: prints the ambition section", /ambition: components/.test(pc) && /ambition: layouts/.test(pc) && /ambition: longest stretch/.test(pc) && /moves\/min/.test(pc),
    (pc.match(/ambition: layouts[^\n]*/) || ["missing"])[0]);
  check("studio page: no page errors", !errs.length, errs[0]);
  await page.close();
}
// ---------------------------------------------------------------- 9:16 (HF.reel, a 16:9 camera)
{
  const { page, errs } = await open("reel");
  const v = await at(page, 1, () => { const v = document.getElementById("aroll"); return [v.offsetWidth, v.offsetHeight]; });
  check("reel src: [1920, 1080] keeps a 16:9 camera 16:9 (not forced portrait)", v[0] === 1920 && v[1] === 1080, v.join("x"));
  const w = await at(page, 1, (A) => ({ a: A.say.items.map((s) => s._a), ids: A.say.items.map((s) => s.dataset.w), t0: A.say.t0 }));
  check("reel say(): words record their times (_a), ids (data-w) and t0", w.a.every((x) => typeof x === "number") && w.ids.join() === "0,1,2" && w.t0 === 0.5,
    `_a ${w.a.join(", ")}; ids ${w.ids.join(",")}; t0 ${w.t0}`);
  const r = await at(page, 2, accents);
  check("reel line(): *word* and *several words* accents, no literal *", accOk(r), r.map((x) => `"${x.text}" [${x.it.join(", ")}]`).join(" / "));
  const st = await at(page, 0, (A) => [2.5, 4.0].map((t) => { Object.values(window.__timelines)[0].seek(t, false); return +getComputedStyle(A.strikeEnd).opacity; }));
  check("reel strike(..., until): gone after its end", st[0] > 0.9 && st[1] < 0.05, `opacity at 2.5 s ${st[0]}, at 4 s ${st[1]}`);
  const z = await at(page, 0, () => [3.8, 4.25].map((t) => { const s = HF.box.at(window.__box.plan, t); return { h: Math.round(s.h * 1920), zoom: +s.zoom.toFixed(3) }; }));
  check("reel box: a jump cut inside a card reframes", z[0].h < 1700 && Math.abs(z[1].zoom - z[0].zoom) > 0.05, `3.8 s: zoom ${z[0].zoom}; 4.25 s: zoom ${z[1].zoom}`);
  check("reel page: no page errors", !errs.length, errs[0]);
  await page.close();
}
await browser.close();

// ---------------------------------------------------------------- the pipeline pieces
const mods = sh("python3", ["-c", "import sys; sys.path.insert(0, 'kit/hf'); import vendor; print(' '.join(dict.fromkeys(vendor.MODULES)))"]).trim().split(" ");
check("vendor.MODULES has the Reel kit (reel.js, footage.js, agent.js, night_reel.js)", ["reel.js", "footage.js", "agent.js", "night_reel.js"].every((m) => mods.includes(m)));
const run = (cmd, args) => { try { return { ok: true, out: sh(cmd, args) }; } catch (e) { return { ok: false, out: String(e.stdout || "") + String(e.stderr || e) }; } };
{ const r = run("uv", ["run", "python", "-m", "kit.cut.relisten", "--help"]);
  check("kit.cut.relisten: a film's own joins re-listened from its edl.json (no take analysis)", r.ok && /usage: .*EDL\.json MEDIA/.test(r.out), r.out.trim().split("\n").pop().slice(0, 90)); }
{ const r = run("python3", ["kit/hf/render4k.py", "output/temp/demos/audit/studio", "--plan"]);
  check("kit/hf/render4k.py: the chunked 4K renderer is a kit tool (any project, --plan)", r.ok && /1 chunks, 780 frames/.test(r.out), r.out.trim().split("\n").pop()); }
{ const r = run("python3", ["kit/hf/tools/registry.py", "--check"]);
  check("registry.json lists every component the kit defines, each with looks", r.ok && /^ok/.test(r.out.trim()), r.out.trim().split("\n")[0]); }
{ const r = run("python3", ["kit/hf/plan_check.py", "kit/hf/demos/audit/visual_plan.json"]);
  check("plan_check.py accepts the new registry ids (a plan using them)", r.ok, r.out.trim().split("\n").pop()); }
console.log(bad ? `\n${bad} FAIL` : "\nall ok");
process.exit(bad ? 1 : 0);
