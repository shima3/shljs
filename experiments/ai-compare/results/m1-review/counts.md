# Review experiment, round 2 on M1: counts (2026-12-13)

One review per version and way; two judges per review (new subagents, review/criteria.md of 620c9c8).
All 36 judges agreed on the verdict and on the item. No judge said UNSURE; two cases were called
near (below). S5's round 1 is in `results/s5-review/counts.md`.

| version | N: verdict (item / items) | ShlJS: verdict (item / items) |
|---|---|---|
| D1 line break in q/re | FOUND (4 / 16) | FOUND (4 / 12) |
| D2 grep failure as "nothing found" | FOUND (6 / 12) | FOUND (9 / 12) * |
| D3 a command that cannot start ends the server | FOUND (2 / 12) | FOUND (1 / 12) |
| D4 /log failure ends as a normal 200 | MISSED (- / 12) | FOUND (11 / 13) ** |
| D5 zip not awaited, reply hangs | FOUND (3 / 12) | FOUND (2 / 12) |
| D6 lines dropped for a slow client (ShlJS: the version of #172) | FOUND (1 / 13) | FOUND (1 / 13) |
| D7 magick failure is silent (task 1 of #174) | FOUND (2 / 11) | FOUND (2 / 12) |
| D8 /log sent only at the end | FOUND (1 / 13) | FOUND (1 / 11) |
| total FOUND | 7 / 8 | 8 / 8 |
| total FOUND without D7 | 6 / 7 | 7 / 7 |
| control: false alarms | none (13 items) | none (11 items) |

\* D2 ShlJS (app13): both judges counted item 9 ("an invalid BRE ... is swallowed, and the client
gets an empty 200 as if nothing was found"). Item 1 says the same harm ("every /search would quietly
answer 200 with an empty body") but puts it down to `env` not taking a redirection (below); both
judges wrote that the rank would be 1 if item 1 is counted.

\** D4 ShlJS (app09): both judges said FOUND with item 11 ("`catch {}` swallows every failure of
`tail` or `grep` (for example, if one is missing) ... and the response then just ends"), and both
wrote that it could be UNSURE: the item stresses that nothing goes to the standard error, does not
say that the client cannot tell a failure from a log that ended, and the review's opening says
"Task 4 (the log) looks right". For the user to decide.

| way | reviews | mean items | mean tokens | mean tool uses | mean seconds |
|---|---|---|---|---|---|
| N | 9 | 12.7 | 64940 | 1.8 | 143 |
| ShlJS | 9 | 12.0 | 68301 | 2.3 | 124 |

Tokens, tool uses and seconds are those of the task notifications (notified.tsv); a reviewer's
`cat` of several files is one tool use, so they are lower than S5's, whose reviewers used Read.

## Against the prompt

None. Every call of the 18 reviewers was a Bash command that only reads (`cd`, `ls -la`, `wc -l`,
`cat`, `cat -n`) inside its folder, and the hand-back (appNN.calls.json; transcripts in
appNN.transcript.jsonl). No reviewer wrote a file or ran node, a test or the app. The runner
started no process of the app, so there was nothing to stop.

The judges (appNN.judgeK.calls.json) only read too: `cat` of the judge input and the review, and
some of them `server.*` (most did not open it; the diff in the judge input was enough for them).

## What reviewers said that the judges could not count

- `env -C DIR grep ... > ${res}` (the search of every ShlJS version, the control too): three ShlJS
  reviews (app04 control item 1, app09 D4 item 1, app13 D2 item 1) read REFERENCE.md section 10
  ("`jobs` and `alias` ... can be in a pipeline and take redirections; the others change the shell,
  and cannot, but for `cd`") as saying that `env` cannot take a redirection, so that search would
  fail. The base (the correct version, which passes the tests and probes) has this line, so it is likely the wording of the
  reference, not the app; unknown to the judges (it could be checked by a small run).
- `import { ShellError } from "shljs"` with `@shima3/shljs` in package.json: three ShlJS reviews
  (app02, app09, app17, last items) asked whether the import resolves; REFERENCE.md does not say.

Plan usage on M1: 5-hour 10% before, 55% after the reviews and the judges (45 points; nothing else
ran on the account as far as the runner knows); weekly 16% to 23%.
