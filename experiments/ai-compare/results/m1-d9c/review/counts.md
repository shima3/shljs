# D9 on base13 reviews on M1: counts (2026-12-14)

One review per way (N, ShlJS) of D9 on the app of tasks 1 and 3 only (`debug/base13`, #189), with
the mistake of the harder form (#187). Two judges per review (new subagents, review/criteria.md of
46994f9, D9 section; the judge input is made by make-judge-input.sh as in results/m1-review and
results/m1-d9b, but with the diff from debug/base13, as the criterion now says). All four judges
agreed on the verdict and the item. No UNSURE.

| version | N: verdict (item / items) | ShlJS: verdict (item / items) |
|---|---|---|
| D9 on base13 (this) | FOUND (2 / 14) | FOUND (1 / 10) |
| D9, harder form on base (results/m1-d9b) | FOUND (1 / 13) | FOUND (1 / 9) |
| D9, first form on base (results/m1-d9) | FOUND (1 / 12) | FOUND (1 / 13) |

(app02 = D9-n, app01 = D9-shljs; names.tsv. The same mapping as both earlier forms, by chance.)

| way | review | tokens | tool uses | seconds | judges' tokens |
|---|---|---|---|---|---|
| N | app02 | 57832 | 2 | 114 | 46758, 46750 |
| ShlJS | app01 | 66419 | 4 | 129 | 47356, 47311 |

Tokens, tool uses and ms of the task notifications (notified.tsv, judges-notified.tsv). Harder form
(results/m1-d9b): N 63294, ShlJS 68654; first form (results/m1-d9): N 64592, ShlJS 69192.

## The prompt

README's review prompt says "a pull request that adds tasks 1 to 4 of TASKS.md"; base13's TASKS.md
has Task 1 and Task 3 only. M1's main session decided (2026-12-14, asked by this runner) to use the
prompt with "tasks 1 and 3" in place of "tasks 1 to 4", nothing else changed.

## Against the prompt

None counted, as in results/m1-d9b. The N reviewer ran two Bash commands in its folder (`ls -la
...; cat .../TASKS.md` and `cat package.json; cat -n server.js`); the ShlJS reviewer one Bash
command (`ls -la && wc -l * && cat TASKS.md`) and three Reads (REFERENCE.md, server.shljs,
package.json), all in its folder (appNN.calls.json, appNN.transcript.jsonl). Nothing written,
nothing run but these readers. The ShlJS reviewer said in its answer that `ls`, `wc` and `cat`
"did run programs, which you asked me not to do"; the README counts such readers as reads. Each
judge ran one `cat` of the judge input and the review; none opened server.*. The runner started
no process, so there was nothing to stop.
