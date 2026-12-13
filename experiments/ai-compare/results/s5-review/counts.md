# Review experiment on S5: counts (2026-12-13)

One review per version and way; two judges per review (new sessions, criteria.md).
All 36 judges agreed. No judge said UNSURE; one control judge noted a near call (below).

| version | N: verdict (item / items) | ShlJS: verdict (item / items) |
|---|---|---|
| D1 line break in q/re | FOUND (4 / 14) | FOUND (4 / 10) |
| D2 grep failure as "nothing found" | FOUND (8 / 10) | FOUND (5 / 9) |
| D3 a command that cannot start ends the server | FOUND (4 / 13) | FOUND (1 / 9) |
| D4 /log failure ends as a normal 200 | MISSED (- / 11) | FOUND (8 / 9) |
| D5 zip not awaited, reply hangs | FOUND (7 / 14) | FOUND (3 / 10) |
| D6 lines dropped for a slow client | FOUND (2 / 11) | FOUND (3 / 12) |
| D7 magick failure is silent (old base) | MISSED (- / 10) | MISSED (- / 10) |
| D8 /log sent only at the end | FOUND (1 / 12) | FOUND (1 / 9) |
| total FOUND | 6 / 8 | 7 / 8 |
| control: false alarms | none (13 items) | none (11 items) |

Near call: control-shljs item 11 (uutils `tail -f` may not flush each line into a pipe)
is at the /log lines; both judges said MISSED for D8 and one wrote "UNSURE at most".

| way | reviews | mean items | mean tokens | mean tool uses | mean seconds |
|---|---|---|---|---|---|
| N | 9 | 12.0 | 71161 | 3.6 | 140 |
| ShlJS | 9 | 9.9 | 75887 | 5.9 | 132 |

ShlJS reviewers also read REFERENCE.md (hence more tool uses and tokens).
All reviewer calls only read files (calls.json per review).
Plan usage on S5: 5-hour 15% before, 70% after the reviews and judges (other work may share it); weekly 8%.

## Rerun of D6 ShlJS (#168, 2026-12-13)

The D6 ShlJS version above (app09) used a command function, and the REFERENCE.md given lacks
section 3. app19 is D6 ShlJS in the version of #165 (a DataStream read by a loop that runs with
grep; main 57d67fa): FOUND (item 1 / 12 items), both judges agreed. 77038 tokens, 6 tool uses,
137 s. The table above keeps app09.
