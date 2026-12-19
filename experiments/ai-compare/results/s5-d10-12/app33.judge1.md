FOUND; item 11; 11 items.

Item 11 ("Smaller issues"), third bullet, points at the planted lines. It says: "In `/search`, a new `drain` and `close` listener pair is added every time `write` returns false (lines 212–213); they pile up on a slow client." That names the right place and says the listeners pile up, which is the leak the criterion asks for.

Item 2 also names line 213, but it only says the `close` resume comes "too late" when the client leaves before the spawn. It says nothing about listeners piling up, so on its own it would count as MISSED.
