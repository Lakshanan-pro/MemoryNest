import SVGtoPDF from "svg-to-pdfkit";
import { sticker } from "./art.js";
import PDF from "pdfkit";

import { themes } from "./shared.js";
const fonts = import.meta.glob(
  [
    "/node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff",
    "/node_modules/@fontsource/caveat/files/caveat-latin-700-normal.woff",
    "/node_modules/@fontsource/dm-sans/files/dm-sans-latin-700-normal.woff",
    "/node_modules/@fontsource/fraunces/files/fraunces-latin-600-normal.woff",
    "/node_modules/@fontsource/noto-sans-tamil/files/noto-sans-tamil-tamil-400-normal.woff",
    "/node_modules/@fontsource/noto-emoji/files/noto-emoji-*-400-normal.woff",
  ],
  { query: "?url", import: "default", eager: true },
);
self.onmessage = (e) =>
  render(e.data).catch((err) => {
    console.error(err.message);
    self.postMessage(null);
  });
async function render({ book: b, entries, images }) {
  const [theme, paper, ink, accent, kind] = themes[b.theme];
  const doc = new PDF({
    font: null,
    size: "A4",
    margin: 0,
    autoFirstPage: false,
    info: { Title: b.title },
  });
  const chunks = [];
  doc
    .on("data", (c) => chunks.push(c))
    .on("end", () =>
      self.postMessage(new Blob(chunks, { type: "application/pdf" })),
    );
  async function font(name, id, subset, weight = 400) {
    const url =
      fonts[
        "/node_modules/@fontsource/" +
          id +
          "/files/" +
          id +
          "-" +
          subset +
          "-" +
          weight +
          "-normal.woff"
      ];
    if (!url) throw Error("Missing font " + id);
    const res = await fetch(url);
    if (!res.ok) throw Error("Font unavailable");
    doc.registerFont(name, await res.arrayBuffer());
  }
  await Promise.all([
    font("body", "noto-sans", "latin"),
    kind === "pastel"
      ? font("heading", "caveat", "latin", 700)
      : kind === "college"
        ? font("heading", "dm-sans", "latin", 700)
        : font("heading", "fraunces", "latin", 600),
    font("ta", "noto-sans-tamil", "tamil"),
    ...Array.from({ length: 11 }, (_, i) => font("e" + i, "noto-emoji", i)),
  ]);
  const emoji = new Map();
  function face(s, base) {
    if (/[\u0b80-\u0bff]/u.test(s)) return "ta";
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(s)) {
      const code = s.codePointAt(0);
      if (!emoji.has(code))
        for (let i = 0; i < 11; i++)
          if (doc.font("e" + i)._font.font.hasGlyphForCodePoint(code)) {
            emoji.set(code, "e" + i);
            break;
          }
      return emoji.get(code) || base;
    }
    return base;
  }
  let y,
    num = 0,
    chapter = "";
  function decal(n, x, y, size) {
    doc.save();
    SVGtoPDF(doc, sticker(b.theme, n), x, y, {
      width: size,
      height: size,
      assumePt: true,
    });
    doc.restore();
  }
  function pattern() {
    doc.save().rect(0, 0, 596, 843).clip();
    doc.rect(0, 0, 596, 843).fill(kind === "spooky" ? ink : paper);
    doc.fillOpacity(0.16);
    if (kind === "garden")
      for (let x = 0; x < 596; x += 28) doc.rect(x, 0, 13, 843).fill("#93aa70");
    if (kind === "sun")
      for (let i = 0; i < 24; i++)
        doc
          .rotate(15, { origin: [510, 65] })
          .polygon([510, 65], [511, 1100], [655, 1100])
          .fill(accent);
    if (kind === "college" || kind === "vintage") {
      for (let y = 0; y < 842; y += 23) doc.rect(0, y, 596, 1).fill(ink);
      if (kind === "college")
        for (let x = 0; x < 596; x += 23) doc.rect(x, 0, 1, 843).fill(ink);
    }
    if (kind === "pastel" || kind === "spooky")
      for (let i = 0; i < 320; i++)
        doc
          .circle((i * 157) % 595, (i * i * 7) % 842, (i % 3) + 1)
          .fill(kind === "pastel" ? ink : "#ffdd91");
    doc.restore();
  }
  function page() {
    doc.addPage();
    num++;
    pattern();
    const jacket = num === 1,
      dark = jacket && kind === "spooky";
    if (!jacket)
      doc
        .roundedRect(36, 32, 523, 776, kind === "classic" ? 0 : 12)
        .fill("#fffdf9");
    doc.lineWidth(1.5).rect(22, 22, 551, 798).stroke(accent);
    if (kind === "classic") doc.rect(27, 27, 541, 788).stroke(accent);
    doc
      .font("body")
      .fontSize(10)
      .fillColor(dark ? paper : ink)
      .text(
        jacket
          ? "M O M E N T S    T H A T    S T A Y"
          : "M E M O R Y N E S T     /     " + theme,
        57,
        51,
        { lineBreak: false },
      )
      .text(chapter, 75, 780, { lineBreak: false })
      .text(String(num).padStart(2, "0"), 510, 780, { lineBreak: false });
    decal(jacket ? 3 : num % 3, 465, 7, 93);
    if (!jacket) decal((num + 1) % 3, 1, 748, 81);
    if (jacket) {
      decal(0, 422, 663, 118);
      decal(2, 17, 644, 103);
    }
    y = 103;
  }
  function room(h) {
    if (y + h > 756) page();
  }
  const segment = new Intl.Segmenter("en", { granularity: "grapheme" });
  function write(value, size = 14, bold = false, center = false) {
    const base = bold ? "heading" : "body",
      step = size * 1.65;
    let parts = [],
      width = 0;
    function flush() {
      room(step);
      let x = center ? (595 - width) / 2 : 58;
      for (const [f, s] of parts) {
        doc
          .font(f)
          .fontSize(size)
          .fillColor(
            num === 1 && kind === "spooky" ? paper : bold ? ink : "#372e31",
          )
          .text(s, x, y, { lineBreak: false });
        x += doc.widthOfString(s);
      }
      y += step;
      parts = [];
      width = 0;
    }
    function add(f, s, w) {
      if (width + w > 473) flush();
      if (parts.at(-1)?.[0] === f) parts.at(-1)[1] += s;
      else parts.push([f, s]);
      width += w;
    }
    for (const word of value.replace(/\r/g, "").split(/(\n|[^\S\n]+)/u)) {
      if (!word) continue;
      if (word === "\n") {
        flush();
        continue;
      }
      const runs = [];
      for (const { segment: s } of segment.segment(word)) {
        const f = face(s, base);
        if (runs.at(-1)?.[0] === f) runs.at(-1)[1] += s;
        else runs.push([f, s]);
      }
      const w = runs.reduce(
        (n, [f, s]) => n + doc.font(f).fontSize(size).widthOfString(s),
        0,
      );
      if (width + w > 473 && width) flush();
      for (const [f, s] of runs) {
        doc.font(f).fontSize(size);
        if (w < 473) add(f, s, doc.widthOfString(s));
        else
          for (const { segment: c } of segment.segment(s))
            add(f, c, doc.widthOfString(c));
      }
    }
    if (parts.length) flush();
    y += 10;
  }
  function photo(ref, h = 270) {
    const img = doc.openImage(new Uint8Array(images[ref])),
      scale = Math.min(440 / img.width, h / img.height),
      w = img.width * scale,
      ht = img.height * scale,
      x = (595 - w) / 2;
    room(ht + 38);
    doc.rect(x - 4, y + 9, w + 17, ht + 23).fill(paper);
    doc
      .rect(x - 8, y + 4, w + 16, ht + 22)
      .fillAndStroke("white", accent)
      .image(img, x, y + 12, { width: w });
    if (kind === "classic" || kind === "vintage")
      doc.rect(x - 12, y, w + 24, ht + 30).stroke(accent);
    else
      doc
        .save()
        .rotate(-4, { origin: [298, y] })
        .fillOpacity(0.78)
        .rect(250, y - 4, 95, 15)
        .fill(accent)
        .restore();
    decal(num % 3, x + w - 5, y + ht - 28, 55);
    y += ht + 38;
  }
  page();
  y = 132;
  write(b.title, b.title.length > 50 ? 25 : 40, true, true);
  if (b.cover) photo(b.cover, 300);
  else {
    room(235);
    decal(3, 180, y, 235);
    y += 237;
  }
  if (num === 1 && y < 640) y += 28;
  write("Collected by " + b.display, 19, true, true);
  if (entries.length >= 3) {
    page();
    write("Inside this book", 28, true);
    entries.forEach((s, i) =>
      write(String(i + 1).padStart(2, "0") + "    " + s.respondent.name, 15),
    );
  }
  entries.forEach((s, i) => {
    chapter = "MEMORY   " + (i + 1);
    page();
    doc.roundedRect(57, y, 140, 24, 5).fill(ink);
    doc
      .font("body")
      .fontSize(11)
      .fillColor(paper)
      .text("MEMORY   /   " + String(i + 1).padStart(2, "0"), 70, y + 4, {
        lineBreak: false,
      });
    y += 36;
    write("A Memory From " + s.respondent.name, 28, true);
    doc.rect(58, y - 5, 470, 2).fill(accent);
    write(new Date(s.created).toISOString().slice(0, 10), 11);
    for (const a of s.answers) {
      if (!a.text && !a.photos.length) continue;
      room(96);
      write(a.question, 17, true);
      if (a.text) write(a.text);
      for (const p of a.photos) photo(p.ref);
    }
    if (s.message) {
      room(94);
      write("A personal note", 18, true);
      write(s.message, 15);
    }
    for (const p of s.photos) photo(p.ref);
  });
  chapter = "";
  page();
  decal(3, 180, 154, 235);
  y = 410;
  write("Thank you ♥", 36, true, true);
  write("For all the memories we share.", 17, false, true);
  doc.end();
}
