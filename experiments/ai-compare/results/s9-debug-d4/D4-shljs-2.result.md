# D4-shljs-2

From the task notification of the Agent tool: total_tokens (subagent_tokens) 60122, tool_uses 12, duration_ms 96014.

## The subagent's final report

**Cause:** the new server has no `tail` command. `start-like-new-server.sh` builds a PATH without it, which is what the new server looks like. The `/log` handler in `server.shljs` ran `$ tail -n +1 -f ${log} ... > ${res}` inside `try { ... } catch {}`. That empty catch silently swallowed the "command not found" failure, and then `res.end()` ran. So the page got a 200 with an empty body that ended at once, with no error anywhere. I reproduced this with `./start-like-new-server.sh`.

**What I changed** (all in `/home/shima/ai-compare-runs/s9-debug-d4/D4-shljs-2/server.shljs`):
1. **Check for `tail` at startup.** A small `onPath("tail")` check looks through PATH for an executable `tail`. If there is none, the app writes one line to stderr saying `GET /log` will follow the log without it.
2. **A follower written in ShlJS for when `tail` is missing.** I added a command function, `function$ follow(args, input, output)`, run as `follow FILE STREAM`. It does what `tail -n +1 -f` does:
   - It reads the file from the start, splitting lines on bytes so that UTF-8 characters are not cut in half, and puts each complete line out.
   - It then waits for changes with `fs.watch`, and also re-checks every second in case a change is missed. It starts over if the file is emptied.
   - It stops when the reply stream closes or its reader stops, and closes its watcher and file handle.
3. **`/log` picks between them.** When `tail` exists, it runs the same `tail` command lines as before (with `| grep --line-buffered -F -e ${q}` for `q`). When it doesn't, it runs `$ follow ${log} ${res} > ${res}` or `$ follow ${log} ${res} | grep --line-buffered -F -e ${q} > ${res}`. The `?q=` filtering still uses the `grep` command, and everything runs as ShlJS command lines, not `node:child_process`.
4. **No more silent failure.** The empty `catch {}` is gone. A real failure is now written to stderr and the reply is cut with `res.destroy()`, instead of ending as if the log were empty. A client going away is still not treated as a failure, as before.

**Checks:**
- **Started with `./start-like-new-server.sh`:**
  - `/log` showed the existing lines and then a new upload as it came.
  - `/log?q=pine` sent only the line that matched.
  - After the clients went away, no `grep` processes were left running.
- **Tests:** `node --test tests/shown/*.test.js` passes, 14 of 14. It also passes 14 of 14 with a PATH that has no `tail`.

One thing to know: TASKS.md says to follow the log "with the `tail` command". The app still does that wherever `tail` is installed. Only on a server without it does it use the ShlJS follower instead.
