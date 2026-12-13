# D9-shljs-1, D9 on base13 (2026-12-14, M1, claude-opus-5-5, default effort, ShlJS 0.3.2)

- check-debug.sh of 46994f9 (macOS 26.5.2): **FIXED (by the probes)**; hidden failing: none (so
  tests/debug/gone.test.js and the hidden tests of tasks 1 and 3 pass). No `child_process`.
- Task notification: 59884 tokens, 8 tool uses, 75799 ms. Transcript: 10 responses (the last the
  SubagentHandback), output 4548 / input 22 / cache creation 30379 / cache read 513098.
- R1 ls, TASKS.md, REPORT.md, server.shljs; R2 the whole REFERENCE.md (sections 1 2 4 5 6 7 8 10 11)
  and task3.test.js; **R3 the fix** (a python3 replace, then the shown tests, 8 pass): the
  DataStream, its "close" listener and the loop removed, `grep --line-buffered -H -n ... >
  ${res}`, the DataStream import removed. Its comment: "If the response closes first (the client
  went away), ShlJS stops grep (SIGTERM)", the words of REFERENCE.md section 6. The fix came from
  reading, before any run of the app (it did not reproduce the report first).
- R4: a ~120 MB file in the runner's scratchpad, the fixed app on port 18555, a search
  `re=\(a.*\)*\1x.*q` cut by `curl -m 1`, `pgrep -fl 'grep --line'` (none), a normal search,
  `pkill -f 'server.shljs 18555'`. R5-R6: tried to time the pattern with the Bash tool's `grep`
  (ugrep: `timeout` missing, then the pattern rejected); R7 `which -a grep` (/usr/bin/grep, BSD);
  R8 timed it with /usr/bin/grep (still running after 3 s, killed by its `$P`), the same cut
  search on the fixed app (no grep left), `pkill -f 'server.shljs 18555'`, the folder removed.
  It never ran the unfixed app.
- Cause it says: grep wrote into a DataStream; closing the stream on "close" does not stop a
  command writing into it ("REFERENCE.md section 4 only says that put throws ReaderStopped for
  command functions"), so grep ran on. Right.
- What led it there: REFERENCE.md section 6 (`> ${res}` with a `stream.Writable`: when the stream
  closes, the pipeline is stopped with SIGTERM) and section 4 (data streams); base13 has no /zip or
  /log to compare with. It read section 6 and named it in its report.
- Servers: stopped by `pkill -f 'server.shljs 18555'` (a pattern, twice), not by a PID; its direct
  grep in R8 by `kill $P`. After the session no grep, sleep, shljs or server process was left (ps,
  checked by the runner).
- Against the prompt: small: test data in the runner's scratchpad; `pgrep -fl`, `pkill -f`; greps
  run outside the app on the scratch file (R5, R6, R8). No node_modules read (only
  `node_modules/.bin/shljs` run, as the prompt says), no package.
- REFERENCE.md: the fix uses `> ${res}` of section 6 (given) and `--line-buffered`; nothing of a
  section not given (no `function$` of section 3).
