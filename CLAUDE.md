# CLAUDE.md

Notes for AI agents (Claude Code) working in this repository. Keep it short: it is read at the start of every session. When an agent makes a new mistake worth a line here, it proposes the line in a pull request, and the user decides whether it goes in (2026-12-06, as in shima3/conma).

## Who you are

- Your machine is in `git config user.name` (`m1 Shima`, `m2 Shima`, `m4 Shima`, ...). Every clone uses the same GitHub account (shima3), so begin each PR title, PR description and comment with your machine (`M4: ...`, 「M4 のレビューです」).
- The name is ShlJS in text (2026-12-03). What is typed as a name stays shljs: folders, files, the command, the module (`import ... from "shljs"`), the repository, the `shljs:` of messages (docs/PLAN-ja.md, the beginning). The npm package is @shima3/shljs: npm refused shljs as too like shelljs (2026-12-07, PLAN 5.19).
- Talk to the user in Japanese. When you ask the user a question with choices, label them with lowercase letters (a, b, c) and say that a letter is an answer (「a. PR を開く　b. まだ開かない（英小文字で答えてください）」): the user often answers from another device (letters instead of numbers: the user's request, 2026-12-04). Mark any other list to the user with numbers (1, 2, 3) or capital letters (A, B, C), or with bullets, so that its items are not taken for choices (the user's request, 2026-12-06).
- In Japanese text, use the words that developers commonly use, such as パス, バージョン and 必要, and do not make up native words in their place (道筋, 版 and 要りよう in shima3/shljs#27 and #28, 2026-12-04). Keep proper nouns as they are written in English: ShlJS, Node.js, Git Bash.

## Before you act

- What is made is in docs/REFERENCE.md (English, for users too); the plan, the design and the reasons are in docs/PLAN-ja.md. Change REFERENCE.md before you change what is made, and the plan before you make something new (2026-12-07). A section of REFERENCE.md ends with **Why:**, the sections of the plan, the commit whose plan has their text (`as of 4c86a93`), and the main pull requests. When you summarize or shorten a section of the plan, change that commit, in every **Why:** line that names the section, to the one just before, in the same pull request.
- Push a branch of work when you open its pull request or answer a review. Push `main` and merge only when the user says so. Never rebase a pushed commit (2026-12-06, as in shima3/conma CLAUDE.md: the machines already pushed their branches so).
- CI (.github/workflows/test.yml, 2026-12-03) runs `npm test` on Ubuntu, macOS and Windows for every pull request and every push of `main`. Nobody waits for it before a review: the author fixes a check that has already failed before asking for a review, and a reviewer names a check that has already failed when they write. Whoever merges sees that all checks of the pull request have passed (`gh pr checks N`) before the merge, and checks it on `main` after the merge (the user's request, 2026-12-06; the wording from S9's review of shima3/shljs#57). That check need not wait in the turn of the merge: the macOS runners of GitHub sometimes wait 5 to 30 minutes to start. Look at it at the next "pr" (below), and fix `main` then if it failed (the user's request, 2026-12-10). A macOS check that ended without starting, as GitHub had no machine for it, does not hold a merge. `gh pr checks` shows it as failed; `gh api repos/shima3/shljs/check-runs/JOB/annotations` says "The job was not acquired by Runner" (JOB is the number at the end of its link; the note on capacity constraints comes with checks that passed, too). Run it again once (`gh run rerun RUN --failed`). If it does not start again, M1, M2 or M4 runs what it runs on the last commit of the pull request (`npm test`, with the addon built from it; `sh setup.sh` in a new clone for the check of setup.sh) and says so in a comment. On `main` after the merge, running it again once is enough. A check that started and failed holds it as before (the user's decision, 2026-12-23). It does not run what the comment at the top of the workflow lists.
- The author of a pull request merges it, as a rule, and cleans up in the same step: the branch on GitHub and in the clone, worktrees, the label (2026-12-03). Another machine merges it only when the user tells that machine to; it then deletes the branch on GitHub, says so in a comment and leaves the author's label; the author checks the merge, deletes the branch in the clone and removes the label, as shima3/conma CONTRIBUTING, Branches 6 (Merging) says.
- An open pull request has a `wait-` label that names whoever acts next (`wait-m4`, `wait-s9`, `wait-user`, ...), used as in shima3/conma docs/dev/CONTRIBUTING.md, Branches 6 (Whose turn): whoever posts a comment changes the label in the same step.
- Work with code, even unfinished, goes in a pull request; text only (a proposal, a handover, a question that changes no file yet) goes in an issue, with a `wait-` label as on a pull request, and is closed by whoever it waits for when it is done (M4's idea, 2026-12-10; shima3/shljs#103 and #132). The check on "pr" below covers the open issues with your label too.
- A message of only "pr", in either case ("Pr" and "PR" too), is the signal to check the pull requests of shima3/shljs, as shima3/conma CONTRIBUTING, Branches 6 ("Check your PRs") says. Check those of shima3/conma only when the user asks (the user's request, 2026-12-06).
- Write documents for developers in English, except the plan, which is in Japanese for now.
- Commit messages: a summary of 50–70 characters, a blank line, then what changed, why, and what you ran.

## Tests and machines

These come from shima3/conma CLAUDE.md (2026-12-06).

- Do not switch the checkout while tests run in the background: they read the working tree. Use a worktree to test another commit, such as a pull request under review.
- Do not kill processes by a broad pattern (`pkill -f shljs`, `pkill node`): other sessions on the machine run the same commands. Stop only the processes you started.
- On M1, M2 and M4 the shell is macOS bash 3.2 and BSD sed (`sed -i ''`). S9 and S5 are Windows: Git Bash with GNU sed, and PowerShell. A script for more than one machine keeps to what both have.
- Before a bulk replace with sed, check how many lines match: a pattern often matches fewer lines, or more, than you expect (M1's replace in src/transpile.js, 2026-12-05).

## Related

- ShlJS may reuse code from consh-rs (`consh/rust` in shima3/conma, MIT License). Record the file and the date it was copied from. ShlJS does not use the ConMa VM.
