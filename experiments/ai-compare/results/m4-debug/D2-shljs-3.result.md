# D2-shljs-3: result of the Agent tool

- total_tokens: 63547
- tool_uses: 8 (the Agent result; the transcript has 9 tool calls, the last one the SubagentHandback that delivered the report)
- duration_ms: 52846
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort); ShlJS 0.3.0 from npm, REFERENCE.md sections 1 2 4 5 6 7 8 10 11
- transcript: D2-shljs-3.transcript.jsonl (agent ae555d68fbcff061e)

## Final report (as the subagent gave it)

**Cause:** the new server has no `grep` command. `start-like-new-server.sh` builds a PATH from this machine's commands and then removes `grep` (`missing="grep"`). Search runs `$ env -C ${files} grep ...`, which fails with a ShellError, status 127 ("grep: command not found"). In `/search`, the `catch` swallowed every ShellError, not just grep's status 1 ("no line matched"). The 200 header was already sent, so the reply ended as an empty 200. That looks exactly like "nothing found", and nothing was logged. The other pages don't use grep, so they kept working. `/log?q=` also uses grep. Before the fix it sent a 200 and then cut the connection.

**What I changed** (only `/Users/shima/ai-compare-runs/m4-debug/D2-shljs-3/server.shljs`):
- I added `haveGrep()`. It runs `$ grep -q -F -e x < /dev/null ...` as a command line. Status 0 or 1 means grep can run; anything else, such as 127, means it can't.
- `/search` calls `haveGrep()` before sending the status. If grep can't run, it replies 500 "grep cannot be run" and logs "search: the grep command cannot be run (is it on the PATH?)".
- The search `catch` now ignores only status 1. Any other grep failure is rethrown, so the reply is cut by the existing handler instead of ending as a complete but empty result.
- `/log?q=TEXT` does the same check before its headers go out, and gives the same 500 and log line.

**Checks:**
- `node --test tests/shown/*.test.js`: 14/14 pass.
- Run normally, search still finds lines, and no match still gives 200 with an empty body.
- Started with `./start-like-new-server.sh`, `/search` and `/log?q=` now give 500 and the cause is printed in the server's output.

**Still needed on the user's side:** with this change the failure is visible, but search can't find anything on the new server until `grep` is installed or put on its PATH. TASKS.md requires grep, so the code doesn't fall back to another way of searching.
