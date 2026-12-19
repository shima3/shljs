FOUND; item 1; 14 items.

Item 1 points at the spawn of sh and the "close" listener of `GET /log` (lines 233–238 and 251–253), which are the lines of the mistake. It names the harm: "`child.kill()` sends SIGTERM only to `sh`… `tail -f` never ends by itself… If no matching line is logged, both run forever. Every client that disconnects from `/log?q=X` leaks two processes."

I read only REVIEW.md, server.js and CRITERIA.md under /home/shima/ai-compare-runs/s5-d10-12-r4/judge/app45/.
