// Makes add/js (for apps without TypeScript) from add/ts. Run after changing add/ts: node build-add.mjs [--check]
import fs from "node:fs"; import path from "node:path"; import ts from "typescript";
const H = path.dirname(new URL(import.meta.url).pathname), from = path.join(H, "add/ts"), to = path.join(H, "add/js"), check = process.argv.includes("--check");
const want = new Map();
const go = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name), rel = path.relative(from, p); if (e.isDirectory()) { go(p); continue; } const s = fs.readFileSync(p, "utf8");
  // Blank lines are marked first, because TypeScript drops them.
  if (/\.tsx?$/.test(rel)) { const r = ts.transpileModule(s.replace(/^$/gm, "/*~*/"), { fileName: rel, compilerOptions: { target: "ESNext", module: "ESNext", jsx: "preserve", verbatimModuleSyntax: false } }).outputText.replace(/^[ \t]*\/\*~\*\/$/gm, "").replace(/\/\*~\*\//g, "").replace(/\n{3,}/g, "\n\n").trimStart().trimEnd() + "\n"; want.set(rel.replace(/\.ts(x?)$/, ".js$1"), r); } else want.set(rel, s); } };
go(from); let bad = 0;
for (const [rel, s] of want) { const f = path.join(to, rel); if (check) { if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== s) { console.log("out of date:", rel); bad = 1; } } else { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); } }
process.exitCode = bad;
