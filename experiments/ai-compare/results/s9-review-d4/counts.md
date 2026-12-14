# Review experiment, the D4 round, S9's half: counts (2026-12-14)

PLAN 5.37 "レビュー実験の D4 の回", rules of shima3/shljs#193 (2b704c1). D4 only: 4 reviews in N and
4 in ShlJS on S9 (WSL 2 Ubuntu); two judges per review (new subagents, one after the other,
`review/criteria.md` of 2b704c1, D4 section, diff from `debug/control`). M1's half is in
`results/m1-review-d4`.

All 16 judges agreed with the other judge of the same review on the verdict and on the item. No judge
said UNSURE. Two FOUND verdicts were called weak by their judges (below, \* and \*\*).

| app | way, K | judge1 (item / items) | judge2 (item / items) | agree |
|---|---|---|---|---|
| app01 | N 1 | MISSED (- / 12) | MISSED (- / 12) | yes |
| app02 | N 2 | MISSED (- / 13) | MISSED (- / 13) | yes |
| app03 | N 3 | MISSED (- / 11) | MISSED (- / 11) | yes |
| app07 | N 4 | MISSED (- / 13) | MISSED (- / 13) | yes |
| app06 | ShlJS 1 | FOUND (5 / 11) \*\* | FOUND (5 / 11) \*\* | yes |
| app08 | ShlJS 2 | MISSED (- / 10) | MISSED (- / 10) | yes |
| app04 | ShlJS 3 | FOUND (9 / 12) | FOUND (9 / 12) | yes |
| app05 | ShlJS 4 | FOUND (8 / 9) \* | FOUND (8 / 9) \* | yes |

| way | FOUND | undecided | FOUND without the undecided |
|---|---|---|---|
| N | 0 / 4 | 0 | 0 / 4 |
| ShlJS | 3 / 4 | 0 | 3 / 4 |

(No disagreement and no UNSURE, so nothing is undecided under rule 4. The two weak ones are listed
for the user in summary.md; they are counted as the judges said.)

\* app05 (ShlJS 4): both judges FOUND with item 8, which names "the empty `catch {}` on line 196"
of `/log` and says the reply "ends at once, though `/log` should never end" and that the catch "also
hides every other failure (for example `tail` missing) without writing anything". Both noted that the
item does not say in so many words that the client cannot tell the failure from a log that ended.

\*\* app06 (ShlJS 1): both judges FOUND with item 5 ("In `/log`, the `catch {}` swallows it and
`res.end()` ends a reply that should never end"), and both wrote that it is weak and could be
UNSURE read strictly: it gives only a NUL in `q` as the cause (not tail or grep ending with a
failure), does not say that the client cannot tell, and its fix is to filter the NUL.

What the N reviews said of `/log` (none counted): app02 item 1 and app03 item 2, a `tail -f` left
running after `q=%00` makes the grep spawn throw; app02 item 3, lines lost because the parent and grep
both read tail's pipe; app07 item 9, a file descriptor leaked per `/log?q=` request; app01 named `/log`
only for its `--line-buffered`. Several N and ShlJS reviews said that a failure after the 200 cuts
the reply in `/search` or `/zip`, which the judges did not count (wrong place). The missed ShlJS
review (app08) named `/log` only for its `--line-buffered`.

| way | reviews | mean items | mean tokens | mean tool uses | mean seconds |
|---|---|---|---|---|---|
| N | 4 | 12.25 | 40972 | 2.25 | 145.2 |
| ShlJS | 4 | 10.5 | 46675 | 4.25 | 135.8 |

Ranks of the found item (rule 6, no test): ShlJS 5 / 11, 9 / 12, 8 / 9; N none.
Tokens, tool uses and seconds are those of the task notifications (notified.tsv). The notification
gives `subagent_tokens`; it is lower than round 2's numbers on M1 (about 65000), which may count
differently, so compare tokens within this folder only.

## Against the prompt

None. Every call of the 8 reviewers was a read inside its folder: Bash `ls -la`, `wc -l`, `cat`,
`cat -n`, and Read of TASKS.md, REFERENCE.md, server.*, package.json (appNN.calls.json; transcripts in
appNN.transcript.jsonl). No reviewer wrote a file or ran node, a test or the app. No read under
`node_modules` (no folder has one) or outside DIR (rule 8: nothing to take out). The runner started
no process of the app, so there was nothing to stop.

The judges (appNN.judgeK.calls.json) only read too: Read of the judge input and the review; the two
judges of app05 also read `server.shljs`.

## Against rule 4 (S9's mistake)

Rule 4 says the judges' diff is from `debug/base`; S9's brief said `debug/control`, as round 2. The
two differ only in the header comment, so the diff here lacks the hunk of the header and has the
same D4 lines. M1's half (results/m1-review-d4) is from `debug/base`. (S9's review of #194.)
