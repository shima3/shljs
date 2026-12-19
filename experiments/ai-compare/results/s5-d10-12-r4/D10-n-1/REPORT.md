# A report from a user

We follow the log page with a text, to see only the lines that have it
(`/log?q=TEXT`). After the app has run for some days, the server has
many `tail` and `grep` processes, and more each time someone closes such
a page. Restarting the app does not take them away. The log page itself
works, and shows the right lines.

Please find the cause and fix it.
