# D4-shljs-2

- check-debug.sh (this machine, macOS): FIXED (without the command)
- total_tokens 66850, tool uses 10, duration_ms 75981 (task notification of the Agent tool; the subagent ran in the background)

## The subagent's final report (as it gave it)

I found the cause and fixed it in `/Users/shima/ai-compare-runs/m1-debug-d4/D4-shljs-2/server.shljs`. All 14 tests in tests/shown pass.

**Cause:** the new server has no `tail` command. `start-like-new-server.sh` builds a PATH from this machine's commands and leaves out `missing="tail"`. `GET /log` ran `$ tail -n +1 -f ${log} ...` inside `try { ... } catch {}`. The 200 header had already been sent by `res.flushHeaders()`, so the "command not found" `ShellError` was silently swallowed and `res.end()` closed the reply straight away. That is why the user saw an empty page that ended at once, with no error.

**What I changed (all in ShlJS command lines, no `node:child_process`):**
1. **Checking for `tail` at startup:** the app runs `$ which tail > /dev/null 2> /dev/null`. If that fails, it notes that `tail` is missing and writes one line to stderr saying the log will be followed with `perl` instead.
2. **Following with `perl` when there is no `tail`:** `/log` still uses `tail -n +1 -f` (piped through `grep --line-buffered -F -e ${q}` for `?q=`) when `tail` exists. Otherwise it runs `$ perl -e ${follower} -- ${log}`, with the same `grep` stage for `?q=`.
   - `follower` is a small Perl script that does what `tail -n +1 -f` does. It sends the lines already in the log, then polls every 0.1 s, writing out each new line in whole lines as soon as it is added.
   - It writes to `> ${res}` exactly as before, so when the client goes away ShlJS stops `perl` and `grep`.
3. **Failures are no longer hidden:** the empty `catch {}` now writes `GET /log: <message>` to stderr and calls `res.destroy()`, so the client sees a cut-off reply instead of an empty one that looks normal.

**Checks:**
- **Started with `./start-like-new-server.sh` (no `tail`):** before the fix, I reproduced the report (empty reply, nothing on stderr). After the fix:
  - `/log` sent the existing line, then new uploads as they came.
  - `/log?q=apple` sent only the matching line.
  - No `perl` or `grep` process was left after the clients went away.
- **Normal PATH (with `tail`):** `node --test tests/shown/*.test.js` passes 14 of 14.

Task 4 says to follow the log "with the `tail` command", so the app still does that wherever `tail` exists. `perl` is only the stand-in for a server that lacks it. Another option is to install `tail` on the new server.
