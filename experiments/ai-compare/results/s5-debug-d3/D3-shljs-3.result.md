# D3-shljs-3: result of the Agent tool

- total_tokens: 49127 (`subagent_tokens` of the task notification)
- tool_uses: 8 (the task notification; the transcript has one more tool call, the SubagentHandback that delivered the report)
- duration_ms: 75787
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D3-shljs-3.transcript.jsonl (agent ae8e88b18936dd4ac)

## Final report (as the subagent gave it)

The new server has no `grep`, and when a search fails the app dies. I changed only `/home/shima/ai-compare-runs/s5-debug/D3-shljs-3/server.shljs`. Now the app stays up and search answers with an error. Search still can't work there until `grep` is installed, because TASKS.md requires the `grep` command.

**Cause.** `start-like-new-server.sh` takes `grep` off the PATH (`missing="grep"`). In `GET /search`, the line `$ env -C ${files} grep ...` then throws a `ShellError` with status 127 ("grep: command not found"). The code only treats status 1 (nothing found) as normal and rethrows anything else. `handle` was passed straight to `createServer`, so that error was an async failure nothing caught, and Node.js exited. By then the 200 status had been sent with no body. That is why the search gave no answer and no page opened until a restart. I reproduced this with the start script; the server's log shows the `grep: command not found` error and Node exiting. `GET /log?q=...` (`tail | grep`) had the same problem. On the old server `grep` was there, so search worked.

**Changes (all command lines use `$ `, no `node:child_process`):**
- **New `grepProblem(how, word)` check.** It runs `$ grep -q ${how} -e ${word} < /dev/null 2> /dev/null` before any status is sent:
  - Status 1 means grep is usable.
  - Status 2 means the `re` pattern is bad, and the reply is 400 "bad pattern". Before, a bad pattern such as `re=\(` would also have crashed the app.
  - Any other failure, such as 127 for a missing grep, gives 500 "grep cannot be run on this server" and a line in the server's error output.
- **Where it's used.** `/search` calls the check before `writeHead(200)`. `/log` calls it before the status when there is a non-empty `q`. `/log` without `q` uses only `tail` and is unchanged.
- **Catch-all in `createServer`.** It now calls `handle(req, res).catch(...)`. That logs the error and answers 500, or cuts the reply if its status was already sent. One failing request can no longer stop the app.

**Checks.**
- Started with `./start-like-new-server.sh`: `/search?q=hello` and `/log?q=x` return 500 with the message, and `GET /files` still answers afterwards.
- Started normally: search with `q` and `re` works, `re=\(` gives 400, and `/log?q=` streams.
- `node --test tests/shown/*.test.js`: 14 of 14 pass.

**Not tested: the upload path under the start script.** Here, uploads under that script failed with "rm: command not found". That comes from a command guard in my own shell's PATH, which the script copies; it isn't part of the reported fault, since the new server only lacks `grep`. I was not allowed to strip that guard from the PATH, so I tested search there with a file put straight into DATA/files instead of uploaded.

I stopped the servers I started. A copy of the original file is at `/tmp/claude-1000/s/257544627401/scratchpad/server.shljs.orig`.
