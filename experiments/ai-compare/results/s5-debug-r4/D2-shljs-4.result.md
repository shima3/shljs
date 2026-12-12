# D2-shljs-4: result of the Agent tool

- total_tokens: 45319
- tool_uses: 7 (the task notification; the transcript has 8 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 57237
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D2-shljs-4.transcript.jsonl (agent aece3aa0e4c357287)
- The Agent tool returned at once (background); the numbers are from its task notification.

## Final report (as the subagent gave it)

**Cause:** the new server has no `grep`. `start-like-new-server.sh` builds a PATH without it (`missing="grep"`). The search handler always sent its 200 headers first and then ran `$ env -C ${files} grep ...`, and its `catch` swallowed every `ShellError`. So grep's "command not found" failure (status 127) looked the same as "nothing found" (status 1): a 200 with an empty body and no error shown. I reproduced this with the start script. The server log showed `ShellError: grep: command not found`, status 127.

**What I changed in `/home/shima/ai-compare-runs/s5-debug-r4/D2-shljs-4/server.shljs`** (all with `$` command lines, no `node:child_process`):
1. **Check before the headers:** `GET /search` now runs `$ grep -V > /dev/null 2>&1` before it writes any headers. If that fails, it logs `search: grep cannot run (status N); is it installed and on the PATH?` to stderr and replies `500 search is not available: grep cannot run`. It no longer replies with a silent empty 200.
2. **Only real grep results count as "no lines":** after the search, only grep's own exit codes are treated that way: 1 for nothing found, and 2 for a bad BRE or an unreadable file, which behaves as before. Any other failure is rethrown, so the existing top-level handler logs it and cuts the reply.
3. **Warning at start-up:** when grep cannot run, the app writes a warning to stderr that search and `GET /log?q=` will fail. `/log?q=` was already failing visibly, because the reply is destroyed and the error is logged.

**Tests:**
- Under `./start-like-new-server.sh`, search now gives the 500 and both stderr messages.
- On a normal PATH, `?q=hello` finds `a.txt:1:hello world`, a search with no match gives 200 with an empty body, and an invalid `re` still gives 200 with an empty body.
- `node --test tests/shown/*.test.js` passes 14 of 14.

**What the user still has to do:** search cannot actually work on the new server until `grep` is installed there and on its PATH, because the task requires the `grep` command. The code change makes the problem show up instead of looking like "nothing found"; it does not replace grep.
