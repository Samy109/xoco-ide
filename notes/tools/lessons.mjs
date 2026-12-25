// Tries every lesson and every explained mistake with a real compiler:
//   node notes/tools/lessons.mjs path/to/xoco
import { execFile } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const xoco = process.argv[2] || "xoco", here = new URL("../../web/js/", import.meta.url);
const { lessons } = await import(new URL("lessons.js", here)), { quiz } = await import(new URL("quiz.js", here)), { why } = await import(new URL("why.js", here));
const dir = mkdtempSync(join(tmpdir(), "xoco-lessons-"));
const run = (cmd, name, code, input = "") => new Promise(done => {
  const file = join(dir, name + ".xoco"); writeFileSync(file, code);
  const p = execFile(xoco, [cmd, file], { timeout: 60000, env: { ...process.env, XOCO_WINDOW: "off" } }, (e, out, err) => done({ ok: !e, out: out.replace(/\r/g, ""), err }));
  p.stdin.on("error", () => {}); p.stdin.end(input);
});
const jobs = [], bad = [], tell = (what, r) => bad.push(`${what}\n${(r.out + r.err).slice(0, 700)}`);
const right = async (l, code, name) => {
  for (const [re, say] of l.must || []) if (!re.test(code.replace(/\/\/.*$/gm, ""))) return { ok: false, out: "", err: say };
  const r = await run(l.tests ? "test" : "run", name, l.tests ? code + "\n" + l.tests : code, l.input);
  return { ...r, ok: r.ok && (l.out === undefined || r.out.trimEnd() === l.out.trimEnd()) && (l.has === undefined || r.out.includes(l.has)) };
};
for (const l of lessons) {
  jobs.push(async () => { const r = await right(l, l.answer, l.id + "_answer"); if (!r.ok) tell(`${l.id}: the answer is not right`, r); });
  jobs.push(async () => { const r = await right(l, l.code, l.id + "_start"); if (r.ok) tell(`${l.id}: it is solved from the start`, r); });
  [...l.text.matchAll(/```xoco\n([\s\S]*?)```/g)].forEach((m, i) => jobs.push(async () => { const r = await run("check", `${l.id}_${i}`, m[1]); if (/^error/m.test(r.err + r.out) && !/there is no `main`|starts with/.test(r.err)) tell(`${l.id}: example ${i + 1} has a mistake`, r); }));
}
for (const l of lessons) {
  const q = quiz[l.id] || []; if (q.length < 2) bad.push(`${l.id}: it needs at least two questions`);
  q.forEach(([ask, all, reason, code], i) => {
    if (!ask || !reason || all.length < 3 || new Set(all).size !== all.length) bad.push(`${l.id}: question ${i + 1} is not complete`);
    if (code) jobs.push(async () => { const no = code[0] === "!", r = await run(no ? "check" : "run", `${l.id.replace(/\W/g, "_")}_quiz${i}`, no ? code.slice(1) : code); if (no ? r.ok : !r.ok || r.out.trim() !== all[0]) tell(`${l.id}: question ${i + 1} is not right`, r); });
  });
}
for (const id of Object.keys(quiz)) if (!lessons.some(l => l.id === id)) bad.push(`quiz: there is no lesson ${id}`);
for (const [code, [, , wrong, good]] of Object.entries(why)) {
  const n = code.replace(/\W/g, "_");
  if (wrong) jobs.push(async () => { const r = await run("check", n + "_wrong", wrong); if (!(r.out + r.err).includes(`[${code}]`)) tell(`why ${code}: the wrong program is not wrong that way`, r); });
  if (good && !/^import /m.test(good)) jobs.push(async () => { const r = await run("check", n + "_good", good); if (/^(error|warning)/m.test(r.out + r.err)) tell(`why ${code}: the good program has a mistake`, r); });
}
const all = jobs.length;
await Promise.all(Array.from({ length: 6 }, async () => { while (jobs.length) await jobs.shift()(); }));
rmSync(dir, { recursive: true, force: true });
console.log(bad.join("\n\n") + `\n${lessons.length} lessons, ${all} checks, ${bad.length} wrong`);
process.exit(bad.length ? 1 : 0);
