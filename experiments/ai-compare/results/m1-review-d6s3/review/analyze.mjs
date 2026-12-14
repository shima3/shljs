// node analyze.mjs: for each review of names.tsv, from appNN.transcript.jsonl (the reviewer's
// transcript, copied by extract.mjs): the tokens of rule 4 (each assistant message once by its
// message id; output, input, cache creation and cache read of its usage), the tool calls (not
// counting the hand-back), what was read of REFERENCE.md (with the lines of section 3: 49-141 of
// the REFERENCE.md of A and C; B has no section 3), the Bash commands, and the time from the first
// to the last entry of the transcript. Writes analysis.tsv and prints it.
import { readFileSync, writeFileSync } from "node:fs";
const names = readFileSync("names.tsv", "utf8").trim().split("\n").map((l) => l.split("\t"));
const S3 = [49, 141]; // "## 3. Command functions" to the line before "## 4. Data streams"
const rows = [["app", "name", "version", "out", "in", "cc", "cr", "sum", "calls", "reference", "section3", "seconds", "bash"]];
for (const [app, name] of names) {
  const lines = readFileSync(`${app}.transcript.jsonl`, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const seen = new Set(); const u = { out: 0, in: 0, cc: 0, cr: 0 }; const calls = []; const ts = [];
  for (const e of lines) {
    if (e.timestamp) ts.push(Date.parse(e.timestamp));
    const m = e.message; if (e.type !== "assistant" || !m) continue;
    if (m.usage && !seen.has(m.id)) { seen.add(m.id); u.out += m.usage.output_tokens ?? 0; u.in += m.usage.input_tokens ?? 0; u.cc += m.usage.cache_creation_input_tokens ?? 0; u.cr += m.usage.cache_read_input_tokens ?? 0; }
    for (const c of m.content ?? []) if (c.type === "tool_use" && c.name !== "SubagentHandback") calls.push(c);
  }
  const ref = []; let s3 = "-"; const bash = [];
  for (const c of calls) {
    if (c.name === "Read" && /REFERENCE\.md$/.test(c.input.file_path)) {
      const from = c.input.offset ?? 1, to = c.input.limit ? from + c.input.limit - 1 : Infinity;
      ref.push(c.input.offset || c.input.limit ? `Read ${from}-${to}` : "Read whole");
      if (name[0] !== "B") s3 = to >= S3[1] && from <= S3[0] ? "all" : (to < S3[0] || from > S3[1] ? s3 : "part");
    }
    if (c.name === "Bash") {
      bash.push(c.input.command);
      if (/REFERENCE\.md/.test(c.input.command)) {
        const whole = /\bcat\b[^|;&]*REFERENCE\.md/.test(c.input.command);
        ref.push(whole ? "cat whole" : "Bash: " + c.input.command.slice(0, 60));
        if (name[0] !== "B" && whole) s3 = "all";
      }
    }
    if (c.name === "Grep" && /REFERENCE/.test(JSON.stringify(c.input))) ref.push("Grep");
  }
  if (name[0] === "B") s3 = "(none given)";
  const v = name[0] === "A" ? "A (D6f, s3)" : name[0] === "B" ? "B (D6, no s3)" : "C (D6, s3)";
  rows.push([app, name, v, u.out, u.in, u.cc, u.cr, u.out + u.in + u.cc + u.cr, calls.length, ref.join(", ") || "not read", s3,
    Math.round((Math.max(...ts) - Math.min(...ts)) / 1000), bash.join(" ;; ").replace(/\s+/g, " ")]);
}
const out = rows.map((r) => r.join("\t")).join("\n") + "\n";
writeFileSync("analysis.tsv", out); process.stdout.write(out);
