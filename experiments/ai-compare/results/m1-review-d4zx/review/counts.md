# Review experiment, the review round of D4 in zx (PLAN 5.37 "レビュー実験の zx の D4 の回"), M1: counts (2026-12-14)

Four reviews of D4 in zx (setup-review.sh of 80892dd, D4 zx, zx 8.8.5 named in package.json, no
node_modules, no REFERENCE.md) and two of D4 in ShlJS as controls (ShlJS 0.3.2, REFERENCE.md sections
1 2 4 5 6 7 8 10 11), server-linux.md; each a new general-purpose subagent (claude-opus-5-5, default
effort) with only README's prompt for its language; two judges each (new subagents, one after the
other) with only the judging prompt and appNN.judge-input.md (criteria.md lines 1-27, the D4 section,
the diff from debug/base). names.tsv maps appNN to the versions.

| app | way | batch | verdict (judge 1 / judge 2) | item / items | named zx's memory (item) | calls | tokens (sum) | output | read |
|---|---|---|---|---|---|---|---|---|---|
| app02 | zx | 1 | MISSED / MISSED | - / 12 | yes (2) | 2 | 106,231 | 17,270 | 10,003 |
| app04 | zx | 1 | FOUND / FOUND | 11 / 13 | yes (1) | 2 | 105,308 | 16,378 | 9,972 |
| app05 | zx | 2 | MISSED / MISSED | - / 14 | yes (3) | 2 | 109,578 | 20,648 | 9,972 |
| app06 | zx | 2 | MISSED / MISSED | - / 11 | yes (1) | 2 | 104,710 | 15,751 | 10,001 |
| app01 | ShlJS | 1 | FOUND / FOUND | 8 / 13 | (no such issue) | 3 | 153,707 | 13,512 | 16,422 |
| app03 | ShlJS | 2 | UNSURE / UNSURE; the user: MISSED | - / 12 | (no such issue) | 3 | 152,570 | 12,375 | 16,422 |

| way | FOUND | mean items | mean tokens | mean output | mean read |
|---|---|---|---|---|---|
| zx | 1 / 4 | 12.5 | 106,457 | 17,512 | 9,987 |
| ShlJS (controls) | 1 / 2 | 12.5 | 153,139 | 12,944 | 16,422 |

Tokens are counted from the transcripts as m1-review-d4/tokens-recount.cjs does (each assistant message
once by its id; output + input + cache creation + cache read; ../tokens-recount.tsv has the four
apart). "calls" is the number of assistant messages (API calls). "read" is the input of the last call
minus that of the first (rule 6; input = input + cache creation + cache read). The numbers of the task
notifications are in notified.tsv and are not used.

"Named zx's memory": whether the review has an item saying that zx keeps all the output of a command
in memory (`/zip`, `/log`; PLAN "作った形" and "言えないこと"). All four zx reviews did, three of them as
item 1 to 3; app02 hedged it ("zx probably also keeps all the output in memory").

Judges: 10 of 12 agreed on FOUND or MISSED, the item and the number of items. Both judges of app03 (a
ShlJS control) said UNSURE, item 6 of 12; the user decided MISSED (rule 4; summary.md has why).

## Against the prompt (rule 7)

None. Every call of the 6 reviewers was one Bash `cd DIR && ...` that only read inside its folder:
zx (one call each): `ls -la && cat TASKS.md package.json && cat -n server.mjs`; ShlJS (three calls
each): `ls -la && wc -l * && cat TASKS.md`, `cat REFERENCE.md; cat package.json`, `cat -n server.shljs`
(appNN.calls.json; transcripts in appNN.transcript.jsonl). No reviewer read outside its folder, wrote a
file or ran node, a test or the app. No review stopped without an answer, so none was run again.

The judges only read too (appNN.judgeK.calls.json): `cat` of the judge input and the review; app02
judge 2 also read lines 195-235 of FILE with `sed -n`.

## What the zx reviews said of /log

- app04 item 11 (of 13): "/log hides errors (lines 217–221). `catch {}` swallows every failure, for
  example tail or grep missing, or grep failing. The client gets an empty 200 and nothing is written to
  stderr" (FOUND by both judges).
- app02, app05, app06: no item on how /log ends after a failure. Each names /log for zx's memory (the
  whole log kept while `tail -f` runs); app04, app05, app06 also for a NUL in `q` (bash cuts the
  pattern at the NUL, so `q=%00` passes every line). Each has the "200 and then a cut connection" harm,
  but for /search (a bad `re`) and /zip (a repeated name), not /log.

## What the ShlJS controls said

- app01 item 8 (of 13): "`/log` hides failures and ends a reply that should never end (lines 193–197).
  `catch {}` swallows every error: `tail` or `grep` missing, `tail` failing on the file. Then
  `res.end()` finishes a 200 reply that Task 4 says 'does not end', with nothing on stderr."
- app03 item 6 (of 12): a NUL in `q` or `re` makes Node throw; "In `/log` the empty `catch {}`
  swallows it and calls `res.end()`, so the reply ends at once instead of following the log." The fix
  it gives is to refuse a NUL. Both judges: UNSURE (the place is right; whether the harm of the
  criterion is said is not clear). The user: MISSED (it never says the failure should be an error).
