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
    info: {
      Title: b.title,
      Creator: "MemoWeave",
      Subject:
        "Emoji artwork by Twitter and Twemoji contributors (https://github.com/jdecked/twemoji), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Scaled for print.",
    },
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
    font("hand", "caveat", "latin", 700),
    font("body", "noto-sans", "latin"),
    kind === "pastel"
      ? font("heading", "caveat", "latin", 700)
      : kind === "college"
        ? font("heading", "dm-sans", "latin", 700)
        : font("heading", "fraunces", "latin", 600),
    font("ta", "noto-sans-tamil", "tamil"),
  ]);
  const art = await fetch("/assets/twemoji-17.bin");
  if (!art.ok) throw Error("Emoji artwork unavailable");
  const icons = await new Response(
    art.body.pipeThrough(new DecompressionStream("gzip")),
  ).json();
  const emoji = new Map();
  function face(s, base) {
    if (/[\u0b80-\u0bff]/u.test(s)) return "ta";
    if (
      /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20e3]/u.test(
        s,
      )
    ) {
      // Keep joined families, skin tones, flags and keycaps as one grapheme.
      const key = Array.from(s.replaceAll("\ufe0f", ""), (c) =>
        c.codePointAt(0).toString(16),
      ).join("-");
      if (icons[key]) {
        emoji.set(s, icons[key]);
        return "icon";
      }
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
      dark = kind === "spooky";
    if (!jacket && !dark)
      doc
        .roundedRect(36, 32, 523, 776, kind === "classic" ? 0 : 12)
        .save()
        .fillOpacity(0.53)
        .fill("#fffdf9")
        .restore();
    doc.lineWidth(1.5).rect(22, 22, 551, 798).stroke(accent);
    if (kind === "classic") doc.rect(27, 27, 541, 788).stroke(accent);
    doc
      .font("body")
      .fontSize(10)
      .fillColor(dark ? paper : ink)
      .text(
        jacket
          ? "M O M E N T S    T H A T    S T A Y"
          : "M E M O W E A V E     /     " + theme,
        57,
        51,
        { lineBreak: false },
      )
      .text(chapter, 101, 780, { lineBreak: false })
      .text(String(num).padStart(2, "0"), 510, 780, { lineBreak: false });
    decal(jacket ? 3 : num % 3, 465, 7, 93);
    if (!jacket) decal((num + 1) % 3, 1, 748, 81);

    y = 103;
  }
  function room(h) {
    if (y + h > 756) page();
  }
  const segment = new Intl.Segmenter("en", { granularity: "grapheme" });
  function write(value, size = 14, bold = false, center = false, hand = false) {
    const base = hand ? "hand" : bold ? "heading" : "body",
      step = size * (hand ? 1.25 : bold ? 1.3 : 1.55);
    let parts = [],
      width = 0;
    function flush() {
      room(step);
      let x = center ? (595 - width) / 2 : 58;
      for (const [f, s] of parts) {
        if (f === "icon") {
          doc.save();
          SVGtoPDF(doc, emoji.get(s), x + size * 0.06, y + size * 0.12, {
            width: size * 0.95,
            height: size * 0.95,
            assumePt: true,
          });
          doc.restore();
          x += size * 1.07;
          continue;
        }
        doc
          .font(f)
          .fontSize(size)
          .fillColor(
            kind === "spooky"
              ? bold
                ? "#ffd46d"
                : "#fff2cd"
              : bold || hand
                ? ink
                : "#372e31",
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
      if (f !== "icon" && parts.at(-1)?.[0] === f) parts.at(-1)[1] += s;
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
        if (f !== "icon" && runs.at(-1)?.[0] === f) runs.at(-1)[1] += s;
        else runs.push([f, s]);
      }
      const w = runs.reduce(
        (n, [f, s]) =>
          n +
          (f === "icon"
            ? size * 1.07
            : doc.font(f).fontSize(size).widthOfString(s)),
        0,
      );
      if (width + w > 473 && width) flush();
      for (const [f, s] of runs) {
        if (f === "icon") {
          add(f, s, size * 1.07);
          continue;
        }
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
    room(ht + 64);
    y += 12;
    const angle = kind === "classic" ? 0 : kind === "college" ? 4 : -3;
    doc.save().rotate(angle, { origin: [298, y + ht / 2] });
    doc
      .save()
      .fillOpacity(0.15)
      .rect(x - 4, y + 11, w + 16, ht + 22)
      .fill("#41251e")
      .restore();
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
    decal((num - 1) % 3, x + w - 43, y + ht - 56, 94);
    doc.restore();
    y += ht + 52;
  }
  // Keep related photos together. Each frame fits the whole original picture.
  function gallery(photos, singleHeight = 210) {
    if (!photos.length) return;
    if (photos.length === 1) return photo(photos[0].ref, singleHeight);
    for (let start = 0; start < photos.length; start += 6) {
      const group = photos.slice(start, start + 6);
      const rows = Math.ceil(group.length / 2);
      if (756 - y < rows * 137) page();
      const step = Math.min(
        rows === 1 ? 236 : rows === 2 ? 190 : 147,
        (756 - y) / rows,
      );
      for (const [index, { ref }] of group.entries()) {
        const img = doc.openImage(new Uint8Array(images[ref]));
        const scale = Math.min(207 / img.width, (step - 32) / img.height);
        const w = scale * img.width,
          h = scale * img.height;
        const solo = group.length % 2 === 1 && index === group.length - 1;
        const cx = solo ? 297.5 : index % 2 ? 419 : 176;
        const cy = y + step * (Math.floor(index / 2) + 0.5);
        const x = cx - w / 2,
          top = cy - h / 2;
        const tilt = kind === "classic" ? 0 : index % 2 ? 1.6 : -1.6;
        doc.save().rotate(tilt, { origin: [cx, cy] });
        doc
          .save()
          .fillOpacity(0.14)
          .rect(x - 3, top - 2, w + 12, h + 13)
          .fill("#41251e")
          .restore();
        doc
          .lineWidth(0.85)
          .rect(x - 6, top - 6, w + 12, h + 13)
          .fillAndStroke("#fff", accent);
        doc.image(img, x, top, { width: w });
        if (kind !== "classic") {
          const tape = Math.min(58, w * 0.5);
          doc
            .save()
            .fillOpacity(0.8)
            .rect(cx - tape / 2, top - 10, tape, 9)
            .fill(accent)
            .restore();
        }
        doc.restore();
      }
      y += rows * step;
    }
  }
  page();
  y = 119;
  write(b.title, b.title.length > 50 ? 25 : 46, true, true);
  if (b.cover) photo(b.cover, 306);
  else {
    room(235);
    decal(3, 180, y, 235);
    y += 237;
  }
  if (num === 1 && y < 640) y += 28;
  write("A scrapbook by " + b.display, 30, false, true, true);
  if (num === 1 && y < 660) {
    decal(0, 410, 662, 108);
    decal(2, 24, 658, 103);
  }
  if (entries.length >= 3) {
    page();
    write("Inside this book", 34, true, true);
    entries.forEach((s, i) =>
      write(
        String(i + 1).padStart(2, "0") + "    " + s.respondent.name,
        24,
        false,
        true,
        true,
      ),
    );
    if (y < 530) decal(3, 191, y + 28, 210);
  }
  entries.forEach((s, i) => {
    chapter = "MEMORY   " + (i + 1);
    page();
    const short =
      s.answers.filter((a) => a.text || a.photos.length).length === 1 &&
      !s.message &&
      s.photos.length === 1 &&
      s.answers.every(
        (a) =>
          !a.photos.length && a.text.length <= 140 && a.question.length <= 54,
      ) &&
      s.respondent.name.length <= 20;
    write("From " + s.respondent.name, short ? 34 : 28, true, true);
    write(new Date(s.created).toISOString().slice(0, 10), 12, false, true);
    gallery(s.photos, short ? 268 : 210);
    for (const a of s.answers) {
      if (!a.text && !a.photos.length) continue;
      room(96);
      write(a.question, 19, true, short);
      if (a.text) write(a.text, 22, false, short, true);
      gallery(a.photos);
    }
    if (s.message) {
      room(94);
      write("A personal note", 18, true);
      write(s.message, 22, false, false, true);
    }
  });
  chapter = "";
  page();
  decal(3, 180, 154, 235);
  y = 410;
  write("Thank you ♥", 36, true, true);
  write("For all the memories we share.", 28, false, true, true);
  doc.end();
}
