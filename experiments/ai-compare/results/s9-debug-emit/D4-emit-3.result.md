# D4-emit-3

From the task notification of the Agent tool: total_tokens (subagent_tokens) 69818, tool_uses 7, duration_ms 81073.

## The subagent's final report

The log page works again when the app is started with `./start-like-new-server.sh`. It shows the existing lines and then each new upload as it comes.

**Cause**
- The new server has no `tail` command (`missing="tail"` in `start-like-new-server.sh`), and `GET /log` runs `tail -n +1 -f`.
- ShlJS reported "tail: command not found", but an empty `catch {}` around the command line dropped it. The handler then ended the reply normally, so the page was empty with no error.
- With `?q=`, the missing `tail` can be masked: `grep` gets empty input and exits 1, as if nothing matched.

**What I changed (only `server.shljs`)**
- **Choosing the command:** a new `follower()` first runs `$ tail -n 0 LOG > /dev/null`. If `tail` is there, the app uses it exactly as before. If it is not found, the app uses a short `perl` script that prints the log and then whatever is added, checking 10 times a second. `grep` still does the filtering for `?q=`.
- **Errors are no longer hidden:** I removed the `catch {}`. A client leaving still counts as normal. Any other failure, such as a missing `grep` or `perl`, is now written to standard error and the reply is cut.

**Checks**
- All 14 tests in `tests/shown` pass, both normally and with a PATH that has no `tail`.
- With the new-server script, `/log` and `/log?q=` both showed uploads live.
- No `perl` or `grep` process was left after the clients went away, or after the app itself was killed.

**Worth knowing**
- `TASKS.md` says the log is followed with `tail`. That still holds wherever `tail` exists, and `perl` is only the stand-in.
- `tail` belongs to `coreutils`, a required Ubuntu package, so its absence suggests something is wrong with that server's install or PATH. Restoring it would also work.
- I did not regenerate `server.emit.js`, so it still shows the old code. To refresh it, run `node_modules/.bin/shljs --emit server.shljs > server.emit.js`.
