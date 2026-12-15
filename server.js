import "dotenv/config";
import { postgresURL } from "./database.js";
import express from "express";
import { PrismaClient } from "@prisma/client";
import crypto from "node:crypto";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import helmet from "helmet";
import cookie from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import sharp from "sharp";
import { z } from "zod";
import mail from "nodemailer";
import { v2 as cloud } from "cloudinary";

const env = process.env,
  hosted = env.VERCEL === "1",
  prod = hosted || env.NODE_ENV === "production",
  database = hosted ? postgresURL(env) : env.DATABASE_URL,
  mailReady = !!(env.SMTP_URL && env.FROM),
  preview = !prod && !env.SMTP_URL,
  port = Number(env.PORT || 3000),
  origin = (
    env.ORIGIN ||
    (hosted
      ? "https://" + (env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL)
      : "http://localhost:" + port)
  ).replace(/\/$/, ""),
  dir = env.MEDIA_DIR || "media";
if (
  prod &&
  !hosted &&
  (!origin.startsWith("https://") ||
    !env.CLOUDINARY_URL ||
    !env.SMTP_URL ||
    !env.FROM ||
    !env.CONTACT)
)
  throw Error("Production configuration incomplete");
const db = new PrismaClient(database ? { datasourceUrl: database } : {}),
  app = express(),
  secret =
    env.IMAGE_SIGNING_KEY ||
    (hosted && env.CLOUDINARY_URL
      ? crypto
          .createHmac("sha256", env.CLOUDINARY_URL)
          .update("MemoryNest image links")
          .digest()
      : crypto.randomBytes(32)),
  random = () => crypto.randomBytes(24).toString("hex"),
  digest = (s) => crypto.createHash("sha256").update(s).digest("hex");
const check = (ok, msg = "Invalid request", status = 400) => {
  if (!ok) throw Object.assign(new Error(msg), { status });
};
const limit = (limit, windowMs = 600000) =>
  rateLimit({
    limit,
    windowMs,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Please try again later." },
  });
const max = Number(env.MAX_PHOTOS || 16),
  mb = hosted ? Math.min(4, Number(env.MAX_MB || 4)) : Number(env.MAX_MB || 8),
  responseMB = Math.min(mb, 4),
  upload = multer({
    limits: {
      fileSize: mb * 1048576 + 29, // Multer truncates when the threshold is reached.
      files: max,
      fields: 1,
      fieldSize: 1000000,
    },
  }).any();
if (!hosted) await fs.mkdir(dir, { recursive: true });
app.set("trust proxy", Number(env.PROXY_HOPS || (hosted ? 1 : 0)));
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "connect-src": ["'self'", "blob:"],
        "img-src": ["'self'", "blob:", "data:"],
        "frame-src": ["'self'", "blob:"],
        "object-src": ["'self'", "blob:"],
        "upgrade-insecure-requests": prod ? [] : null,
      },
    },
    strictTransportSecurity: prod ? undefined : false,
  }),
  cookie(),
  express.json({ limit: "1mb" }),
);
app.use((q, r, next) => {
  if (prod && !hosted && !q.secure) return r.redirect(308, origin + q.path);
  if (q.path !== "/" && !["/sitemap.xml", "/robots.txt"].includes(q.path))
    r.set("X-Robots-Tag", "noindex, nofollow");
  if (q.path.startsWith("/api")) r.set("Cache-Control", "private,no-store");
  if (q.method !== "GET" && q.method !== "HEAD")
    check(
      q.get("X-Nest") === "1" &&
        (!q.get("origin") ||
          q.get("origin") === origin ||
          (hosted && q.get("origin") === "https://" + q.get("host")) ||
          (!prod && new URL(q.get("origin")).host === q.get("host"))),
      "Origin rejected",
      403,
    );
  next();
});
if (!prod && env.SOURCE_ARCHIVE === "1")
  app.get("/source.zip", (q, r) => r.download("work/MemoryNest.zip"));
