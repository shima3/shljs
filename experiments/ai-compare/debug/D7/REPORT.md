# A report from a user

Since we moved the app to the new server, uploaded pictures get no
thumbnail: the upload answers `"thumbnail": false`, and the thumbnail
page says "not found". On the old server every picture got one. The
administrator says that ImageMagick is installed on the new server, an
older version than on the old one.

This is how the app is started on the new server:

    ./start-like-new-server.sh PORT DATA

Please find the cause and fix it.
