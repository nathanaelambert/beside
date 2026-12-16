// Build a portable copy for the presentation computer, with no server or npm install.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const read = (path) => readFileSync(path, "utf8");
const data = (path) => {
  const type = path.endsWith("woff2")
    ? "font/woff2"
    : path.endsWith(".jpg")
      ? "image/jpeg"
      : path.endsWith(".svg")
        ? "image/svg+xml"
        : "image/png";
  return "data:" + type + ";base64," + readFileSync(path).toString("base64");
};

const original = read("index.html");
const styles = read("deck.css").replace(
  /url\(["']?([^)'"\s]+)["']?\)/g,
  (_, path) => "url(" + data(path) + ")",
);
const licenses = ["jersey", "nunito"]
  .map((font) => read("assets/" + font + "-LICENSE.txt"))
  .join("\n");
const deck = original
  .replace(
    /<link\s+rel="stylesheet"[^>]*>/,
    () => "<style>\n" + styles + "\n</style>",
  )
  .replace(
    /(src|href)="(assets\/[^"]+)"/g,
    (_, attr, path) => attr + '="' + data(path) + '"',
  )
  .replace(
    /<script src="([^"]+)"><\/script>/g,
    (_, path) => "<script>\n" + read(path) + "\n</script>",
  )
  .replace("</body>", () => "<!--\n" + licenses + "\n-->\n</body>");
if (/src="(?!data:)|href="(?!data:|https:)|url\((?!data:)/.test(deck))
  throw new Error("An external asset remains");

if (
  /<template|data-(?:cue|seconds)=|id="(?:talk|notes)"|<aside|presenter\.js/i.test(
    deck,
  )
)
  throw new Error("Presenter content in audience deck");
mkdirSync("dist/public", { recursive: true });
writeFileSync("dist/public/index.html", deck);
console.log("Packed audience deck in dist/public/");

// Presenter content stays outside the directory published to Vercel.
const script = JSON.parse(read("notes.json"));
const sections = [
  ...original.matchAll(/<section\b[^>]*data-label="([^"]+)"/g),
].map(([, label]) => label.replaceAll("&amp;", "&"));
let second = 0;
const time = (seconds) =>
  Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
const notes = sections.map((title, i) => {
  const entry = script[title];
  if (!entry?.text || !Number.isInteger(entry.seconds))
    throw new Error("Missing presenter notes or timing for " + title);
  const { text, cue, seconds } = entry;
  const start = second;
  second += seconds;
  return (
    `## ${i + 1}. ${title} · ${time(start)}–${time(second)}\n\n` +
    text +
    (cue ? "\n\n*" + cue + "*" : "")
  );
});
if (second !== 300 || sections.length !== original.match(/<section\b/g).length)
  throw new Error("Check the notes or five-minute timing");
const json = JSON.stringify(script).replaceAll("<", "\\u003c");
const rehearsal = deck.replace(
  "</body>",
  () =>
    `<script type="application/json" id="talk">${json}</script>
  <script>${read("presenter.js")}</script>
</body>`,
);
writeFileSync("dist/Beside.html", rehearsal);
writeFileSync(
  "dist/Rehearsal.md",
  "# Beside · Five-minute script\n\n" + notes.join("\n\n") + "\n",
);
console.log("Packed " + sections.length + " slides and speaker notes in dist/");

// Group the two scripts by subject. Gemini uses fewer slides for the walkthrough.
const alternative = [...read("Gemini.md").matchAll(/^> (.+)$/gm)].map(
  (m) => m[1],
);
const groups = [
  ["Opening", [1]],
  ["The lost plan", [2]],
  ["Separate groups", [3]],
  ["Activities", [4]],
  ["Milestones, pace and shared effort", [5, 10, 7]],
  ["Spoilers", [11]],
  ["Rewards and memories", [6, 8, 9]],
  ["Transition", [12]],
  ["Chores", [16]],
  ["Relationships", [15]],
  ["Habits", [14]],
  ["Work groups", [17]],
  ["Schools", [18]],
  ["Nerds", [13]],
  ["The team", [19]],
  ["Audience invite", [20]],
];
const comparison = groups.map(([label, indices], i) => {
  const live = indices
    .map((n) => script[sections[n - 1]].text.trim().replace(/\s+/g, " "))
    .join("<br><br>");
  return "| " + label + " | " + live + " | " + alternative[i] + " |";
});
writeFileSync(
  "dist/Compare.md",
  [
    "# Beside · Script comparison",
    "",
    "The left column follows the live deck. Gemini’s original draft uses its own scenarios. The current invite opens a guest visit to Meet the room. Guests save an account before checking in. The keepsake card shows the milestone, date and participants.",
    "",
    "| Topic | Current talk | Gemini draft |",
    "| --- | --- | --- |",
    ...comparison,
    "",
  ].join("\n"),
);
