# S5, run 1: usage

The account's plan: Team. The numbers are the weekly limit "all models"
(and the 5-hour limit) that Claude Code reports, read by this session on
2026-12-08 (JST morning). The week resets on 2026-12-13 00:00 UTC.

| When | Weekly, all models | 5-hour |
|---|---|---|
| Before the first trial (n-t1) | 1 % | 6 % |
| After the first trial (n-t1) | 2 % | 7 % |
| At the end (after shljs-t3) | 3 % | 15 % |

Machine: S5, Ubuntu 26.04.1 in WSL2 on Windows, Claude Code inside WSL.
The numbers include the coordinating session itself (checking the
machine, running `run-hidden.sh`, writing this folder), and anything other
machines did on the account meanwhile; no other work was known to be
running. The whole run (six trials) took about 2 % of the week, and
345,474 tokens of the subagents (the sum of the six `*.agent.json`).