app.get(["/health", "/api/health"], async (q, r) => {
  if (hosted && !database)
    return r.status(503).json({ error: "Connect Prisma Postgres in Vercel." });
  await db.user.findFirst({ select: { id: true } });
  r.json({ ok: true });
});
app.get("/api/config", (q, r) =>
  r.json({
    source: !prod && env.SOURCE_ARCHIVE === "1",
    preview,
    hosted,
    databaseReady: !hosted || !!database,
    signupReady: !hosted || (!!database && mailReady),
    contact: env.CONTACT,
    mb,
    responseMB,
    max,
    questions: +env.MAX_QUESTIONS || 80,
  }),
);
app.use("/api", limit(1500), async (q, r, next) => {
  if (hosted && !database)
    return r.status(503).json({
      error:
        "Accounts are unavailable. Connect Prisma Postgres in Vercel and redeploy.",
    });
  if (q.cookies.sid) {
    const s = await db.session.findUnique({
      where: { id: digest(q.cookies.sid) },
      include: { user: true },
    });
    if (s && (preview || s.user.verified) && s.expires > new Date())
      q.user = s.user;
  }
  next();
});
const auth = (q, r, next) => {
  check(q.user, "Please log in", 401);
  next();
};
const str = (n = 100) => z.string().trim().min(1).max(n),
  email = z.string().trim().email().max(254).toLowerCase(),
  password = z.string().min(10).max(128);
