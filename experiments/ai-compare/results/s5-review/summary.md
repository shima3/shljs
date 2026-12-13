# Review experiment on S5: summary (2026-12-13)

- 18 reviews (D1-D8 and control, N and ShlJS), read only, with the Linux server note in TASKS.md.
  The folders were made in WSL 2 (Ubuntu 26.04) by setup-review.sh, hence the "os" of the records;
  the reviewers and judges were subagents of Claude Code on Windows (S5), which read the folders there.
- FOUND: N 6 of 8, ShlJS 7 of 8. The only difference is D4 (/log failure ending as a normal 200):
  the N review spoke of /log (lines lost between tail and grep, tail buffering) but not of the failure;
  the ShlJS review named the `catch {}` that swallows tail/grep failures.
- Both missed D7 (a magick failure that leaves no trace); both reviews talked about magick only as a
  security and resource risk.
- Controls: no false alarm in either way.
- ShlJS reviews were shorter (9.9 items against 12.0). The planted mistake came earlier in the ShlJS list in D2, D3 and D5,
  earlier in the N list in D6, and at the same place in D1 and D8.
- One review per cell: a difference of one version is within what chance can make. Repeating each cell
  (or another machine) would be needed before drawing a conclusion.
- Note: REFERENCE.md given to the ShlJS reviewers lacks section 3 (command functions), which D6 ShlJS uses
  (noted by the D6-shljs review).

The near call in control-shljs (counts.md): MISSED (M1's review of #164: not the harm of D8).
D7: the task does not say what happens when magick cannot start, so its miss is weak evidence (PLAN 5.37).

Rerun (#168): D6 ShlJS in the version of #165, without a command function (app19): FOUND,
item 1 of 12; both judges agreed. ShlJS stays 7 of 8.
