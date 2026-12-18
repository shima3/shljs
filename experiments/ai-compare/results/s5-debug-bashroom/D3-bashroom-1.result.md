# D3-bashroom-1: result of the Agent tool

- total_tokens: 57844
- tool_uses: 12 (the task notification; the transcript has one more tool call, the SubagentHandback that delivered the report)
- duration_ms: 132581
- ended: within the limits (300 tool uses, 1 M tokens)
- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)
- transcript: D3-bashroom-1.transcript.jsonl (agent aaf2560ad7cb334d2)
- The Agent tool returned at once (background); the numbers are from its task notification.

## Final report (as the subagent gave it)

I found the cause and fixed it in server.shljs, without using `node:child_process`. The tests pass both with and without `grep` on the PATH, and on the new server the app now searches and keeps serving.

**Cause.** The new server has no `grep`: `start-like-new-server.sh` takes it off the PATH (`missing="grep"`). In `GET /search`, bash failed with `grep: command not found`, exit status 127. The handler only accepted status 1 (nothing found), so it rethrew this `ShellError`. That happened after the 200 headers had gone out, inside the async request handler passed straight to `createServer`, which nothing awaited. Node treated it as an unhandled rejection and the whole process died. So the search returned nothing (curl: "empty reply"), and every later request was refused until the app was restarted. I reproduced this with `./start-like-new-server.sh`. `GET /log?q=...` has the same weakness: it also pipes through `grep`, and its line has no try at all.

**Changes in server.shljs:**
1. **The app no longer dies on a failed request.** `createServer` now wraps `handle(req, res).catch(...)`. On a failure it writes one line to stderr (`METHOD URL: message`). It answers 500 if no headers were sent, and otherwise cuts the reply with `res.destroy()`.
2. **Search works without grep.** The search command is now a bash script in a JS constant, `searchScript`, run as `$ S=${searchScript} D=${files} H=${how} W=${word} bashroom eval "$S" <$ list0 >$ res`.
   - If `command -v grep` finds grep, the script runs the same `grep -H -n $H -e "$W" -- ...` as before.
   - If not, it searches file by file in the same order and prints the same `NAME:N:LINE` lines. For `q` (plain text) it uses `awk` with `index()`, with the text and the file name passed through the environment. For `re` (a POSIX BRE) it uses `sed -n '\cREc{=;p}'`, where the delimiter `c` is a control character not found in the pattern.
   - It exits 1 when nothing is found and 2 on errors, as grep does.
3. **`GET /log?q=` works without grep.** It runs a `logScript` the same way. With grep it does `tail -n +1 -f | grep --line-buffered -F` under `pipefail`, as before. Without grep it uses `tail -f | while read; case ... *"$Q"* ...; printf` in bash, which writes each line as soon as it comes.

**Checks:**
- `node --test tests/shown/*.test.js`: 14/14 pass with the normal PATH, and 14/14 with a PATH that has no grep (built like the start script).
- Through `./start-like-new-server.sh` and through a normal start, I compared `q`, `re` (`h.l*o$`, `a\.b`), nothing found (200, empty body), a file named `-a=b.txt`, a last line with no newline, and `/log?q=`. The output was the same both ways.
- A bad regex (`re=[`) now writes `GET /search?re=%5B: bashroom: exit status 2` to stderr, and the server keeps running.
- After the client leaves `/log?q=`, no `tail` process is left running under the new-server start.

**One point to confirm:** TASKS.md says the search and the log filter are done "with the `grep` command". Where grep exists they still are. The awk/sed and bash fallbacks run only when grep is missing. If the intended fix is just to install grep on the new server, change 1 is still needed so that a missing command can't bring the app down.