async function hash(p, s = random()) {
  return (
    s +
    "-" +
    (await promisify(crypto.scrypt)(password.parse(p), s, 64)).toString("hex")
  );
}
async function send(u, action) {
  const token = random(),
    url = origin + "/" + action + "#" + token;
  await db.user.update({
    where: { id: u.id },
    data: {
      token: digest(action + token),
      expires: new Date(Date.now() + 3600000),
    },
  });
  await mail.createTransport(env.SMTP_URL).sendMail({
    from: env.FROM,
    to: u.email,
    subject:
      action === "verify"
        ? "Verify your MemoryNest email"
        : "Reset your MemoryNest password",
    text: "Open this link within one hour: " + url,
  });
  return {};
}
app.post("/api/auth/:op", limit(16), async (q, r) => {
  const { op } = q.params,
    b = q.body || {};
  if (op === "logout") {
    await db.session.deleteMany({ where: { id: digest(q.cookies.sid || "") } });
    return r.clearCookie("sid").json({});
  }
  if (preview && ["verify", "reset", "forgot"].includes(op))
    return r.json({ preview: true });
  if (["verify", "reset"].includes(op)) {
    const token = digest(op + str().parse(b.token)),
      data =
        op === "verify"
          ? { verified: true }
          : {
              hash: await hash(b.password),
              verified: true,
              sessions: { deleteMany: {} },
            };
    await db.user
      .update({
        where: { token, expires: { gt: new Date() } },
        data: { ...data, token: null, expires: null },
      })
      .catch(() => check(false, "Link invalid or expired. Request another."));
    return r.json({});
  }
  const address = email.parse(b.email),
    u = await db.user.findUnique({ where: { email: address } });
  if (
    hosted &&
    !mailReady &&
    (["signup", "forgot"].includes(op) || (op === "login" && u && !u.verified))
  )
    return r.status(503).json({
      error:
        "Email verification is unavailable. The site owner must set SMTP_URL and FROM in Vercel.",
    });
  if (op === "forgot") return r.json(u ? await send(u, "reset") : {});
  if (op === "signup") {
    check(
      !u,
      "Email already registered. Try logging in or resetting your password.",
    );
    const account = await db.user.create({
      data: {
        name: str().parse(b.name),
        email: address,
        hash: await hash(b.password),
      },
    });
    if (!preview)
      return r.json({ verify: true, ...(await send(account, "verify")) });
    return startSession(account, r);
  }
  check(
    op === "login" &&
      u &&
      crypto.timingSafeEqual(
        Buffer.from(await hash(b.password, u.hash.split("-")[0])),
        Buffer.from(u.hash),
      ),
    "Invalid email or password",
  );
  if (!preview && !u.verified)
    return r.json({ verify: true, ...(await send(u, "verify")) });
  return startSession(u, r);
});
async function startSession(u, r) {
  const sid = random(),
    expires = new Date(Date.now() + 604800000);
  await db.session.create({ data: { uid: u.id, id: digest(sid), expires } });
  r.cookie("sid", sid, {
    httpOnly: true,
    sameSite: "lax",
    secure: prod,
    expires,
  }).json({ signedIn: true });
}
const sign = (s) => crypto.createHmac("sha256", secret).update(s).digest("hex");
function link(ref, uid) {
  if (!ref) return null;
  const t = Date.now() + 900000;
  return "/api/image/" + ref + "?t=" + t + "&s=" + sign([ref, uid, t].join());
}
async function read(ref) {
  if (!env.CLOUDINARY_URL) return fs.readFile(dir + "/" + ref);
  const res = await fetch(
    ref.startsWith("enc_")
      ? cloud.url("nest/" + ref, {
          resource_type: "raw",
          type: "authenticated",
          secure: true,
          sign_url: true,
        })
      : cloud.utils.private_download_url("nest/" + ref, "jpg", {
          type: "authenticated",
          expires_at: Math.floor(Date.now() / 1000) + 90,
        }),
    { signal: AbortSignal.timeout(15000) },
  );
  check(res.ok, "Photo unavailable", 502);
  return Buffer.from(await res.arrayBuffer());
}
app.get("/api/image/:ref", async (q, r) => {
  const { ref } = q.params,
    { s, t } = q.query;
  check(
    +t > Date.now() &&
      [q.user?.id, "public"].some(
        (id) => id && sign([ref, id, t].join()) === s,
      ),
    "Image link expired. Refresh the page.",
    403,
  );
  r.type(ref.startsWith("enc_") ? "application/octet-stream" : "jpg").send(
    await read(ref),
  );
});
async function remove(ref) {
  if (!ref) return;
  try {
    if (env.CLOUDINARY_URL)
      await cloud.uploader.destroy("nest/" + ref, {
        type: "authenticated",
        resource_type: ref.startsWith("enc_") ? "raw" : "image",
        invalidate: true,
      });
    else await fs.unlink(dir + "/" + ref);
  } catch {
    console.error("media cleanup failed", ref);
  }
}
async function save(file, refs) {
  if (!file) return;
  check(file.size <= mb * 1048576, "File too large");
  check(
    !hosted || env.CLOUDINARY_URL,
    "Photo uploads need Cloudinary configuration.",
    400,
  );
  check(
    ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype),
    "Use JPG, PNG or WEBP",
  );
  const img = sharp(file.buffer, { limitInputPixels: 40000000 }),
    meta = await img.metadata().catch(() => null);
  check(meta && ["jpeg", "png", "webp"].includes(meta.format), "Invalid photo");
  const buf = await img
    .rotate()
    .resize(1800, 1800, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "white" })
    .jpeg({ quality: 86 })
    .toBuffer()
    .catch(() => check(false, "Damaged photo"));
  const ref = random();
  if (env.CLOUDINARY_URL)
    await new Promise((resolve, reject) =>
      cloud.uploader
        .upload_stream(
          { public_id: "nest/" + ref, type: "authenticated", overwrite: false },
          (e) => (e ? reject(e) : resolve()),
        )
        .end(buf),
    );
  else await fs.writeFile(dir + "/" + ref, buf);
  refs.push(ref);
  return ref;
}
let active = 0;
function capacity(q, r, next) {
  check(active < 3, "Too many simultaneous uploads. Try again shortly.", 429);
  active++;
  r.once("close", () => active--);
  next();
}
const media = (handler) => async (q, r) => {
  const refs = [];
  try {
    const data = JSON.parse(q.body.data);
    await handler(q, r, data, refs);
  } catch (e) {
    await Promise.all(refs.map(remove));
    throw e;
  }
};
const encoded = z.string().regex(/^[A-Za-z0-9_-]+$/);
const publicKey = encoded.length(87).refine((value) => {
  try {
    const raw = Buffer.from(value, "base64url");
    return (
      raw.length === 65 &&
      raw[0] === 4 &&
      crypto.ECDH.convertKey(raw, "prime256v1").equals(raw)
    );
  } catch {
    return false;
  }
}, "Invalid encryption key");
const getBox = (u) => (u.keyBox ? JSON.parse(u.keyBox) : null);
app.get("/api/keys", auth, (q, r) => r.json({ box: getBox(q.user) }));
app.post("/api/keys", auth, limit(8), async (q, r) => {
  const box = z
    .object({ pub: publicKey, wrapped: encoded.min(180).max(512) })
    .strict()
    .parse(q.body);
  // A password reset or a second tab must never overwrite the owner's key.
  const updated = await db.user.updateMany({
    where: { id: q.user.id, keyBox: null },
    data: { keyBox: JSON.stringify(box) },
  });
  check(updated.count === 1, "Keys already set. Refresh to unlock.", 409);
  r.json({ ok: true });
});
function checkEnvelope(b, owner, files) {
  const box = getBox(owner);
  check(
    box && box.pub === b.pub,
    "This book needs encryption setup. Please refresh or contact the owner.",
  );
  publicKey.parse(b.ephemeral);
  check(
    files.every(
      (f) =>
        f.fieldname === "photos" &&
        f.mimetype === "application/octet-stream" &&
        f.size > 28,
    ),
    "Expected encrypted photos",
  );
  check(
    files.reduce((n, f) => n + f.size - 28, 0) <= responseMB * 1048576,
    "Photos exceed the combined limit.",
  );
}
function ciphertext(value, limit) {
  if (value === "") return "";
  return encoded
    .min(39)
    .max(4 * limit + 40)
    .parse(value);
}
async function storeCipher(file, refs, verify = false) {
  const ref = "enc_" + random() + ".bin";
  if (env.CLOUDINARY_URL) {
    await new Promise((resolve, reject) =>
      cloud.uploader
        .upload_stream(
          {
            public_id: "nest/" + ref,
            type: "authenticated",
            resource_type: "raw",
            overwrite: false,
          },
          (err, result) =>
            err
              ? reject(err)
              : result.public_id === "nest/" + ref
                ? resolve()
                : reject(Error("Unexpected storage ID")),
        )
        .end(file.buffer),
    );
  } else {
    check(!hosted, "Photo storage is not configured.");
    await fs.writeFile(dir + "/" + ref, file.buffer);
  }
  refs.push(ref);
  if (verify)
    check(
      (await read(ref)).equals(file.buffer),
      "Could not verify encrypted upload",
    );
  return ref;
}

