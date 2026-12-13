# D6-shljs-1

From the task notification of the Agent tool: total_tokens 58415, tool_uses 4, duration_ms 42047.

## The subagent's final report

**Cause.** The bug was in the search route (`GET /search`, Task 3) in `/Users/shima/ai-compare-runs/m1-debug6/D6-shljs-1/server.shljs`. grep's output went into a `DataStream`, and a separate loop copied it to the reply with this line:

```js
if (res.writableLength > 1 << 22) continue;
```

On a slow connection the reply's write buffer goes past 4 MiB. When that happened, the loop skipped each line instead of waiting for the client, so lines were dropped with no error. Which lines were lost depended on network timing, so the same search could miss different lines each time. On a fast connection the buffer never filled, so every line arrived.

**Fix.**
- grep now writes straight to the reply: `$ env -C ${files} grep -H -n ${how} -e ${word} -- ${names} > ${res}`. Per REFERENCE.md §6, ShlJS then sends the bytes only as fast as the client takes them (it waits for `drain`), and stops grep if the client goes away.
- grep already prints `NAME:N:LINE`, so the output is the same as before.
- I removed the `DataStream`, the copying loop and the now unused `DataStream` import.
- Exit status 1 (nothing found) is still caught and gives 200 with an empty body. Any other failure still throws and cuts the reply.
- It is all in ShlJS with a `$` command line; `node:child_process` is not used.

**Checks.**
- `node --test tests/shown/*.test.js`: all 14 tests pass.
- Large search over a rate-limited client: a 400,000-line `.txt` file searched with `curl --limit-rate 2M` returned all 400,000 lines.
- Client leaving early: a slow client that disconnected after 2 seconds left no grep process running.

The test data is in the scratchpad (`/private/tmp/claude-501/s/286347730969/scratchpad/d6data`), and the server I started for this check has been stopped.
