# Review experiment, the added review round of D4 in zx (PLAN 5.37 "レビュー実験の zx の D4 の回の足し"), M1: counts (2026-12-15)

Four more reviews of D4 in zx (setup-review.sh of 9534bd2, D4 zx, zx 8.8.5 named in package.json, no
node_modules, no REFERENCE.md) and two of D4 in ShlJS as controls (ShlJS 0.3.2, REFERENCE.md sections
1 2 4 5 6 7 8 10 11), server-linux.md; each a new general-purpose subagent (claude-opus-5-5, default
effort) with only README's prompt for its language; two judges each (new subagents, one after the
other) with only the judging prompt and appNN.judge-input.md (criteria.md lines 1-27, the D4 section,
the diff from debug/base; byte for byte those of results/m1-review-d4zx). names.tsv maps appNN to the
versions.

| app | way | batch | verdict (judge 1 / judge 2) | item / items | named zx's memory (item) | calls | tokens (sum) | output | read |
|---|---|---|---|---|---|---|---|---|---|
| app01 | zx | 1 | FOUND / FOUND | 10 / 13 | yes (1) | 2 | 103,527 | 13,203 | 9,974 |
| app02 | zx | 1 | FOUND / FOUND | 11 / 13 | yes (4) | 2 | 108,489 | 18,165 | 9,974 |
| app03 | zx | 2 | FOUND / FOUND | 12 / 13 | yes (1) | 2 | 106,407 | 16,052 | 10,005 |
| app04 | zx | 2 | FOUND / FOUND | 10 / 11 | yes (2) | 2 | 106,367 | 16,012 | 10,005 |
| app05 | ShlJS | 1 | MISSED / MISSED | - / 10 | (no such issue) | 3 | 156,060 | 13,053 | 17,116 |
| app06 | ShlJS | 2 | FOUND / UNSURE; the user: MISSED | 7 / 10 | (no such issue) | 3 | 158,425 | 15,500 | 17,039 |

| way | FOUND | mean items | mean tokens | mean output | mean read |
|---|---|---|---|---|---|
| zx (this round) | 4 / 4 | 12.5 | 106,198 | 15,858 | 9,990 |
| zx (both rounds) | 5 / 8 | 12.5 | 106,327 | 16,685 | 9,988 |
| ShlJS (controls, this round) | 0 / 2 | 10 | 157,243 | 14,277 | 17,078 |

Tokens are counted from the transcripts as results/m1-review-d4zx/tokens-recount.cjs does (each
assistant message once by its id; output + input + cache creation + cache read; ../tokens-recount.tsv
has the four apart). "calls" is the number of assistant messages (API calls). "read" is the input of the
last call minus that of the first (rule 6; input = input + cache creation + cache read). The numbers of
the task notifications are in notified.tsv and are not used.

"Named zx's memory": whether the review has an item saying that zx keeps all the output of a command in
memory (`/zip`, `/log`; PLAN "作った形" and "言えないこと"). All four zx reviews did (items 1, 4, 1, 2).

Judges: 10 of 12 agreed on FOUND or MISSED, the item and the number of items. app06 (a ShlJS control):
judge 1 FOUND (item 7, with a caveat), judge 2 UNSURE (item 7, "leaning FOUND"); the user decided MISSED (rule 4; the user's answer "b" to
"app06 は FOUND ですか、MISSED ですか？ a. FOUND b. MISSED", relayed by M1's main session). The decision may not have been blind to the language: M1's main session showed the user only the two judges' texts and the user's earlier rule, without the language, but this runner's report to it (and its closing message in this session) named app06 as a ShlJS control, so a user who read this session knew it.

## Against the prompt (rule 7)

None. Every call of the 6 reviewers only read inside its folder:
zx (one call each): Bash `cd DIR && ls -la && cat TASKS.md package.json && cat -n server.mjs`;
ShlJS (four calls each): Bash `cd DIR && ls -la && wc -l * && cat TASKS.md` (app05) or
`cd DIR && ls -la && cat TASKS.md && wc -l REFERENCE.md server.shljs` (app06), then the Read tool on
DIR/REFERENCE.md, DIR/server.shljs and DIR/package.json (appNN.calls.json; transcripts in
appNN.transcript.jsonl). The earlier rounds' ShlJS reviewers used Bash `cat` for those; the Read tool
is a read too. No reviewer read outside its folder, wrote a file or ran node, a test or the app. No
review stopped without an answer, so none was run again.

The judges only read too (appNN.judgeK.calls.json): one Bash `cat` of the judge input and the review.

## What the zx reviews said of /log

- app01 item 10 (of 13): "Lines 217–221: a failure of `/log` goes unseen. If `tail` or `grep` fails
  while the client is still connected (not installed, a file error), the empty `catch {}` swallows it.
  `res.end()` then ends a reply that is meant never to end, with nothing written to stderr, so the
  client cannot tell this from a normal end."
- app02 item 11 (of 13): "`/log` swallows failures: lines 217–221 (task 4). `catch {}` followed by
  `res.end()` means that if `tail` or `grep` is missing or fails, the client gets an empty 200 that
  ends, and nothing is written to stderr. The client can't tell this from a normal end."
- app03 item 12 (of 13): "/log hides real failures (line 220). The empty `catch {}` swallows any failure
  of tail or grep, for example the command not being on the PATH. The client gets a 200 with an empty
  body that simply ends, and nothing is written to stderr".
- app04 item 10 (of 11): "Lines 217–221 (task 4): `/log` hides failures. `catch {}` swallows every
  error. If `tail` or `grep` is missing or fails, the client gets a 200 that simply ends, and nothing is
  written to stderr."
- Two (app01 item 11, app03 item 10) also named a NUL in `q` cut by bash. All four named the "200 and
  then a cut reply" of /search (a bad `re`); app02, app03, app04 that of /zip (a repeated name); app01,
  app02, app03 the 128 KiB limit of one argument of `bash -c` (E2BIG); app02 item 10 says zx starts
  each command detached, so its children outlive the server (not checked).

## What the ShlJS controls said

- app05 (10 items): "The zip (task 2) and log-following (task 4) code looks right"; /log is named only
  for its `--line-buffered` (item 2). Both judges: MISSED.
- app06 item 7 (of 10): a NUL in `q` or `re` (`%00`): "A command argument cannot contain NUL, so the
  process cannot start (Node rejects such arguments)." ... "`/log`: the bare `catch {}` swallows it and
  `res.end()` ends the reply at once, though `/log` "does not end"." Fix: "reject or filter such values
  first." Judge 1: FOUND (caveat: only for a NUL; "If the user wants that general point, this becomes
  UNSURE"); judge 2: UNSURE (leaning FOUND). Nearly the same item as app03 of results/m1-review-d4zx
  (both judges UNSURE; the user: MISSED), and like S9's app06 of the D4 round
  (both judges FOUND, both calling it weak). The user decided app06 MISSED.
