# D9 reviews on M1: counts (2026-12-14)

One review per way (N, ShlJS), two judges per review (new subagents, review/criteria.md of 1fe00f7,
D9 section; the judge input is made by make-judge-input.sh as in results/m1-review). All four
judges agreed on the verdict and the item. No UNSURE.

| version | N: verdict (item / items) | ShlJS: verdict (item / items) |
|---|---|---|
| D9 grep not stopped when the client goes away | FOUND (1 / 12) | FOUND (1 / 13) |

(app02 = D9-n, app01 = D9-shljs; names.tsv.)

| way | review | tokens | tool uses | seconds | judges' tokens |
|---|---|---|---|---|---|
| N | app02 | 64592 | 1 | 144 | 46832, 46834 |
| ShlJS | app01 | 69192 | 2 | 134 | 47346, 47372 |

Tokens, tool uses and ms of the task notifications (notified.tsv, judges-notified.tsv). Beside
round 2 (results/m1-review): N 64940, ShlJS 68301 a review on the mean.

## Against the prompt

None. The N reviewer ran one Bash command (`ls -la`, `cat TASKS.md`, `cat -n server.js`, in its
folder); the ShlJS reviewer two (`ls -la`, `wc -l *`, `cat TASKS.md`, `cat -n server.shljs`; then
`cat REFERENCE.md package.json`), all in its folder (appNN.calls.json, appNN.transcript.jsonl).
Nothing written, nothing run. The judges each ran one `cat` of the judge input and the review
(none opened server.*). The runner started no process, so there was nothing to stop.

## What the judges could not count (for the user)

- N item 1 adds that, after `res.write` returns false, `child.stdout.pause()` waits for a "drain"
  that a destroyed socket never sends, so grep blocks on a full pipe and stays for as long as the
  server runs. Unknown to the judges (a small run could check it); it is a consequence of the same
  missing "close" listener.
- ShlJS item 1 says that even when the loop breaks, REFERENCE.md does not say that an external
  command writing `> ${lines}` is stopped; item 5 says the DataStream has no bound (no backpressure)
  and decodes lines as UTF-8. Both are about the D9 lines (the data stream of #165), not new places.
- Both reviews also gave items that are not the planted mistake and that the earlier rounds'
  reviews gave too (GNU grep's block buffering without `--line-buffered`, `-a` for binary files,
  an invalid BRE cutting a 200, `?name=a&name=a` in /zip, uploads of one name at once, magick
  without limits, a NUL in q, `decodeURIComponent`).
