# D2-shljs-4: result of the Agent tool

- total_tokens: 70336 (subagent_tokens of the task notification; the Agent tool returned at once and the subagent ran in the background, as in #141)
- tool_uses: 8 (the task notification; the transcript has one more tool call, the SubagentHandback that delivered the report)
- duration_ms: 65742
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D2-shljs-4.transcript.jsonl (agent aa970a157db6e9ef4)

## Final report (as the subagent gave it)

**Cause:** the new server has no `grep`. `start-like-new-server.sh` builds a PATH from this machine's commands and then removes `grep` (`missing="grep"`). In `server.shljs`, `/search` caught every `ShellError` from the grep line and treated it as "nothing found". So grep's status 127 ("command not found") turned into a 200 reply with an empty body, and nothing was logged. That is why search always came back empty with no error shown. `/log?q=...` also uses grep, so it is broken on the new server too. It failed differently: the error went to the console and the reply was cut off.

**What I changed (only `/Users/shima/ai-compare-runs/m4-debug-r4/D2-shljs-4/server.shljs`, all in ShlJS command lines):**
- I added `grepStatus(args)`. It runs `$ grep -q ${args} < /dev/null` and returns grep's exit status: 1 means grep runs and accepts the options and pattern, 2 means a bad pattern, 127 means there is no grep.
- `/search` now runs this check before sending the status:
  - If grep cannot run, it replies 500 "search is not available: grep cannot run" and logs it.
  - If an `re` is not a valid BRE, it replies 400. Before, that also came back as an empty 200.
  - During the real search, only status 1 counts as "nothing found". Any other failure is logged and the reply is cut off (`res.destroy()`), so a failure is never taken for an empty result.
- `/log?q=...` runs the same check before its headers and replies 500 if grep cannot run.

**Checked:**
- `node --test tests/shown/*.test.js`: 14 of 14 pass.
- Started normally, the app finds matches for `q` and `re`, gives an empty 200 when nothing matches, 400 for a bad `re`, and `/log?q` works. No processes were left running afterwards.
- Started with `./start-like-new-server.sh`, search and `/log?q` now give a clear 500, and the server log says why (status 127).

**What you need to do:** this change makes the failure visible but does not make search work on the new server. TASKS.md requires the `grep` command, so search will only find things there once grep is installed on that server or put on its PATH.
