import { fetchMedia, release } from "./vault.js";

// Work from the selected owner-only entries. Never send decrypted data to a PDF endpoint.
export async function makeBook(book, ids, api, openEntry) {
  if (!ids.length || ids.length > 150)
    throw Error("Choose between 1 and 150 responses per book.");
  const { id, title, theme, display } = book,
    entries = [],
    images = [];
  let size = 0,
    characters = 0;
  async function prepare(url) {
    const file = url.startsWith("blob:")
      ? await (await fetch(url)).blob()
      : await fetchMedia(url);
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const jpeg = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88),
    );
    canvas.width = 0;
    if (!jpeg) throw Error("Couldn't prepare this photo.");
    size += jpeg.size;
    if (size > 80000000 || images.length >= 120)
      throw Error("Choose fewer entries for this volume.");
    images.push(await jpeg.arrayBuffer());
    return String(images.length - 1);
  }
  async function prepareList(urls) {
    const list = [];
    for (const url of urls) list.push({ ref: await prepare(url) });
    return list;
  }
  const cover = book.cover ? await prepare(book.cover) : null;
  for (const sid of ids) {
    const s = await openEntry(await api("/books/" + id + "/entries/" + sid));
    try {
      const answers = [];
      for (const a of s.answers)
        answers.push({ ...a, photos: await prepareList(a.photos) });
      const entry = {
        created: s.created,
        respondent: { name: s.name },
        message: s.message,
        photos: await prepareList(s.attachments),
        answers,
      };
      characters += JSON.stringify(entry).length;
      if (characters > 2000000)
        throw Error("Choose fewer entries for this volume.");
      entries.push(entry);
    } finally {
      release(s);
    }
  }
  return renderBook({ title, theme, display, cover }, entries, images);
}

export function renderBook(book, entries, images) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./pdf.js", import.meta.url), {
      type: "module",
    });
    const timer = setTimeout(() => finish(null), 90000);
    function finish(blob) {
      clearTimeout(timer);
      worker.terminate();
      if (blob instanceof Blob) resolve(blob);
      else
        reject(
          Error("Couldn’t build your PDF on this device. Try fewer responses."),
        );
    }
    worker.onmessage = (e) => finish(e.data);
    worker.onerror = () => finish(null);
    worker.postMessage({ book, entries, images }, images);
  });
}