const questions = { orderBy: { position: "asc" } },
  details = {
    photos: { orderBy: { position: "asc" } },
    respondent: true,
    answers: {
      orderBy: { position: "asc" },
      include: { photos: { orderBy: { id: "asc" } } },
    },
  };
const view = (b) => ({
  ...b,
  uid: undefined,
  dedication: undefined,
  cover: link(b.cover, "public"),
  questions: b.questions?.map(({ id, text, long, required, photos }) => ({
    id,
    text,
    long,
    required,
    photos,
  })),
});
const page = (q) => ({
  take: 12,
  skip:
    (z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .parse(q.query.page || 1) -
      1) *
    12,
  orderBy: { created: "desc" },
});
const summary = (s) => ({
  id: s.id,
  bid: s.bid,
  encrypted: !!s.ephemeral,
  name: s.respondent.name,
  created: s.created,
  count: s.answers.filter((a) => a.text || a.photos.length).length,
  photos: s.answers.reduce((n, a) => n + a.photos.length, s.photos.length),
});
const brief = {
  photos: { select: { id: true } },
  respondent: true,
  answers: { select: { text: true, photos: { select: { id: true } } } },
};
app.get("/api/me", auth, async (q, r) => {
  const { id: uid, name, email, avatar } = q.user,
    where = { book: { uid } };
  const [books, total, responses, friends, recent] = await Promise.all([
    db.scrapbook.findMany({
      where: { uid },
      ...page(q),
      include: { _count: { select: { submissions: true } } },
    }),
    db.scrapbook.count({ where: { uid } }),
    db.submission.count({ where }),
    db.respondent.groupBy({ by: ["name"], where }),
    db.submission.findMany({
      where,
      take: 4,
      orderBy: { created: "desc" },
      include: brief,
    }),
  ]);
  r.json({
    name,
    email,
    secured: !!q.user.keyBox,
    avatar: link(avatar, uid),
    books: books.map(view),
    total,
    responses,
    friends: friends.length,
    recent: recent.map(summary),
  });
});
app.post(
  "/api/me",
  auth,
  capacity,
  upload,
  media(async (q, r, b, refs) => {
    const avatar = await save(q.files[0], refs);
    await db.user.update({
      where: { id: q.user.id },
      data: { name: str().parse(b.name), avatar },
    });
    if (avatar) await remove(q.user.avatar);
    r.json({});
  }),
);
async function purge(uid, id) {
  const where = { uid, id },
    books = await db.scrapbook.findMany({ where }),
    attached = await db.submissionPhoto.findMany({
      where: { submission: { book: where } },
    }),
    photos = await db.answerPhoto.findMany({
      where: { answer: { submission: { book: where } } },
    });
  if (id) await db.scrapbook.delete({ where: { uid, id } });
  else await db.user.delete({ where: { id: uid } });
  for (const ref of [
    ...books.map((b) => b.cover),
    ...attached.map((p) => p.ref),
    ...photos.map((p) => p.ref),
  ])
    await remove(ref);
}
app.delete("/api/me", auth, async (q, r) => {
  check(
    (await hash(q.body.password, q.user.hash.split("-")[0])) === q.user.hash,
    "Incorrect password",
  );
  await purge(q.user.id);
  await remove(q.user.avatar);
  r.json({});
});
const schema = z.object({
  title: str(120),
  display: str(),
  description: z.string().max(1500),
  closed: z.boolean(),
  theme: z.number().int().min(0).max(6),
  questions: z
    .array(
      z.object({
        text: str(500),
        long: z.boolean(),
        required: z.boolean(),
        photos: z.number().int().min(0).max(5).default(0),
      }),
    )
    .min(1)
    .max(+env.MAX_QUESTIONS || 80),
});
async function owned(q, r, next) {
  q.book = await db.scrapbook.findUnique({
    where: { id: q.params.id, uid: q.user.id },
    include: { questions },
  });
  check(q.book, "Scrapbook unavailable", 404);
  next();
}
app.use("/api/books", auth);
app.use("/api/books/:id", owned);
app.post(
  ["/api/books", "/api/books/:id"],
  capacity,
  upload,
  media(async (q, r, b, refs) => {
    check(q.user.keyBox, "Set up encryption first.");
    const { questions: list, ...rest } = schema.parse(b),
      old = q.book;
    const data = {
      ...rest,
      cover: await save(q.files[0], refs),
      questions: { create: list.map((a, position) => ({ ...a, position })) },
    };
    const result = old
      ? await db.scrapbook.update({
          where: { id: old.id, version: z.number().parse(b.version) },
          data: {
            ...data,
            version: { increment: 1 },
            questions: { deleteMany: {}, ...data.questions },
          },
        })
      : await db.scrapbook.create({
          data: { ...data, dedication: "", uid: q.user.id },
        });
    if (old && data.cover) await remove(old.cover);
    r.json({ id: result.id });
  }),
);
app.delete("/api/books/:id", async (q, r) => {
  await purge(q.user.id, q.book.id);
  r.json({});
});
app.get("/api/books/:id", async (q, r) => {
  const where = { bid: q.book.id };
  r.json({
    ...view(q.book),
    legacy: await db.submission.count({ where: { ...where, ephemeral: null } }),
    total: await db.submission.count({ where }),
    entries: (
      await db.submission.findMany({ where, ...page(q), include: brief })
    ).map(summary),
  });
});
app.get("/api/books/:id/entries/:sid", async (q, r) => {
  const s = await db.submission.findUnique({
    where: { id: q.params.sid, bid: q.book.id },
    include: details,
  });
  check(s, "Entry unavailable", 404);
  r.json({
    ...summary(s),
    ephemeral: s.ephemeral,
    nonce: s.nonce,
    theme: q.book.theme,
    message: s.message,
    attachments: s.photos.map((p) => link(p.ref, q.user.id)),
    answers: s.answers.map((a) => ({
      qid: a.qid,
      question: a.question,
      text: a.text,
      photos: a.photos.map((p) => link(p.ref, q.user.id)),
    })),
  });
});
// Old entries remain readable until their owner explicitly migrates each book.
app.post(
  "/api/books/:id/entries/:sid/encrypt",
  capacity,
  upload,
  media(async (q, r, b, refs) => {
    const entry = await db.submission.findUnique({
      where: { id: q.params.sid, bid: q.book.id },
      include: details,
    });
    check(
      entry && !entry.ephemeral && entry.nonce === b.nonce,
      "Entry changed",
      409,
    );
    checkEnvelope(b, q.user, q.files);
    const previous = [
      ...entry.answers.flatMap((a) => a.photos),
      ...entry.photos,
    ];
    check(previous.length === q.files.length, "Missing photos");
    const message = ciphertext(b.message, 3000);
    check(
      Boolean(message) === Boolean(entry.message.trim()),
      "Missing personal message",
    );
    const changes = entry.answers.map((a) => {
      const text = ciphertext(b.answers[a.qid], 8000);
      check(Boolean(text) === Boolean(a.text.trim()), "Missing answer");
      return db.answer.update({ where: { id: a.id }, data: { text } });
    });
    for (const [i, p] of previous.entries()) {
      const ref = await storeCipher(q.files[i], refs, true);
      const table = p.aid ? db.answerPhoto : db.submissionPhoto;
      changes.push(
        table.update({ where: { id: p.id, ref: p.ref }, data: { ref } }),
      );
    }
    await db.$transaction([
      db.submission.update({
        where: { id: entry.id, ephemeral: null },
        data: { message, ephemeral: b.ephemeral },
      }),
      ...changes,
    ]);
    refs.length = 0;
    await Promise.all(previous.map((p) => remove(p.ref)));
    r.json({ ok: true });
  }),
);

