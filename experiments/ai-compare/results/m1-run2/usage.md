# M1, run 2: usage

The account's plan: Team. The numbers are the weekly limit "all models"
(and the 5-hour limit) that the Claude desktop app reports, read by this
session on 2026-12-08 (UTC 00:41 to 00:54). The app gave the reset of the
week as 2026-12-08 16:00 UTC.

| When | Weekly, all models | 5-hour |
|---|---|---|
| Before the first trial (n-t1) | 68 % | 12 % |
| After the first trial (n-t1) | 68 % | 12 % |
| At the end (after shljs-t3) | 70 % | 24 % |

Machine: M1, macOS 26.5.2 on Apple silicon, Claude Code in the desktop
app. The numbers include the coordinating session itself (checking the
machine, running `run-hidden.sh`, writing this folder) and the session
that started it, and anything other machines did on the account meanwhile;
no other work was known to be running. The whole run (six trials) took
about 2 % of the week, as S5's run 1 did, and 414,918 tokens of the
subagents (the sum of the six `*.agent.json`; S5: 345,474).
