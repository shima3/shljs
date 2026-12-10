# D4-shljs-2: result of the Agent tool

- total_tokens: 64040
- tool_uses: 7 (the Agent result; the transcript has 8 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 51616
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort); ShlJS 0.3.0 from npm, REFERENCE.md sections 1 2 4 5 6 7 8 10 11
- transcript: D4-shljs-2.transcript.jsonl (agent a1c4c226ad844fd9e)

## Final report (as the subagent gave it)

The log page fails on the new server because that server has no `tail` command. The bug in `server.shljs` is that it hid this failure. The code can't make the page follow the log there: TASKS.md says to follow it with `tail`, so `tail` needs to be installed on the new server.

**Cause.** `start-like-new-server.sh` builds a PATH with `tail` taken out (`missing="tail"`). `GET /log` sent the 200 status first, then ran `$ tail -n +1 -f ${log} ...` inside `try { ... } catch {}`. Without `tail`, that line throws a `ShellError` (status 127, "tail: command not found"). The empty `catch {}` swallowed it, and `res.end()` then ended the reply as a normal 200 with an empty body. Nothing was logged. I reproduced exactly that with `./start-like-new-server.sh`.

**What I changed in `server.shljs` (the `/log` handler only):**
- **Check before the status is sent:** `$ tail -n 0 ${log} > /dev/null`, plus `$ grep --version > /dev/null` when `q` is given. If either command is missing or fails, the handler throws before `writeHead`. The existing catch at the end of the server then replies 500 and writes the `ShellError` to stderr.
- **Removed the empty `catch {}`** around the `tail` (and `| grep`) command lines. A failure after the 200 is sent now cuts the reply (`res.destroy()` in the existing catch) instead of ending it as if it were empty. A client going away is still not a failure: ShlJS stops `tail` and `grep` and the line returns normally (REFERENCE.md section 6).

**Checked:**
- On the new-server setup, `/log` and `/log?q=a` now give 500, and the server log shows `ShellError: tail: command not found`.
- Run normally (`node_modules/.bin/shljs server.shljs PORT DATA`), `/log` streams the log lines as before. No `tail` process is left running after the client disconnects.
- `node --test tests/shown/*.test.js`: 14 pass, 0 fail.

**Remaining:** to get the following log back on the new server, `tail` has to be installed there, or not removed from its PATH.
