# D2-shljs-2: result of the Agent tool

- total_tokens: 69560
- tool_uses: 5 (the Agent result; the transcript has 6 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 50286
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort); ShlJS 0.3.0 from npm, REFERENCE.md sections 1 2 4 5 6 7 8 10 11
- transcript: D2-shljs-2.transcript.jsonl (agent a11ce2c9d8a61ad1b)

## Final report (as the subagent gave it)

Search on the new server failed because it has no `grep` command, and the app hid that failure. The code now reports the error (500) instead of an empty result, but search will only find lines again once `grep` is installed on the new server.

**Cause:** `start-like-new-server.sh` builds a PATH from this machine's commands and then removes `grep` (`missing="grep"`). So in `GET /search`, the line `$ env -C ${files} grep ... > ${res}` failed with `ShellError: grep: command not found` (status 127). The code caught every `ShellError` and still ended the reply normally, so a failed search looked the same as "nothing found": a 200 with an empty body and no error. I reproduced exactly that with the start script. On the old server `grep` was on the PATH, so search worked.

**What I changed** (the `GET /search` handler in `/Users/shima/ai-compare-runs/m4-debug/D2-shljs-2/server.shljs`):
- Only grep's exit status 1, which means "no line found", still gives 200 with an empty body. Any other failure (127 when grep is missing, 2 for a grep error) is now thrown to the existing handler, which logs it.
- The status and headers are now set with `statusCode` and `setHeader` instead of `writeHead`, so they are sent with grep's first bytes. If grep fails before printing anything, the reply can still be a real `500 error`. If it fails after some lines were sent, the reply is cut off instead of looking complete.
- When there are no `.txt` files, the reply is still 200 with an empty body.

**Checks:**
- With `./start-like-new-server.sh`, search now gives 500, and the server log shows "grep: command not found".
- Started normally, search gives `a.txt:1:one apple` for a match and 200 with an empty body for "pear".
- `node --test tests/shown/*.test.js`: all 14 pass.

**Still needed, and one thing I left alone:**
- TASKS.md says search must use the `grep` command, so I did not replace it with another command. To make search find lines on the new server, `grep` has to be installed there.
- `GET /log?q=...` also uses `grep`, so it fails on the new server too. It already showed the failure: the server logs the error and the reply, already started as 200, is cut off. I did not change it.
