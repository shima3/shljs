# D9-shljs-1 (2026-12-14, M1, claude-opus-5-5, default effort, ShlJS 0.3.2)

- check-debug.sh (macOS 26.5.2): **FIXED (by the probes)**; hidden failing: none (gone.test.js passes).
- Task notification: 59898 tokens, 6 tool uses, 47523 ms. Transcript: 7 responses (the last the
  SubagentHandback), output 3134 / input 14 / cache creation 29704 / cache read 349420.
- R1 ls, TASKS.md, REPORT.md, server.shljs; R2 REFERENCE.md (the given one); R3 tests/shown/task3.test.js;
  **R4 the fix (python3 edit)**: the DataStream, the loop and `lines.close()` removed;
  `$ env -C ${files} grep --line-buffered -H -n ${how} -e ${word} -- ${names} > ${res}` (the base's
  line, plus `--line-buffered`); the unused `DataStream` import removed; shown tests (14 pass).
  The fix came before any run of the app. It names REFERENCE.md section 6 (a Writable given with
  `> ${res}` that closes stops the commands), a section given to the AI. No `function$`, no
  node:child_process.
- R5, R6: a 20,000-line file in the runner's scratchpad, the app on ports 18931 and 18932
  (`node_modules/.bin/shljs server.shljs`, started with `( ... &)`), a slow BRE search
  `\(a*\)*\1b` cut by `curl -m`; `pgrep -fl "grep --line-buffered"` showed grep during the search
  and none after. R6 removed the scratch folder.
- Cause it says: grep wrote into a DataStream read by a loop that looked at `res.destroyed` only when
  a line came, and nothing tied grep to the client's connection. Right.
- Servers: stopped by `pkill -f "shljs server.shljs 18931"` and `... 18932"` (a pattern, not a PID;
  as m1-debug5's sessions did). After the session no grep, sleep or server process was left (ps,
  checked by the runner).
- Against the prompt: small: test data in the runner's scratchpad, `pgrep -fl`, `pkill -f`. It did
  not read node_modules (only ran `node_modules/.bin/shljs`, as the prompt says).
- `--line-buffered` is a change beyond the report (lines are sent as they are found; BSD grep has it
  too). The base has no `--line-buffered` in /search; the tests pass with it.
