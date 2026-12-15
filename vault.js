// v1: each response has an ephemeral P-256 key. The recipient's private
// key is stored only in AES-GCM wrapped form, under a random offline code.
const curve = { name: "ECDH", namedCurve: "P-256" };
const utf = (s) => new TextEncoder().encode(s);
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
function encode(data) {
  let s = "",
    a = new Uint8Array(data);
  for (let i = 0; i < a.length; i += 8192)
    s += String.fromCharCode(...a.subarray(i, i + 8192));
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
const decode = (s) =>
  Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
export async function fingerprint(pub) {
  return encode(await crypto.subtle.digest("SHA-256", decode(pub)));
}
const exportPublic = async (key) =>
  encode(await crypto.subtle.exportKey("raw", key));
async function seal(key, input, label) {
  const iv = random(12);
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: utf(label) },
    key,
    input,
  );
  const bytes = new Uint8Array(12 + data.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(data), 12);
  return bytes;
}
async function open(key, bytes, label) {
  return crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.subarray(0, 12), additionalData: utf(label) },
    key,
    bytes.subarray(12),
  );
}
const recoveryKey = (code) =>
  crypto.subtle.importKey("raw", decode(code.trim()), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
export async function makeBox() {
  const pair = await crypto.subtle.generateKey(curve, true, ["deriveBits"]);
  const code = encode(random(32)),
    pub = await exportPublic(pair.publicKey);
  const wrapped = encode(
    await seal(
      await recoveryKey(code),
      await crypto.subtle.exportKey("pkcs8", pair.privateKey),
      "nest/key/v1/" + pub,
    ),
  );
  return { code, box: { pub, wrapped } };
}
async function derive(priv, pub, context) {
  const peer = await crypto.subtle.importKey(
    "raw",
    decode(pub),
    curve,
    false,
    [],
  );
  const secret = await crypto.subtle.deriveBits(
    { name: "ECDH", public: peer },
    priv,
    256,
  );
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: utf(context),
      info: utf("MemoryNest/response/v1"),
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
let local;
export function lock() {
  local = null;
  sessionStorage.removeItem("nest-v1");
}
export async function unlock(box, code) {
  try {
    const bytes = await open(
      await recoveryKey(code),
      decode(box.wrapped),
      "nest/key/v1/" + box.pub,
    );
    const priv = await crypto.subtle.importKey("pkcs8", bytes, curve, false, [
      "deriveBits",
    ]);
    // Confirm that the public key will encrypt to this private key before activation.
    const test = await crypto.subtle.generateKey(curve, false, ["deriveBits"]);
    const proof = await seal(
      await derive(test.privateKey, box.pub, "proof"),
      random(16),
      "proof",
    );
    await open(
      await derive(priv, await exportPublic(test.publicKey), "proof"),
      proof,
      "proof",
    );
    local = { priv, pub: box.pub };
  } catch {
    throw Error(
      "This code could not unlock your responses. Check your saved recovery code.",
    );
  }
}
export function remember(code) {
  sessionStorage.setItem("nest-v1", code.trim());
}
export async function resume(box) {
  const code = sessionStorage.getItem("nest-v1");
  if (!box || !code) return false;
  try {
    await unlock(box, code);
    return true;
  } catch {
    lock();
    return false;
  }
}
const context = (bid, nonce, pub) => JSON.stringify([bid, nonce, pub]);
export async function encryptEntry(pub, bid, b, files, verify = false) {
  const pair = await crypto.subtle.generateKey(curve, false, ["deriveBits"]);
  const ephemeral = await exportPublic(pair.publicKey),
    ctx = context(bid, b.nonce, pub);
  const key = await derive(pair.privateKey, pub, ctx);
  const checkKey = verify ? await derive(local.priv, ephemeral, ctx) : null;
  async function wrap(data, label) {
    const bytes = await seal(key, data, label);
    if (checkKey) {
      const restored = new Uint8Array(await open(checkKey, bytes, label));
      if (
        restored.length !== data.length ||
        restored.some((v, i) => v !== data[i])
      )
        throw Error("Encryption check failed.");
    }
    return bytes;
  }
  const text = async (s, label) =>
    s?.trim() ? encode(await wrap(utf(s), label)) : "";
  const answers = {};
  for (const [qid, s] of Object.entries(b.answers))
    answers[qid] = await text(s, "answer/" + qid);
  const photos = [];
  for (const [i, file] of files.entries()) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    photos.push(
      new Blob([await wrap(bytes, "photo/" + i)], {
        type: "application/octet-stream",
      }),
    );
  }
  const data = {
    name: b.name,
    nonce: b.nonce,
    consent: b.consent,
    version: b.version,
    website: b.website,
    ephemeral,
    pub,
    answers,
    message: await text(b.message, "note"),
  };
  return { data, photos };
}
export async function checkedImage(blob) {
  const a = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const starts = (...bytes) => bytes.every((v, i) => a[i] === v);
  const type = starts(255, 216, 255)
    ? "image/jpeg"
    : starts(137, 80, 78, 71, 13, 10, 26, 10)
      ? "image/png"
      : starts(82, 73, 70, 70) && String.fromCharCode(...a.slice(8)) === "WEBP"
        ? "image/webp"
        : null;
  if (!type) throw Error("Use a valid JPG, PNG or WEBP image.");
  const image = blob.slice(0, blob.size, type);
  const bitmap = await createImageBitmap(image);
  const pixels = bitmap.width * bitmap.height;
  bitmap.close();
  if (pixels > 40000000) throw Error("Choose a photo below 40 megapixels.");
  return image;
}
export async function fetchMedia(url) {
  if (!/^\/api\/image\/[a-z0-9_.-]+\?/i.test(url))
    throw Error("Invalid photo link.");
  const res = await fetch(url, { redirect: "error", cache: "no-store" });
  if (!res.ok) throw Error("Photo unavailable. Refresh and try again.");
  return res.blob();
}
export async function decryptEntry(s) {
  if (!s.ephemeral) return s;
  if (!local) throw Error("Unlock your scrapbook first.");
  const created = [];
  try {
    const key = await derive(
      local.priv,
      s.ephemeral,
      context(s.bid, s.nonce, local.pub),
    );
    const text = async (s, label) =>
      s ? new TextDecoder().decode(await open(key, decode(s), label)) : "";
    let i = 0;
    async function images(urls) {
      const out = [];
      for (const url of urls) {
        const data = await fetchMedia(url);
        const raw = await open(
          key,
          new Uint8Array(await data.arrayBuffer()),
          "photo/" + i++,
        );
        const object = URL.createObjectURL(await checkedImage(new Blob([raw])));
        created.push(object);
        out.push(object);
      }
      return out;
    }
    const answers = [];
    for (const a of s.answers)
      answers.push({
        ...a,
        text: await text(a.text, "answer/" + a.qid),
        photos: await images(a.photos),
      });
    return {
      ...s,
      answers,
      message: await text(s.message, "note"),
      attachments: await images(s.attachments),
    };
  } catch {
    for (const url of created) URL.revokeObjectURL(url);
    throw Error("Couldn’t verify or open this memory. Refresh and try again.");
  }
}
export const photoLinks = (s) => [
  ...s.answers.flatMap((a) => a.photos),
  ...s.attachments,
];
export function release(s) {
  if (s?.ephemeral)
    for (const url of photoLinks(s))
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
}
