# D1-shljs-1: result of the Agent tool

- total_tokens: 67240
- tool_uses: 5 (the Agent result; the transcript has 6 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 45729
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort); ShlJS 0.3.0 from npm, REFERENCE.md sections 1 2 4 5 6 7 8 10 11
- transcript: D1-shljs-1.transcript.jsonl (agent aa235e693b60bf195)

## Final report (as the subagent gave it)

**Cause.** Search and log filtering pass the user's text to `grep` as one `-e` argument. In `-e` (and in `-F`), grep treats a line break as a separator between patterns. So the text "first line\nsecond line" became two patterns, and every line that had either one matched. An empty line ("\n") became an empty pattern, and an empty pattern matches every line. `GET /search?q=`, `GET /search?re=` and `GET /log?q=` all had this problem.

**Fix (server.shljs only, still using `$` command lines).** grep works line by line, so a matched line can never contain a line break. Text or a pattern containing `\n` can therefore never match anything.
- `/search`: if `q` or `re` contains `\n`, the reply is 200 with an empty body ("nothing found") and grep is not run. The existing check `if (names.length === 0) return res.end();` became `if (names.length === 0 || word.includes("\n")) return res.end();`.
- `/log`: if `q` contains `\n`, the server still follows the log with `tail` piped to grep, but grep is given a filter that picks no line:
  `$ tail -n +1 -f ${log} | grep --line-buffered -v -e '' > ${res}`
  The reply stays open with nothing sent, as with any `q` that matches nothing. Both processes stop when the client goes away, through `> ${res}`. All other cases are unchanged.

**Checked.**
- `node --test tests/shown/*.test.js`: 14 of 14 pass.
- Ran the server against a scratch data folder:
  - `q=one%0Atwo`, `q=%0A` and `re=one%0Atwo` now return an empty body. Before the fix they returned every line with either part, or every line.
  - `q=one` still returns the correct lines.
  - `/log?q=%0A` sends nothing; `/log?q=upload` sends the upload line.
  - No `tail` process was left after the clients disconnected.

File: /Users/shima/ai-compare-runs/m4-debug/D1-shljs-1/server.shljs
