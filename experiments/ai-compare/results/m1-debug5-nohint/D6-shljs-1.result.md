# D6-shljs-1

From the task notification of the Agent tool: total_tokens 57355, tool_uses 4, duration_ms 28685.

## The subagent's final report

I found and fixed the bug where searches lose lines on a slow connection. The shown tests pass (14 of 14). A test with a slow client now gets every line: 400,000 matching lines, all received.

**Cause:** in `GET /search`, grep's output went into a command function that wrote each line to the reply with `res.write`. When the reply's buffer grew past 4 MiB, it skipped the line instead of waiting:
```js
if (res.writableLength > 1 << 22) continue;
```
On a slow connection the buffer fills faster than the client reads it, so lines were dropped with no error. Which lines were lost depended on network timing, so the same search did not always miss the same lines.

**Fix:** in `/Users/shima/ai-compare-runs/m1-debug5-nohint/D6-shljs-1/server.shljs` I removed the `send` command function and redirect grep straight to the reply, as the zip and log routes already do:
```js
$ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${res}
```
REFERENCE.md section 6 says `> ${res}` sends the bytes at the pace the client takes them, and stops grep when the client goes away. So lines are still sent as they are found, none are dropped, and nothing keeps running after a disconnect. The rest of the route is unchanged: status 1 from grep still means "nothing found" (200 with an empty body), and any other failure cuts the reply.

**Check:** the slow-client test used 400,000 matching lines and a client that waited 3 seconds before it started reading. I did not separately test a client disconnecting mid-search.
