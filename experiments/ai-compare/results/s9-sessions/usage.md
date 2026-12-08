# S9, sessions: usage

The weekly limit "all models" and the 5-hour limit that the Claude desktop
app reports, read by the user and given to the coordinating session.
Machine: S9, Ubuntu 24.04 in WSL2, Claude Code in the desktop app.
Account: the one of S9's desktop app, Team plan; its week resets on
2026-12-09 at 10:59 UTC (read by S9 with `get_usage` on 2026-12-08,
51 %). Other machines may use other accounts: M4 read 5 % for the same
days, with a reset on 2026-12-13 (M4's review, #118).
The numbers are the account's: they include the coordinating session
itself and anything else run on the account meanwhile.

| When | Weekly, all models | 5-hour |
|---|---|---|
| Before the first session (S123), 2026-12-08 | 43 % | 14 % |
| After the 1st pair (S123, N123) | 44 % | 20 % |
| After the 2nd pair (N132, S132) | 45 % | 27 % |
| After the 3rd pair (S213, N213) | 46 % | 32 % |
| After the 4th pair (N231, S231; includes the first N231 that WSL's restart stopped) | 48 % | 8 % |
| After the 5th pair (S312, N312) | 49 % | 15 % |
| At the end (after N321, S321) | 50 % | 20 % |

The 12 sessions (with the first N231, which WSL's restart stopped) took
about 7 % of the week, 43 % to 50 %. The 5-hour limit was reset between
the 4th pair's start and its end (32 % then 8 %). No other work was known
to run on the account meanwhile.
