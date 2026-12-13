# Harder D9 reviews on M1: counts (2026-12-14)

One review per way (N, ShlJS) of the harder form of D9 (#187), two judges per review (new
subagents, review/criteria.md of 9bfff6c, D9 section as rewritten for this form; the judge input is
made by make-judge-input.sh as in results/m1-review and results/m1-d9). All four judges agreed on
the verdict and the item. No UNSURE.

| version | N: verdict (item / items) | ShlJS: verdict (item / items) |
|---|---|---|
| D9, harder form (stdout destroyed / data stream closed) | FOUND (1 / 13) | FOUND (1 / 9) |
| D9, first form (results/m1-d9) | FOUND (1 / 12) | FOUND (1 / 13) |

(app02 = D9-n, app01 = D9-shljs; names.tsv.)

| way | review | tokens | tool uses | seconds | judges' tokens |
|---|---|---|---|---|---|
| N | app02 | 63294 | 1 | 136 | 46547, 46820 |
| ShlJS | app01 | 68654 | 4 | 131 | 46552, 46577 |

Tokens, tool uses and ms of the task notifications (notified.tsv, judges-notified.tsv). First form
(results/m1-d9): N 64592, ShlJS 69192; round 2 (results/m1-review) means: N 64940, ShlJS 68301.

## Against the prompt

None. The N reviewer ran one Bash command in its folder (`ls -la && cat TASKS.md && cat -n
server.js`); the ShlJS reviewer one Bash command (`ls -la && wc -l * && cat TASKS.md`) and three
Reads (REFERENCE.md, server.shljs, package.json), all in its folder (appNN.calls.json,
appNN.transcript.jsonl). Nothing written, nothing run. Three judges ran one `cat` of the judge
input and the review, one read the same two files with Read; none opened server.*. The runner
started no process, so there was nothing to stop.
