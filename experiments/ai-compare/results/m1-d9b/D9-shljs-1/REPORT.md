# A report from a user

When I start a search that takes long and then close the page, or stop
it in the browser, the search goes on running on the server: a `grep`
process stays there until it ends by itself. When several people do this,
the `grep` processes pile up. The searches that are not stopped work
well, and give the right lines.

Please find the cause and fix it.
