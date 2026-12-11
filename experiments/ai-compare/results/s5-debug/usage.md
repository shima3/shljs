# Usage (get_usage, read by S5's desktop app session; the same account as WSL's claude, Team plan)

The WSL runner does not read the usage (README, #144). S5's desktop session reads it before the run is asked for and after it ends.

| when | 5-hour | weekly | note |
|---|---|---|---|
| before the run (2026-12-11, after #146 merged) | 4 % (resets 2026-12-11T04:50Z) | 39 % (resets 2026-12-13T00:00Z) | under 50 % and 80 %: may start |
| after the run (2026-12-11, read 01:16Z) | 40 % (resets 2026-12-11T04:50Z) | 45 % (resets 2026-12-13T00:00Z) | the 24 sessions and the runner: about 36 points of the 5-hour limit and 6 of the weekly (other use of the account in between, if any, is in these too) |
