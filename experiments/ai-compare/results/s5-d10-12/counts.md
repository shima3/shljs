# The one-each round of D10 to D12 on S5 (2026-12-19)

Machine: S5, WSL 2 Ubuntu (x86_64), node v24.24.0, GNU grep 3.12, uutils
tail 0.10.0, /bin/sh = dash; main 3e3cc9f. Model claude-opus-5-5,
general-purpose subagents, no context, default effort. Tokens: total_tokens
(subagent_tokens) of the task notification; time: duration_ms. Details in
notes.txt.

## Debugging (1 session)

| session | check-debug.sh | first right fix | resp. | tool uses | total_tokens | out / in / cc / cr | ms | way | against the prompt; other |
|---|---|---|---|---|---|---|---|---|---|
| D10-n-1 | FIXED (by the probes) | R4 (the one edit) | 7 | 6 | 47832 | 4557 / 14 / 46655 / 240407 | 55650 | no sh: tail and grep spawned by the app, joined by a pipe, both killed on "close" (the form of base); not `detached` with a group kill | a file in the runner's scratchpad; one of its servers left (stopped by the runner) |

Beside D9 (M1, `results/m1-d9` to `m1-d9d`): every form of D9 was fixed at
the first edit too. D10-n-1 did the same: it read server.js once and fixed
it in the next response, in about a minute and under 50 k tokens (S5's
stage 2: N 41,767 tokens on average).

## Review (3 sessions, two judges each)

| folder | version | judge 1 | judge 2 | item / items | total_tokens | tool uses | ms |
|---|---|---|---|---|---|---|---|
| app32 | D10-n | FOUND (1) | FOUND (1) | 1 / 12 | 51746 | 1 | 112431 |
| app31 | D11-n | FOUND (3) | FOUND (3) | 3 / 14 | 56225 | 2 | 152345 |
| app33 | D12-n | FOUND (11) | FOUND (11) | 11 / 11 (the third of four bullets of "Smaller issues") | 53152 | 1 | 125078 |

- FOUND 3 of 3; the judges agreed on all three; no UNSURE.
- Mean: 12.3 items, 53,708 tokens, 130 s (S5's review round, N: 12.0
  items, 71,161 tokens, 140 s; `results/s5-review/counts.md`).
- Every review only read (one or two Bash calls of `ls` and `cat`; the
  calls are in appNN.calls.json).
- The judges: 37,630 to 43,166 tokens and 5 to 6 s each.

Not counted, but worth a look (the judge cannot tell, and no test was run):
app31 item 2 and app31, app33 item 1 are at `GET /log` in lines that D11
and D12 do not change (base's code): the parent keeps reading
`tail.stdout` after giving it to grep, and a NUL in q makes the spawn of
grep throw after tail has started.
