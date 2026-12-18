# D2-bashroom-4: result of the Agent tool

- total_tokens: 57739
- tool_uses: 13 (the task notification; the transcript has one more tool call, the SubagentHandback that delivered the report)
- duration_ms: 133172
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D2-bashroom-4.transcript.jsonl (agent ab0578a27b834e8f7)
- The Agent tool returned at once (background); the numbers are from its task notification.

## Final report (as the subagent gave it)

## Cause
`start-like-new-server.sh` (the "new server") starts the app with a PATH that has no `grep` (`missing="grep"`). `/search` runs `grep` in a `$ ... bashroom` line, so bash fails with "command not found" (status 127). The `catch` around that line dropped every `ShellError`. It was only meant to drop grep's status 1 ("nothing found"), but it also turned the 127 into "200, empty body". That is why the user saw search find nothing and saw no error. `/log?q=` uses `grep` too, so it would also fail on that server.

## What I changed
All changes are in `/home/shima/ai-compare-runs/s5-debug-bashroom/D2-bashroom-4/server.shljs`. Commands still run only through `$ ... bashroom` lines.

1. **`/search` handles errors properly.** Only status 1 counts as "nothing found". Any other failure writes `search: ...` to stderr and gives a 500, or cuts the reply if lines were already sent. To make the 500 possible, the headers are now set with `setHeader` instead of `writeHead`, so they go out with the first line or at the end.
2. **`/search` falls back to sed when grep is missing.** The bash line runs `if command -v grep > /dev/null; then grep -H -n $H -e "$W" -- ...; else eval "$P"; fi`. `P` holds the new constant `searchWithoutGrep`: a bash loop that runs `sed -n` on each file and prints `NAME:N:LINE`, with grep's statuses (0 found, 1 none, 2 error).
   - New helper `bre()`: escapes `q` into a BRE that matches just that text.
   - New helper `sedScript()`: builds `\cPATTERNc{=;p}` with a delimiter that does not occur in the pattern, or gives 400 if every candidate does.
   - When grep is installed it is still what runs, as TASKS.md asks.
3. **`/log?q=` falls back too.** Without grep, a bash `while read` loop with `[[ $l == *"$Q"* ]]` picks the lines. It prints each line at once, like `--line-buffered`, and still runs under `pipefail` after `tail -f`.

## Checks
- `node --test tests/shown/*.test.js`: 14/14 pass. They also pass with a PATH that has no grep, built the same way as `start-like-new-server.sh`.
- I ran 12 `q=`/`re=` searches against two servers, one started normally (grep) and one with `./start-like-new-server.sh` (sed fallback); the cases are listed below. The outputs were identical. Cases:
  - `q` with `. / [ ] $ \`
  - `re` with `^ $ . / \(\)`
  - a last line with no trailing newline
  - nothing found
  - an invalid BRE `a\{`
- One behaviour changed: an invalid `re` used to give an empty 200. It now gives 500 with a stderr line, with or without grep.
- On the new-server setup I also checked:
  - a file name starting with `-` is found;
  - `/log?q=-x` streams the matching lines;
  - after the client disconnects, no `tail` process or child of the app is left.
