# D5-shljs-1

From the task notification of the Agent tool: total_tokens 60743, tool_uses 5, duration_ms 43576.

## The subagent's final report

I found the cause and fixed it in `server.shljs`. The new server has no `zip` command, and the app's zip route has a bug that turns that missing command into a download that waits forever with no error. The shown tests pass (14/14) with `node --test tests/shown/*.test.js`.

**Cause**
- `start-like-new-server.sh` builds a PATH that leaves out `zip` (`missing="zip"`). So on the new server, `$ zip ...` fails at once with "zip: command not found" (status 127).
- The `/zip` handler ran `sendZip` in the background and did not handle its failure. `sendZip` had already sent `200` with `writeHead`, and nothing ended or destroyed the reply when the command failed.
- The failure went only to the `unhandledRejection` handler, which writes it to the server's standard error. The client got a 200 with no body that never ended. I reproduced this with the start script: curl timed out with 0 bytes, and the server log showed the `ShellError`.

**Change (only `server.shljs`)**
- **Headers not sent early:** `sendZip` now sets the status and headers with `res.statusCode` and `res.setHeader` instead of `writeHead`. They go out with zip's first bytes.
- **Failures end the reply:** the `$ zip -q -nw -j - -- ... > ${res}` line is inside `try/catch`, and every failure is written to the log.
  - If nothing was sent yet, the reply is a 500: "zip is not installed" for status 127, otherwise "error".
  - If part of the zip was already sent, the connection is closed with `res.destroy()`, so the download stops instead of hanging.
- **Handler waits for the zip:** the handler now does `return sendZip(res, names);` instead of starting it in the background.
- Unchanged: the zip is still streamed with the `zip` command while it is made, the 400/404 checks still come first, and `> ${res}` still stops zip when the client goes away.

**Checked**
- With `./start-like-new-server.sh`, `/zip` now answers at once with 500 "zip is not installed" instead of hanging.
- Started normally, it still sends 200 with `application/zip` and the attachment header, and the zip it sends unzips correctly.

**For you:** the app can't make zips on the new server until `zip` is installed there. Until then, users get a clear 500 instead of a download that waits forever.
