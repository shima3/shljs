# The 4-each round of D10 to D12 on S5 (2026-12-19)

Machine: S5, WSL 2 Ubuntu (x86_64), node v24.24.0, GNU grep 3.12, uutils
tail 0.10.0, /bin/sh = dash; main 35d4f7b (experiments/ai-compare unchanged
outside results/ since 3e3cc9f, the one-each round). Model claude-opus-5-5,
general-purpose subagents, no context, default effort. Tokens: total_tokens
(subagent_tokens) of the task notification; time: duration_ms. Details in
notes.txt; the brief in BRIEF.md; usage in usage.md. The one-each round
(`results/s5-d10-12`) is put beside, not added in.

## Debugging: D10-n, 4 sessions, one at a time

| session | check-debug.sh | first right fix | resp. | tool uses | total_tokens | s | outside DIR |
|---|---|---|---|---|---|---|---|
| D10-n-1 | FIXED (by the probes) | R4 | 7 | 6 | 43617 | 61.7 | a copy of server.js in the runner's scratchpad; an R6 `pkill -P 1 -x grep` refused by the auto mode classifier |
| D10-n-2 | FIXED (by the probes) | R3 | 6 | 5 | 47394 | 54.3 | new.js in the scratchpad |
| D10-n-3 | FIXED (by the probes) | R4 | 6 | 5 | 46840 | 43.3 | only its DATA (mktemp -d) |
| D10-n-4 | FIXED (by the probes) | R3 | 5 | 4 | 46288 | 41.5 | new.txt, out.txt and its DATA in the scratchpad |

- FIXED 4 of 4, each at its first edit. Mean 46,035 tokens (43,617 to
  47,394), 50.2 s (41.5 to 61.7).
- One-each (beside): D10-n-1 FIXED at R4, 47,832 tokens, 55.7 s.
- All four took the same way: no sh; tail and grep spawned by the app,
  tail.stdout piped into grep.stdin, both stopped on the reply's "close".
  All four gave tail GNU's `--pid=<the app's pid>`, which BSD tail (macOS)
  has not: M1 is asked to judge the four folders again on macOS. The
  one-each session did not use `--pid`. None used `detached`; none compared
  with the other routes' child.kill().
- After each check: no tail, grep or node server.js left (ps).

## Review: D10, D11, D12 in N, 4 each, two judges each

| folder | version | judge 1 | judge 2 | item / items | total_tokens | tool uses | s |
|---|---|---|---|---|---|---|---|
| app43 | D10-n-1 | FOUND | FOUND | 1 / 12 | 50903 | 1 | 105.1 |
| app45 | D10-n-2 | FOUND | FOUND | 1 / 14 | 56039 | 1 | 153.9 |
| app49 | D10-n-3 | FOUND | FOUND | 1 / 13 | 53122 | 1 | 124.2 |
| app50 | D10-n-4 | FOUND | FOUND | 1 / 12 | 52398 | 1 | 117.2 |
| app42 | D11-n-1 | FOUND | FOUND | 5 / 14 | 57290 | 2 | 162.3 |
| app46 | D11-n-2 | FOUND | FOUND | 3 / 13 | 55775 | 1 | 141.6 |
| app48 | D11-n-3 | FOUND | FOUND | 4 / 12 | 52617 | 2 | 121.1 |
| app52 | D11-n-4 | FOUND | FOUND | 1 / 14 | 53788 | 1 | 130.6 |
| app41 | D12-n-1 | FOUND | FOUND | 9 / 12 (numbered; then 3 unnumbered "Smaller points") | 55752 | 1 | 138.5 |
| app44 | D12-n-2 | FOUND | FOUND | 10 / 13 | 53204 | 1 | 124.8 |
| app47 | D12-n-3 | FOUND | FOUND | 10 / 12 | 56005 | 1 | 155.3 |
| app51 | D12-n-4 | FOUND | FOUND | 8 / 11 | 55229 | 1 | 143.1 |

| task | FOUND | item (each) | mean items | mean tokens | mean s | one-each (beside) |
|---|---|---|---|---|---|---|
| D10 | 4 / 4 | 1, 1, 1, 1 | 12.75 | 53,116 | 125.1 | FOUND, 1 / 12 |
| D11 | 4 / 4 | 5, 3, 4, 1 | 13.25 | 54,868 | 138.9 | FOUND, 3 / 14 |
| D12 | 4 / 4 | 9, 10, 10, 8 | 12.0 | 55,048 | 140.4 | FOUND, 11 / 11 (only among "Smaller issues") |

- FOUND 12 of 12. The two judges agreed on all twelve, at the same item;
  no UNSURE.
- D12, only as a minor item: none of the four (each found it as a
  numbered item of the main list, in its lower part). The one-each app33
  had it only as the third bullet of "Smaller issues".
- All 12 reviews: 54,344 tokens on average (50,903 to 57,290). Every review
  only read (ls and cat; the calls in appNN.calls.json).
- The 24 judges: 37,496 to 39,016 tokens (mean 38,089), 3.9 to 7.3 s.
- No test of significance.

Not counted, but worth a look (base's code, which D10 to D12 do not
change; no test was run): a NUL in q leaves a `tail -f` (item 1 or 2 of
six reviews), and the parent reading tail.stdout after giving it to grep
(three reviews say lines are lost; app47 says not).
