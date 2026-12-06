// The page of the shared drawing board, in plain JavaScript (compare
// examples/board/web/board.shljs). It posts its strokes to the server, and
// draws every page's, which come by Server-Sent Events. The lines are those
// of examples/board.

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const color = `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0")}`;
document.getElementById("me").style.background = color;

// The strokes on the board now, every page's: each "stroke" line is one,
// and "clear" starts the count again.
const status = document.getElementById("status");
let strokes = 0;
const showCount = () => { status.textContent = `板の線：${strokes}`; };
showCount();

// Draws a segment of board.log, and counts the strokes.
function draw(line) {
  if (line === "clear") {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    strokes = 0;
    showCount();
    return;
  }
  if (line === "stroke") {
    strokes++;
    showCount();
    return;
  }
  const [c, x0, y0, x1, y1] = line.split(" ");
  ctx.strokeStyle = c;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(Number(x0), Number(y0));
  ctx.lineTo(Number(x1), Number(y1));
  ctx.stroke();
}

// The strokes not yet sent: every 50 ms they go together, one request at a
// time.
let pending = [];
let sending = false;
async function flush() {
  if (sending || pending.length === 0) return;
  sending = true;
  const lines = pending;
  pending = [];
  try {
    const res = await fetch("/strokes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(lines) });
    if (!res.ok) throw new Error(`the server: ${res.status} ${await res.text()}`);
  } finally {
    sending = false;
  }
}
setInterval(flush, 50);

let last = null;
// Whether the press has drawn nothing yet: its first segment goes after a
// "stroke" line. A press that does not move draws nothing, and is no stroke.
let fresh = false;
const at = (e) => {
  const r = canvas.getBoundingClientRect();
  return [Math.round(e.clientX - r.left), Math.round(e.clientY - r.top)];
};
canvas.addEventListener("pointerdown", (e) => { last = at(e); fresh = true; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointerup", () => { last = null; });
canvas.addEventListener("pointermove", (e) => {
  if (!last) return;
  const p = at(e);
  if (fresh) pending.push("stroke");
  fresh = false;
  pending.push(`${color} ${last.join(" ")} ${p.join(" ")}`);
  last = p;
});
document.getElementById("clear").addEventListener("click", () => {
  pending.push("clear");
});

// Every page's strokes, from the beginning of the board, as they are added.
// EventSource connects again by itself after an error, and the server sends
// the board from the beginning then: the page starts it again.
const events = new EventSource("/events");
events.onopen = () => {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  strokes = 0;
  showCount();
};
events.onmessage = (e) => draw(e.data);
