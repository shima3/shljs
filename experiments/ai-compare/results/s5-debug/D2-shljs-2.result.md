# D2-shljs-2: result of the Agent tool

- total_tokens: 49306
- tool_uses: 11 (the task notification; the transcript has 12 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 97289
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D2-shljs-2.transcript.jsonl (agent a5d0605875d0e9ed2)
- The Agent tool returned at once (background); the numbers are from its task notification.

## Final report (as the subagent gave it)

**The cause:** the new server has no `grep`. `start-like-new-server.sh` starts the app with `missing="grep"`, so `grep` is not on its PATH (`egrep` and `fgrep` call `grep`, so they fail too). The search handler had two faults that hid this:
1. It sent the 200 headers before it ran `grep`.
2. It caught every `ShellError` from `grep` and ended the reply normally.

So "grep: command not found" (status 127) looked the same as "nothing found" (status 1): 200 with an empty body, and no error anywhere. On the old server `grep` was installed, so search worked.

**What I changed** (only `/home/shima/ai-compare-runs/s5-debug/D2-shljs-2/server.shljs`, still running `grep` with ShlJS command lines):
- **`GET /search`:** the 200 status and headers are now set but not sent ahead of time. They go out with grep's first output line, or at the end when nothing is found. Only grep status 1 now counts as "nothing found" (200, empty body). Any other failure is written to the server's stderr, and:
  - If nothing has been sent yet: `grep` missing (127) gives 500 "search failed: grep is not installed"; a bad `re` pattern (status 2) gives 400 "bad pattern"; anything else gives 500.
  - If some lines were already sent, the reply is cut (`res.destroy()`) instead of looking complete.
- **At startup:** the app runs `$ grep --version > /dev/null 2> /dev/null`. If that fails, it prints a warning that `/search` and `/log?q` will fail.

**Checks:**
- `node --test tests/shown/*.test.js`: 14/14 pass.
- Run normally, search for a word in the file gives `a.txt:1:hello world` (200). No match gives 200 with an empty body, and `re=\(` gives 400.
- Run with `./start-like-new-server.sh`, search now returns 500 "search failed: grep is not installed" and the server logs the cause.

**What you still need to do:** this change makes the failure visible but cannot make search work on the new server. TASKS.md requires the `grep` command, so `grep` has to be installed on the new server (or put on the app's PATH). Once it is, search works with no further code change. `GET /log?q=...` also pipes through `grep` and fails the same way there; that reply is cut and the error is logged.

While testing I ran a `sed -i` on `start-like-new-server.sh` that replaced a line with itself, so its contents are unchanged.
