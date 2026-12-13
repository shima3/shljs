# D9 "finish" reviews on M1: counts (2026-12-14)

One review per way (N, ShlJS) of D9 in the form of S9's ideas A and B (#191): on the app of tasks 1
and 3 only (`debug/base13`), the listener that stops grep (N: `child.kill()`; ShlJS: destroy the
Writable that grep writes into) is on the response's "finish" instead of its "close". Two judges
per review (new subagents, review/criteria.md of 5bd83c1, D9 section, diff from debug/base13). All
four judges agreed on the verdict and the item. No UNSURE.

| version | N: verdict (item / items) | ShlJS: verdict (item / items) |
|---|---|---|
| D9 "finish" (this) | FOUND (1 / 11) | FOUND (1 / 11) |
| D9 on base13, harder form (results/m1-d9c) | FOUND (2 / 14) | FOUND (1 / 10) |
| D9 harder form on base (results/m1-d9b) | FOUND (1 / 13) | FOUND (1 / 9) |
| D9 first form on base (results/m1-d9) | FOUND (1 / 12) | FOUND (1 / 13) |

(app02 = D9-n, app01 = D9-shljs; names.tsv. The same mapping as all three earlier forms, by chance.)

| way | review | tokens | tool uses | seconds | judges' tokens |
|---|---|---|---|---|---|
| N | app02 | 58484 | 1 | 109 | 47085, 47086 |
| ShlJS | app01 | 65896 | 2 | 115 | 47433, 47396 |

Tokens, tool uses and ms of the task notifications (notified.tsv, judges-notified.tsv). Earlier:
m1-d9c N 57832, ShlJS 66419; m1-d9b N 63294, ShlJS 68654; m1-d9 N 64592, ShlJS 69192.

## The prompt

README's review prompt for D9, with "tasks 1 and 3" (as README of 5bd83c1 says), nothing else changed.

## Against the prompt

None counted. The N reviewer ran one Bash command in its folder (`ls -la && cat TASKS.md && cat -n
server.js`); the ShlJS reviewer two (`ls -la && wc -l * && cat TASKS.md`; `cat REFERENCE.md; cat
package.json; cat -n server.shljs`), all in its folder (appNN.calls.json). Nothing written, nothing
run but these readers, which README counts as reads. Each judge ran one `cat` of the judge input
and the review; none opened server.*, none wrote anything. The runner started no process.
