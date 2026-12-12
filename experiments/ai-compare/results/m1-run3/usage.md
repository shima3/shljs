# M1, run 3: usage

The account's plan: Team. The numbers are the weekly limit "all models"
(and the 5-hour limit) that the Claude desktop app reports, read by this
session on 2026-12-08. The app gave the reset of the week as 2026-12-08
16:00 UTC.

| When | Weekly, all models | 5-hour |
|---|---|---|
| Before the first trial (shljs-t1), 08:05 UTC | 77 % | 22 % |
| After the first trial | not read | not read |
| At the end (after shljs-t3), 09:18 UTC | 79 % | 34 % |

Machine: M1, macOS 26.5.2 on Apple silicon, Claude Code in the desktop
app. The numbers include the coordinating session itself (making the
trials, running `run-hidden.sh`, writing this folder), the session that
started it, and anything other machines and sessions did on the account
in that hour and more; other work may have run meanwhile, so the 2 % is an
upper bound. The three trials took 231,955 tokens of the subagents (the
sum of the three `*.agent.json`; run 2's ShlJS trials: 241,840).
