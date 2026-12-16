// Loaded only by the local rehearsal export, after deck.js.
const script = JSON.parse($("#talk").textContent);
$(".tools").insertAdjacentHTML(
  "afterbegin",
  `
        <button id="notes" title="Speaker notes and timer (N)" aria-label="Speaker notes and timer" aria-expanded="false">
          <svg viewBox="0 0 24 24"><path d="M4 3h16v13l-5 5H4zM8 8h8M8 12h6M15 21v-5h5"/></svg>
        </button>
`,
);
$("#show").insertAdjacentHTML(
  "afterend",
  `
  <aside hidden>
    <header><strong>Rehearsal</strong><button id="close" aria-label="Close notes">✕</button></header>
    <div class="timer"><output id="elapsed">0:00</output> / 5:00 <button id="run">Start</button><button id="reset">Reset</button></div>
    <div id="target"></div>
    <h3 id="heading"></h3>
    <p id="script"></p>
    <p id="cue" hidden></p>
    <div id="upnext"></div>
    <footer>← → Slides &nbsp; · &nbsp; N Notes &nbsp; · &nbsp; F Full screen &nbsp; · &nbsp; G Overview &nbsp; · &nbsp; I Island</footer>
  </aside>
`,
);
const notes = $("aside");
const time = (s) => Math.floor(s / 60) + ":" + pad(s % 60);
const elapsedAt = (index) =>
  slides
    .slice(0, index)
    .reduce((sum, s) => sum + script[s.dataset.label].seconds, 0);
const duration = elapsedAt(slides.length);
let started = null;
let elapsed = 0;

function updateNotes() {
  const index = current;
  const slide = slides[index];
  const entry = script[slide.dataset.label];
  $("#target").textContent =
    "Target  " +
    time(elapsedAt(index)) +
    " – " +
    time(elapsedAt(index + 1)) +
    "  ·  " +
    entry.seconds +
    " seconds";
  $("#script").textContent = entry.text;
  $("#cue").hidden = !entry.cue;
  $("#cue").textContent = entry.cue || "";
  $("#heading").textContent = slide.dataset.label;
  $("#upnext").textContent = slides[index + 1]
    ? "Next  ·  " + slides[index + 1].dataset.label
    : "End of talk";
  notes.scrollTop = 0;
}
document.addEventListener("slidechange", updateNotes);
updateNotes();

function toggleNotes() {
  const restoreFocus = notes.contains(document.activeElement);
  notes.hidden = !notes.hidden;
  $("#notes").setAttribute("aria-expanded", String(!notes.hidden));
  if (notes.hidden && restoreFocus) $("#notes").focus({ preventScroll: true });
}
$("#notes").onclick = $("#close").onclick = toggleNotes;
window.addEventListener("keydown", (event) => {
  if (
    overview.open ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.repeat
  )
    return;
  const key = event.key.toLowerCase();
  if (key === "n" || (key === "escape" && !notes.hidden)) toggleNotes();
});

function tick() {
  const seconds = Math.floor(
    (elapsed + (started === null ? 0 : performance.now() - started)) / 1000,
  );
  $("#elapsed").textContent = time(seconds);
  $("#elapsed").style.color = seconds >= duration ? "#ff9d84" : "";
}
$("#run").onclick = () => {
  if (started === null) started = performance.now();
  else {
    elapsed += performance.now() - started;
    started = null;
  }
  $("#run").textContent = started === null ? "Resume" : "Pause";
  tick();
};
$("#reset").onclick = () => {
  started = null;
  elapsed = 0;
  $("#run").textContent = "Start";
  tick();
};
setInterval(tick, 250);
