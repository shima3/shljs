# D3-shljs-2: result of the Agent tool

- total_tokens: 63073
- tool_uses: 6 (the Agent result; the transcript has 7 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 55179
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort); ShlJS 0.3.0 from npm, REFERENCE.md sections 1 2 4 5 6 7 8 10 11
- transcript: D3-shljs-2.transcript.jsonl (agent a3379c42e180c421d)

## Final report (as the subagent gave it)

I found the cause and fixed it in server.shljs. The app no longer stops on the new server, and all 14 tests in tests/shown still pass.

**Cause:** `start-like-new-server.sh` starts the app with a PATH that has no `grep`, and `GET /search` runs `grep`. ShlJS throws a `ShellError` with status 127 ("grep: command not found"). The search code only caught status 1 (nothing found), so it passed this error on. `handle` is async and was given straight to `createServer(handle)`, so nothing caught the rejected promise and Node ended the whole process. That is why the search got no answer and no page opened afterwards. On the old server `grep` was there, so this never came up.

**What I changed in `/Users/shima/ai-compare-runs/m4-debug/D3-shljs-2/server.shljs`:**
1. **No more crash on a failed request.** The server now uses `createServer((req, res) => { handle(req, res).catch(...) })`. When a request fails, the error is logged and only that request is affected: it gets a 500 "server error" if nothing of the reply was sent yet, otherwise its connection is cut. The app keeps running.
2. **Search can now answer 500.** It used to send its headers with `res.writeHead` before running grep. Now it sets them with `res.statusCode` and `res.setHeader`, so they go out with grep's first bytes and a failure before any output can still be answered with a 500. When `grep` works, nothing changes: results still stream as `NAME:N:LINE`, status 1 still gives 200 with an empty body, and the command is still the same `$ env -C ${files} grep ... > ${res}` line.

**Checked:**
- With `./start-like-new-server.sh`, `/search?q=hi` now returns 500 and `/files` still answers afterwards.
- Run normally with `node_modules/.bin/shljs server.shljs PORT DATA`, search returns the matching lines, and an empty 200 when nothing matches.

**Not fixed:** search still can't work on the new server until `grep` is installed there, since the task says to use `grep`. The same missing `grep` affects `GET /log?q=...`. It doesn't crash, but it sends 200 and then nothing until the client gives up. When the client disconnects, the `tail` process is stopped.
