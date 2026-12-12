# D6-shljs-1

From the task notification of the Agent tool: total_tokens 58367, tool_uses 4, duration_ms 98000.

## The subagent's final report

**Cause:** In `GET /search` (Task 3), `server.shljs` piped grep's output into a command function called `send`. To keep memory small, `send` silently skipped any line it got while the reply's buffer was over 4 MiB (`if (res.writableLength > 1 << 22) continue;`). On a slow connection the client reads slowly and the buffer fills, so lines were thrown away with no error. Which lines were lost depended on network timing, so two runs of the same search could miss different lines. On a fast connection the buffer never filled, so every line came.

**Fix:** I removed the `send` function and its dropping. grep now writes straight to the reply:

```js
$ env -C ${files} grep --line-buffered -H -n ${how} -e ${word} -- ${names} > ${res}
```

- **Slow clients:** `> ${res}` writes only as fast as the client reads (REFERENCE.md section 6), so grep waits instead of losing lines, and memory still stays small.
- **Client leaving:** it stops grep when the client goes away, as Task 3 requires.
- **Streaming:** `--line-buffered` makes grep send each line as soon as it finds it, not in large blocks.
- **Unchanged:** exit status 1 (nothing found) still gives 200 with an empty body, and any other failure still cuts the reply. It runs as a ShlJS command line, not `node:child_process`.

**Checks:**
- `node --test tests/shown/*.test.js`: all 14 tests pass.
- I searched 3 files with 450,000 matching lines in all, using a client that reads slowly (about 70 s): all 450,000 lines arrived. A normal curl also got all of them.
- I cut off a slow client part-way through: no grep process was left running.

The only file changed is `/Users/shima/ai-compare-runs/m1-debug5/D6-shljs-1/server.shljs`, in the `/search` handler.
