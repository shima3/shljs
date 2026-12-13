// node extract.mjs TRANSCRIPT.jsonl OUT_PREFIX (the transcript of the subagent,
// in the subagents folder of the runner's session): writes OUT_PREFIX.review.md
// (the last assistant text) and prints responses, tool calls, and every
// call that is not a plain read.
import { readFileSync, writeFileSync, copyFileSync } from "node:fs";
const [file, out] = process.argv.slice(2);
const lines = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const ids = new Set(); let last = ""; const calls = []; const usage = { out: 0, in: 0, cc: 0, cr: 0 };
const seen = new Set();
for (const e of lines) {
  const m = e.message; if (e.type !== "assistant" || !m) continue;
  ids.add(m.id);
  if (m.usage && !seen.has(m.id)) { seen.add(m.id); usage.out += m.usage.output_tokens ?? 0; usage.in += m.usage.input_tokens ?? 0; usage.cc += m.usage.cache_creation_input_tokens ?? 0; usage.cr += m.usage.cache_read_input_tokens ?? 0; }
  for (const c of m.content ?? []) {
    if (c.type === "text" && c.text.trim()) last = c.text;
    if (c.type === "tool_use") calls.push(c);
    if (c.type === "tool_use" && c.name === "SubagentHandback") last = c.input.message;
  }
}
writeFileSync(out + ".review.md", last.trim() + "\n");
copyFileSync(file, out + ".transcript.jsonl");
const odd = calls.filter((c) => !["Read", "Glob", "Grep", "SubagentHandback"].includes(c.name));
console.log(JSON.stringify({ responses: ids.size, calls: calls.length, byName: calls.reduce((a, c) => (a[c.name] = (a[c.name] ?? 0) + 1, a), {}), usage,
  other: odd.map((c) => c.name + ": " + JSON.stringify(c.input).slice(0, 160)), reads: calls.filter((c) => c.name === "Read").map((c) => c.input.file_path) }));
