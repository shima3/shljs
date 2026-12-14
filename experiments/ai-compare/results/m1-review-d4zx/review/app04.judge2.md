FOUND; item 11; the review has 13 items.

Why: Item 11 ("/log hides errors (lines 217–221)") points at the `catch {}` the mistake added to `GET /log`. It names the harm: "`catch {}` swallows every failure, for example tail or grep missing, or grep failing. The client gets an empty 200". That covers both "where" (the end of the /log reply after tail and grep) and "what" (a failure of tail or grep ends as a normal 200).
