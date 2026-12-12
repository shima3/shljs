# D3-shljs-2: result of the Agent tool

- total_tokens: 47829
- tool_uses: 10 (the task notification; the transcript has 11 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 77332
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D3-shljs-2.transcript.jsonl (agent aac36f3b24ffe3611)
- The Agent tool returned at once (background); the numbers are from its task notification.

## Final report (as the subagent gave it)

I found the cause and fixed it in /home/shima/ai-compare-runs/s5-debug/D3-shljs-2/server.shljs. The new server has no `grep`, and a search that fails took the whole app down with it. The app no longer stops, but search still can't return results there until `grep` is installed. The 14 tests in tests/shown pass.

**Cause.** `start-like-new-server.sh` sets up a PATH without `grep` (`missing="grep"`). In `GET /search`, ShlJS throws `ShellError: grep: command not found` (status 127), and the `catch` only accepts status 1, so it throws the error again. `createServer(handle)` dropped the promise from `handle`, so nothing caught that rejection and Node exited. That is why the search got no answer and no page opened afterwards. The 200 header had already been written before the error, which is why curl saw an empty reply. `GET /log?q=...` also uses `grep` and would have crashed the app the same way. I reproduced this: the app printed the `ShellError` and exited.

**Changes to server.shljs:**
1. **App stays up after any failure.** `createServer` now calls a `serve(req, res)` wrapper that runs `handle(req, res).catch(...)`. The error is written to stderr, and the request gets a 500, or is cut off with `res.destroy()` if its reply has already started.
2. **Check for `grep` first.** A new `haveGrep()` runs `$ grep -V > /dev/null 2> /dev/null` and returns false when the command is not found (`ShellError` with status 127). Both routes call it after their own checks, before any 200 header is sent:
   - `/search` (when there are `.txt` files to search)
   - `/log` (when `q` is given)

   Without `grep` they answer 500 with `the grep command is not installed on this server`. The 400 replies are unchanged.

**Checked:**
- **With `./start-like-new-server.sh`:**
  - Upload gives 201.
  - `/search?q=`, `/search?re=` and `/log?q=` give 500 with that message.
  - `/files` still answers after them.
- **With plain `shljs`:** search works as before (`a.txt:1:hello world`, 200).
- `node --test tests/shown/*.test.js`: 14 of 14 pass.

**Still needed: install `grep` on the new server.** The tasks require search and the filtered log to use the `grep` command, so they can only return results once it is there. The fix keeps the app alive and makes the error clear, but it can't stand in for the missing command. I did not add a fallback using `sed`, `awk` or `perl`. That would break the "use grep" requirement, and `sed` is not the same as `grep` for patterns and binary files.

A copy of the original file is at /tmp/claude-1000/s/993193459658/scratchpad/server.shljs.orig.
