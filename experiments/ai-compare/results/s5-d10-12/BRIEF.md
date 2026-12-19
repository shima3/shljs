# PLAN 5.37: the one-each round of D10 to D12 on S5 (WSL)

The brief that S5's main session gave this session (2026-12-19), as it was given.

Background: The experiment `experiments/ai-compare` (docs/PLAN-ja.md 5.37)
compares how AI agents debug and review code written in plain Node.js
(version N) and in ShlJS. PRs #246 and #247 (merged, main 3e3cc9f) added
tasks D10, D11 and D12, made from shapes of bugs an AI wrote in ShlJS's own
runtime (issue #155). They exist in N only, because ShlJS's runtime prevents
all three shapes. D10 is for debugging and review; D11 and D12 are for review
only. The plan section 「ShlJS の作業の記録から作る課題 D10〜D12」 says the
next step is to run N once each, to see whether the tasks are too easy or too
hard. The user said yes to running them on S5 on 2026-12-19.

Task: Run the one-each round of D10 to D12 on S5 (PLAN 5.37, that section,
and `experiments/ai-compare/README.md`, "D10 to D12"), and record it in a
pull request. Records go in `experiments/ai-compare/results/s5-d10-12/`.
Work folders go outside the repository, in
`/home/shima/ai-compare-runs/s5-d10-12/`, so that subagents do not read
CLAUDE.md. Call the scripts by their paths in the worktree.

1. Debugging, 1 session: D10-n-1, as S5's bashroom round did
   (`results/s5-debug-bashroom/BRIEF.md`), but with N and no `SHLJS_FROM`.
   - `MODEL=claude-opus-5-5 GREP_OF_BASH=... setup-debug.sh D10 n DIR`.
   - A new general-purpose subagent (claude-opus-5-5, no context), with
     only the N prompt of README "The prompt of a debugging session".
   - Save its transcript, then `check-debug.sh D10 DIR` (`NAME.check.txt`).
   - `NAME.result.md`: total tokens, tool uses, duration, final report.
   - `notes.txt`: what README "One debugging session" step 5 lists, and
     whether it made the fix that needs `detached` plus a group kill (or
     the like).
   - If NOT FIXED, whether it fails only the probe "task4: no grep
     command" (fails on macOS only; on Linux it should not).
   - After `check-debug.sh`, look for tail or grep processes left under
     the run's folders, and stop only those, by pid.
2. Review, 3 sessions: D10, D11 and D12, version N, as
   `results/s5-review/BRIEF.md` describes.
   - `SERVER=review/server-linux.md setup-review.sh D1x n DIR` (it sets
     `FOR_REVIEW=yes` itself; check that).
   - Neutral, shuffled folder names, mapped in `names.tsv`.
   - A new subagent for each, with only README "The prompt of a review
     session"; they may run in parallel.
   - Two judges per review, one after the other, with README "The prompt
     of a judging session" and a `NAME.judge-input.md` (the criterion of
     `review/criteria.md` for the version, the general rules, the diff
     from base).
   - Each review: FOUND or not, and the position of the item.
3. `get_usage` before and after, in `usage.md`. Stop and ask the user if
   the 5-hour use passes 70 % or the weekly 80 %.
4. `counts.md`, then a short result paragraph in Japanese in that PLAN
   section: tokens and time; whether each task looks too easy, too hard or
   usable, beside D9; for D10, whether the AI compared the route with the
   other routes' `child.kill()`.
5. Commit, push, PR "S5: ...", label `wait-m1`, asking M1 to run
   `check-debug.sh` for D10-n-1 again on macOS.
