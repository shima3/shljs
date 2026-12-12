# Usage (get_usage, read by S5's desktop app session; the same account as WSL's claude, Team plan)

The WSL runner does not read the usage (README, #144). S5's desktop session reads it before the run is asked for and after it ends.

| when | 5-hour | weekly | note |
|---|---|---|---|
| before the run (2026-12-11, read 02:57Z, after #148 merged) | 50 % (resets 2026-12-11T04:50Z) | 47 % (resets 2026-12-13T00:00Z) | under 70 % (60 % if M4's round 4 runs at the same time) and 80 %: may start |
| after the run (2026-12-11, read 03:48Z) | 81 % (resets 2026-12-11T04:50Z) | 52 % (resets 2026-12-13T00:00Z) | +31 points of the 5-hour limit and +5 of the weekly, more than the 13 % and 2 % expected for 8 sessions: the account is the same as M4's, and M4's round 4 may have run at the same time (#149); other use of the account is in these too |
