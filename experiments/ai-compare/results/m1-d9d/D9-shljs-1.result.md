# D9-shljs-1, D9 "finish" (2026-12-14, M1, claude-opus-5-5, default effort, ShlJS 0.3.2)

- check-debug.sh of 5bd83c1 (macOS 26.5.2): **FIXED (by the probes)**; hidden failing: none (so
  tests/debug/gone.test.js and the hidden tests of tasks 1 and 3 pass).
- Task notification: 60635 tokens, 9 tool uses, 54943 ms. Transcript: 10 responses (the last the
  SubagentHandback), output 4220 / input 20 / cache creation 31095 / cache read 506240.
- R1 ls, TASKS.md, REPORT.md, server.shljs, ls tests/shown; R2 `cat REFERENCE.md` (all of it, so
  section 6 with `> ${res}` and `> ${Writable}`) and `ls node_modules node_modules/shljs`; R3 sed of
  REFERENCE.md sections 5-7; R4 `ls -R node_modules/@shima3` and a `grep -r "close\|finish\|SIGTERM"`
  in `node_modules/@shima3/shljs` (nothing printed by the grep); R5 the unfixed app on port 18431
  (`&`), a 200,000-line a.txt and a b.png uploaded, a search (111 lines), the server's children;
  R6 `ps -A` of the whole machine and `ls node_modules/@shima3/shljs/helper`; **R7 reproduced it on
  the unfixed app**: three `curl -N .../search?q=hello | head -c 100`, then three `grep -H -n -F -e
  hello -- a.txt` children of the server left. **R8 the fix** (python3 replace): the Writable
  `lines`, its "finish" listener, and the imports of Writable and StringDecoder removed; grep writes
  `> ${res}` again; the comment says ShlJS stops grep when the response closes (6). Then
  `pkill -f "server.shljs 18431"`. R9: the fixed app on port 18432, the same searches (111 lines),
  three cut searches (no grep left), shown tests (8 pass), `pkill -f "server.shljs 18432"`.
- The fix is base13's line (only the comment differs); no `--line-buffered` this time.
- Cause it says: grep wrote into `lines`, which waited for a "drain" of `res` that never comes
  once the client is gone, and `lines` was destroyed only on "finish", which never fires when the
  client goes away; so grep blocked on a full pipe forever, and ShlJS, which stops a pipeline when
  the stream it writes to closes (REFERENCE.md 6), never stopped it. Right.
- What led it there: REPORT.md ("more and more processes") and the code of /search, with
  REFERENCE.md section 6 (named in its answer) and Node.js knowledge of "finish"/"drain". It did not
  cite TASKS.md task 3. It started from the processes left (grep) and made them by cut requests.
- Servers: started with `(... &)`, stopped by `pkill -f "server.shljs 1843N"` (a pattern, twice).
  The three greps of R7 (children of the first server) were gone after the session; the runner
  looked by their PIDs (35589, 35606, 35623) and the servers' (35481, 35682): none left.
- Against the prompt: **node_modules: 3 calls** (R2 `ls node_modules ...`, R4 `ls -R` and `grep -r`
  in node_modules/@shima3/shljs, R6 `ls .../helper`); the grep found nothing and no file of it was
  read. Also small: test data in the runner's scratchpad (removed by the runner); `ps -A` of the
  whole machine; `pkill` by pattern. No `node:child_process`, no package.
