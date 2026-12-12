# D5-shljs-1

From the task notification of the Agent tool: total_tokens 58830, tool_uses 5, duration_ms 44473.

## The subagent's final report

I found the cause and fixed it. The zip download now fails at once on the new server instead of hanging. It still cannot produce a zip there, because the server has no `zip` command.

**Cause:** `start-like-new-server.sh` sets `missing="zip"`, so the new server's PATH has no `zip` command. `/zip` calls `sendZip`, which sends the 200 headers before running `$ zip ... > ${res}`. That line then throws `ShellError: zip: command not found` (status 127). But `handle` called `sendZip` with only `.then(...)` and no `await`, so the error never reached the server's error handler. It only became an unhandled rejection, which the server logs and otherwise ignores. Nothing called `res.end()` or `res.destroy()`, so the client waited for ever with no error. On the old server `zip` existed, so this path never ran. I reproduced it: curl timed out with 0 bytes, and the server log showed the ShellError.

**Changes in `/Users/shima/ai-compare-runs/m1-debug5-nohint/D5-shljs-1/server.shljs`:**
- In `sendZip`, the `$ zip -q -nw -j - -- ... > ${res}` line is now inside try/catch. If it fails, it calls `res.destroy()` and rethrows. The 200 is already sent by then, so cutting the reply is the only way left to show the error.
- In `handle`, the call is now `await sendZip(res, names);` followed by the log line. Failures now reach the server's own error handling and are logged there, not left as unhandled rejections.

**Checks:**
- With `./start-like-new-server.sh`, `/zip` now ends at once: curl gives "Empty reply from server" and the server logs the ShellError.
- With the normal `node_modules/.bin/shljs server.shljs PORT DATA`, the zip still streams, and `unzip -l` shows the file in it.
- `node --test tests/shown/*.test.js` passes 14 of 14.

**Decision for you:** for zips to actually work on the new server, someone has to install `zip` there. The task requires the `zip` command, so I did not swap in another tool. If you'd rather the client get a clean 500 than a cut-off reply, the server would need to check for `zip` before sending the headers. That costs an extra process on every zip request, so I left it out.