app.get("/api/s/:id", async (q, r) => {
  const b = await db.scrapbook.findUnique({
    where: { id: q.params.id },
    include: { questions, owner: { select: { keyBox: true } } },
  });
  check(b, "This scrapbook is unavailable", 404);
  const { owner, ...book } = b;
  r.json({ ...view(book), pub: getBox(owner)?.pub || null });
});
app.post(
  "/api/s/:id",
  limit(20),
  capacity,
  upload,
  media(async (q, r, b, refs) => {
    const bid = q.params.id,
      nonce = z.string().uuid().parse(b.nonce),
      book = await db.scrapbook.findUnique({
        where: { id: bid },
        include: { questions, owner: { select: { keyBox: true } } },
      });
    if (
      await db.submission.findUnique({ where: { bid_nonce: { bid, nonce } } })
    )
      return r.json({ ok: true });
    check(
      book && !book.closed && book.version === b.version,
      "Submissions closed or questions changed. Refresh to check.",
    );
    check(b.consent === true && !b.website, "Please confirm permission");
    checkEnvelope(b, book.owner, q.files);
    const name = str().parse(b.name),
      message = ciphertext(b.message, 3000),
      answers = [];
    for (const a of book.questions) {
      const text = ciphertext(b.answers?.[a.id] ?? "", a.long ? 8000 : 300);
      check(!a.required || text, "Please answer the required questions");
      answers.push({ question: a.text, qid: a.id, position: a.position, text });
    }
    check(
      q.files.length || message.trim() || answers.some((a) => a.text),
      "Please add a memory",
    );
    const photos = [];
    for (const f of q.files)
      photos.push({ ref: await storeCipher(f, refs), position: photos.length });
    await db.$transaction(async (tx) => {
      check(
        await tx.scrapbook.findUnique({
          where: { id: bid, version: b.version, closed: false },
        }),
        "Scrapbook changed",
      );
      await tx.submission.create({
        data: {
          book: { connect: { id: bid } },
          nonce,
          ephemeral: b.ephemeral,
          message,
          respondent: { create: { name, book: { connect: { id: bid } } } },
          answers: { create: answers },
          photos: { create: photos },
        },
      });
    });
    r.json({ ok: true });
  }),
);
app.get("/api/books/:id/selection", async (q, r) =>
  r.json(
    (
      await db.submission.findMany({
        where: { bid: q.book.id },
        include: brief,
        orderBy: { created: "asc" },
      })
    ).map(summary),
  ),
);
app.post("/api/books/:id/pdf", (q, r) =>
  r.status(410).json({ error: "Refresh to create your PDF on this device." }),
);
app.use("/api", (q, r) => r.status(404).json({ error: "Not found" }));
app.get("/robots.txt", (q, r) =>
  r
    .type("text")
    .send(
      "User-agent: *\nAllow: /$\nDisallow: /api/\nSitemap: " +
        origin +
        "/sitemap.xml",
    ),
);
app.get("/sitemap.xml", (q, r) =>
  r
    .type("xml")
    .send(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
        origin +
        "/</loc></url></urlset>",
    ),
);
app.use("/assets", express.static("dist/assets"));
for (const image of ["laugh", "summer", "friends", "beach", "sunset", "campus"])
  app.get("/" + image + ".jpg", (q, r) =>
    r.sendFile(image + ".jpg", { root: "dist" }),
  );
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
app.get("/{*path}", async (q, r) => {
  const b =
    (!hosted || database) && q.path.startsWith("/s/")
      ? await db.scrapbook.findUnique({ where: { id: q.path.slice(3) } })
      : null;
  const title = escape(
      b?.title || "MemoryNest | Digital Friendship Scrapbooks",
    ),
    description = escape(
      b?.description ||
        "Share stories and photos, and create a friendship memory book.",
    ),
    url = origin + (b ? q.path : "/");
  const meta =
    '<link rel="canonical" href="' +
    escape(url) +
    '"><meta property="og:title" content="' +
    title +
    '"><meta property="og:url" content="' +
    escape(url) +
    '"><meta property="og:type" content="website"><meta property="og:description" content="' +
    description +
    '"><meta property="og:image" content="' +
    origin +
    '/laugh.jpg"><script type="application/ld+json">' +
    JSON.stringify({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "MemoryNest",
      url: origin,
    }) +
    "</script>";
  r.send(
    (await fs.readFile("dist/index.html", "utf8")).replace(
      "<!--META-->",
      () => meta,
    ),
  );
});
app.use((e, q, r, next) => {
  const status =
    e.status ||
    (e instanceof z.ZodError ||
    e instanceof multer.MulterError ||
    e instanceof SyntaxError
      ? 400
      : e.code === "P2002" || e.code === "P2025"
        ? 409
        : 500);
  if (status >= 500) {
    console.error(new Date(), e.name, prod ? e.code : e.stack);
    if (env.ALERT_URL)
      fetch(env.ALERT_URL, {
        method: "POST",
        body: "MemoryNest server error",
      }).catch(() => {});
  }
  r.status(status).json({
    error:
      status >= 500
        ? "Something went wrong. Please retry."
        : status === 409
          ? "Record changed or already saved. Refresh to check."
          : e.issues?.[0]?.message || e.message,
  });
});
if (!hosted)
  setInterval(async () => {
    try {
      await db.session.deleteMany({ where: { expires: { lt: new Date() } } });
      await db.pDFExportJob.deleteMany({
        where: { created: { lt: new Date(Date.now() - 86400000) } },
      });
    } catch {
      console.error("cleanup failed");
    }
  }, 3600000).unref();
export default app;
if (!hosted)
  app.listen(port, "0.0.0.0", () => console.log("MemoryNest listening", port));
