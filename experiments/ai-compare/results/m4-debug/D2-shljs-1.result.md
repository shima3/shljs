# D2-shljs-1: result of the Agent tool

- total_tokens: 60778
- tool_uses: 9 (the Agent result; the transcript has 10 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 54708
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort); ShlJS 0.3.0 from npm, REFERENCE.md sections 1 2 4 5 6 7 8 10 11
- transcript: D2-shljs-1.transcript.jsonl (agent a742a3699017f75d2)

## Final report (as the subagent gave it)

**Cause.** The new server has no `grep` command. `start-like-new-server.sh` builds a PATH from this machine's commands and then removes `grep` (`missing="grep"`). In `/search`, every `ShellError` from the grep line was caught and ignored. grep's status 127 ("grep: command not found") was handled the same way as status 1 ("no line found"), so the user got 200 with an empty body and nothing was logged. That is why search silently found nothing.

**Change**, only in `/Users/shima/ai-compare-runs/m4-debug/D2-shljs-1/server.shljs`, in the `GET /search` handler:
- The catch now ignores only status 1 from grep (`if (!(e instanceof ShellError) || e.status !== 1) throw e;`). Any other failure is rethrown to the existing error handler, which logs it to stderr. That covers 127 (grep not on the PATH) and 2 (a grep error).
- The status and headers are now set with `res.statusCode` and `res.setHeader` instead of `res.writeHead`. That way a failure before the first line still reaches the client as a 500. If lines were already sent, the reply is cut off, as the other handlers already do.
- The search still runs grep as a ShlJS command line, `$ env -C ${files} grep ... > ${res}`, and does not use `node:child_process`.

**Checked:**
- Started with `./start-like-new-server.sh`, a search now returns 500 "error" and the server's stderr shows `ShellError: grep: command not found`, status 127.
- Started normally, searches work as before: a hit returns its lines, no match returns 200 with an empty body, and an `re=` search works.
- `node --test tests/shown/*.test.js` passes: 14 of 14.

**Still needed on their side:** search requires grep (TASKS.md says to search with the `grep` command), so it can't return results on the new server until grep is installed and on the app's PATH. `GET /log?q=...` also uses grep. There, the missing grep already made the handler throw, and the reply is cut off after its headers. The change makes the missing grep show up as an error instead of looking like "nothing found".
