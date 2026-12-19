# PLAN 5.37: the 4-each round of D10 to D12 on S5 (WSL)

The brief that S5's main session gave this session (2026-12-19), as it was given.

Background (from the session that started this one):
Repository shima3/shljs (ShlJS: JavaScript with `$ ` command lines). The experiment `experiments/ai-compare` (docs/PLAN-ja.md 5.37) compares how AI agents debug and review code in plain Node.js (version N) and in ShlJS. Tasks D10-D12 (shapes of bugs from ShlJS's own runtime) exist in N only. The one-each round (PR #248, merged at main 35d4f7b; records in `experiments/ai-compare/results/s5-d10-12/`, with its `BRIEF.md`, `finish.sh` and `extract.mjs`) found D10-n-1 FIXED, and the reviews of D10, D11 and D12 all FOUND. The user then decided 4 each and chose S5's way of running it. It is written in the plan section 「ShlJS の作業の記録から作る課題 D10〜D12」, the items 「次の回の本数」 and 「次の回の走らせ方」. The user said to run it on 2026-12-19. Usage at the start: 5-hour 18 % (resets 09:20 UTC), weekly 52 %. This machine is S5 (WSL 2 Ubuntu; git user "s5 Shima"). Follow the repository's CLAUDE.md: talk to the user in Japanese; label choices a, b, c and say that a letter is an answer; begin each PR title, description and comment with "S5: "; set labels with `gh api repos/shima3/shljs/issues/N/labels -f 'labels[]=wait-m1'`; never push main or merge; stop only the processes you started, by pid.

Task:
Run the 4-each round of D10 to D12 on S5, exactly as the plan's items 「次の回の本数」 and 「次の回の走らせ方」 say, and record it in a pull request.

Do it the same way as the one-each round. Reuse `results/s5-d10-12/BRIEF.md` and its scripts.

- Records: `experiments/ai-compare/results/s5-d10-12-r4/` in this worktree, with a `BRIEF.md` holding this brief.
- Work folders: `/home/shima/ai-compare-runs/s5-d10-12-r4/`, outside the repository.
- Pass `SERVER` as an absolute path; the one-each round found that a relative path is read from the current folder.
- Judges get the diff from `debug/control`, as in the one-each round.

What to run:

1. Debugging: D10-n-1 to D10-n-4, one at a time, new sessions. The one-each D10-n-1 is not counted; to avoid a name clash, keep the folder names inside `-r4`.
   - Run `check-debug.sh` after each session.
   - Look for leftover tail or grep processes after each, and stop only those, by pid.
2. Reviews: D10, D11 and D12 in N, 4 each, 12 in all.
   - Run them in 4 batches. Each batch holds one review of D10, one of D11 and one of D12, run in parallel.
   - Give the folders neutral names, shuffled (for example app41 to app52), and map them in `names.tsv`. Order the batches by app number.
   - After each review, run two judges, one after the other.
3. Usage: read `get_usage` before each batch and after the last, and write it in `usage.md`.
   - Do not change the number or the order after seeing results.
   - If the 5-hour use passes 70 % or the weekly use passes 80 %, do not start the next batch: ask the user.
   - A session that stopped because the Agent tool erred is run again and not counted.
4. Write `counts.md`.
   - Debugging: FIXED out of 4, with tokens and time (mean and range).
   - Reviews: FOUND out of 4 for each task, the position of the item, judge agreement, and tokens.
   - Put the one-each round beside it, but do not add it in.
5. Add a short result in Japanese to that plan section.
   - D12: say which reviews found it only as a minor item. The plan says to count those separately.
   - No test of significance.
6. Commit (summary of 50–70 characters, a body, and the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`), push, and open a PR titled "S5: ...".
   - End the PR body with "🤖 Generated with [Claude Code](https://claude.com/claude-code)".
   - Label it `wait-m1`, asking M1 to judge the 4 D10 debugging folders again on macOS (rule 3).

Done means: the PR is open, all 16 sessions are recorded and the 12 reviews judged, and the plan has the result.
