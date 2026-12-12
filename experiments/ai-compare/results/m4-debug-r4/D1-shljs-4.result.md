# D1-shljs-4: result of the Agent tool

- total_tokens: 55526 (subagent_tokens of the task notification; the Agent tool returned at once and the subagent ran in the background, as in #141)
- tool_uses: 5 (the task notification; the transcript has one more tool call, the SubagentHandback that delivered the report)
- duration_ms: 39312
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D1-shljs-4.transcript.jsonl (agent a2902e513d8eb7b45)

## Final report (as the subagent gave it)

I found the cause and fixed it in /Users/shima/ai-compare-runs/m4-debug-r4/D1-shljs-4/server.shljs. The 14 tests in tests/shown pass, and I checked the fix against a running copy of the app.

**Cause:** `grep -e PATTERN` reads a line break inside the pattern as a separator between patterns. So a search for `alpha\nbeta` matched every line that had `alpha` or `beta`. A search for just a line break became two empty patterns, and an empty pattern matches every line. This happened in `/search` (both `q` and `re`) and in `/log?q=`, where the `grep -F -e ${q}` after `tail` split the text the same way. No line of a file can contain a line break, so the right result for such a search is nothing.

**Change (all in ShlJS, still running grep with `$` command lines):**
- **`/search`:** if `q` or `re` contains `\n`, the app now replies 200 with an empty body and does not run grep. The 400 checks for no, empty or both parameters happen first, as before.
- **`/log?q=`:** if `q` contains `\n`, the grep after `tail` gets `-v -e ''`, which picks no line. Otherwise it gets `-F -e ${q}` as before. The log is still followed with `tail -f` until the client goes away, so nothing is sent but the reply stays open and the processes stop on disconnect as before.

**Checked by running it:**
- `q=alpha%0Abeta` and `q=%0A` now return an empty body. Before, they returned the lines with either word, and every line.
- `re` with a line break returns an empty body.
- A normal `q=alpha` still returns its lines.
- `/log` with a line break in `q` sends nothing while it stays open. `/log?q=a.txt` still streams the matching line.
- No `tail` process was left after the client went away.

One case I left alone: a NUL character in `q` cannot be passed to grep as an argument, so it still gives an error reply. That is outside this report.
