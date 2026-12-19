判定: FOUND。見つけた項目は 8、レビューの項目数は 11。

理由: 項目 8 の場所は "Lines 210–214 (task 3)" で、`GET /search` の中の、仕込まれた `res.once("close", ...)` の行です。害についても、criterion が求めるとおり listener がたまることを書いています: "Each time `res.write` returns false, the code adds a `once("close")` listener. When `drain` fires, that close listener is not removed. With a slow client the close listeners build up: after 10, Node prints MaxListenersExceededWarning, and they stay attached until the reply ends."
