// The app's own words use drawings, not emoji (src/ui/signs.js), and shared links and Android's install
// page have their pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { SIGNS } from "../../src/ui/signs.js";
import { lineIcon } from "../../src/ui/lineicons.js";

const root = new URL("../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const bare = (s) => s.replaceAll("\uFE0F", "");
const known = new Set([...Object.keys(SIGNS)].map(bare));

test("every sign has its drawing, and every drawing in icons/signs is used", () => {
  for (const [sign, path] of Object.entries(SIGNS)) assert.ok(existsSync(new URL(`icons/${path}.svg`, root)), `${sign} ${path}`);
  for (const file of readdirSync(new URL("icons/signs/", root))) assert.ok(Object.values(SIGNS).includes(`signs/${file.replace(".svg", "")}`), file);
});

test("no emoji is written anywhere without a drawing for it", () => {
  const files = ["index.html", "src/main.js", ...["src/screens", "src/ui", "src/lib"].flatMap((dir) => readdirSync(new URL(`${dir}/`, root)).filter((f) => f.endsWith(".js")).map((f) => `${dir}/${f}`))];
  for (const file of files) {
    for (const [emoji] of read(file).replace(/^\s*\/\/.*$/gm, "").matchAll(/\p{Emoji_Presentation}\uFE0F?|\p{Emoji}\uFE0F/gu)) assert.ok(known.has(bare(emoji)) || lineIcon(emoji), `${file}: ${emoji}`);
  }
});

test("a shared link and the install page have their pictures, at the size they say", () => {
  const size = (path) => { // of a JPEG: its first "start of frame"
    const data = readFileSync(new URL(path, root));
    for (let i = 2; i < data.length; i += 2 + data.readUInt16BE(i + 2)) if (data[i + 1] >= 0xc0 && data[i + 1] <= 0xc3) return `${data.readUInt16BE(i + 7)}x${data.readUInt16BE(i + 5)}`;
    return "";
  };
  const html = read("index.html");
  const meta = (name) => html.match(new RegExp(`property="${name}" content="([^"]+)"`))[1];
  assert.equal(meta("og:image"), `${meta("og:url")}shots/share.jpg`);
  assert.equal(size("shots/share.jpg"), `${meta("og:image:width")}x${meta("og:image:height")}`);
  const { screenshots } = JSON.parse(read("manifest.json"));
  assert.ok(screenshots.filter((s) => s.form_factor === "narrow").length >= 3);
  for (const s of screenshots) assert.equal(size(s.src), s.sizes, s.src);
  assert.equal(new Set(screenshots.filter((s) => s.form_factor === "narrow").map((s) => s.sizes)).size, 1); // Android wants them alike
});
