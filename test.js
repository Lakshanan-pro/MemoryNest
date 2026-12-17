import { spawn, execFileSync as exec } from "node:child_process";
import fs from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import sharp from "sharp";
const dir = fs.mkdtempSync("/tmp/nest-"),
  url = "http://localhost:3217",
  env = {
    ...process.env,
    PORT: "3217",
    MAX_MB: "4",
    DATABASE_URL: "file:" + dir + "/test.db",
    MEDIA_DIR: dir,
    NODE_ENV: "test",
    ORIGIN: url,
    CLOUDINARY_URL: "",
    SMTP_URL: "",
    XDG_CACHE_HOME: "/tmp/cache",
  };
fs.closeSync(fs.openSync(dir + "/test.db", "a"));
exec("node_modules/.bin/prisma", ["migrate", "deploy"], { env });
const server = spawn("node", ["server.js"], { env, stdio: "inherit" });
let browser,
  cookie = "";
try {
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(url + "/health");
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  async function call(path, data, status = 200, files, guest = false) {
    const headers = { "X-Nest": "1", cookie: guest ? "" : cookie };
    let body;
    if (files) {
      body = new FormData();
      body.append("data", JSON.stringify(data));
      for (const [key, buf] of files)
        body.append(key, new Blob([buf], { type: "image/jpeg" }), "a.jpg");
    } else if (data) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(data);
    }
    const r = await fetch(url + "/api" + path, {
      method: data ? "POST" : "GET",
      headers,
      body,
    });
    if (r.status !== status)
      throw Error(path + " " + r.status + " " + (await r.text()));
    if (r.headers.get("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    return r.headers.get("content-type").includes("pdf")
      ? Buffer.from(await r.arrayBuffer())
      : r.json();
  }
  const user = {
    name: "Alex",
    email: "a@example.org",
    password: "testing12345",
  };
  async function register(u) {
    assert((await call("/auth/signup", u)).signedIn);
    await call("/auth/logout", {});
    await call("/auth/login", { ...u, password: "incorrect123" }, 400);
    await call("/auth/login", u);
  }
  await register(user);
  const data = {
    display: "Alex",
    title: "Test",
    description: "Hello",
    theme: 0,
    closed: false,
    questions: [
      { text: "Original question", long: true, required: true, photos: 2 },
    ],
  };
  const { id } = await call("/books", data, 200, []),
    path = "/books/" + id;
  assert.notEqual(id, (await call("/books", data, 200, [])).id);
  const s = "/s/" + id,
    book = await call(s, null, 200, null, true),
    qid = book.questions[0].id;
  assert(!book.uid && !book.entries);
  await call(path, null, 401, null, true);
  const sample = {
    name: "Test",
    nonce: crypto.randomUUID(),
    message: "",
    consent: true,
    answers: { [qid]: "Testing" },
    version: 1,
  };
  await call(s, { ...sample, consent: false }, 400, [], true);
  await call(s, sample, 400, [["photos", Buffer.from("invalid")]], true);
  for (const [i, name] of ["Arun", "Priya", "Kavin", "Divya"].entries()) {
    const b = {
      ...sample,
      nonce: crypto.randomUUID(),
      name,
      answers: {
        [qid]:
          name +
          "Story " +
          (i === 0
            ? "தமிழ் ❤️ 😀 🫶🏽 👩‍👩‍👧‍👦 🇮🇳 💖😂 🥹 🥰 1️⃣ " +
              "long answer ".repeat(520) +
              "FinalLine"
            : ""),
      },
    };
    const buf = await sharp({
      create: { width: 110 + i, height: 80, channels: 3, background: "pink" },
    })
      .jpeg()
      .toBuffer();
    if (i === 0) {
      await call(
        s,
        b,
        400,
        [
          ["photos", Buffer.alloc(3 * 1048576)],
          ["photos", Buffer.alloc(1048577)],
        ],
        true,
      );
      await call(s, b, 400, [[qid, buf]], true);
    }
    const image = i === 0 ? Buffer.concat([buf], 4 * 1048576) : buf;
    const batch = Array.from({ length: i === 1 ? 6 : i === 3 ? 2 : 1 }, () => [
      "photos",
      image,
    ]);
    await call(s, b, 200, batch, true);
    await call(s, b, 200, [], true);
  }
  assert.equal((await call(path)).total, 4);
  await call(
    path,
    {
      ...data,
      version: 1,
      questions: [{ ...data.questions[0], text: "Edited question" }],
    },
    200,
    [],
  );
  const entries = await call(path + "/selection");
  assert.equal(entries.length, 4);
  const detail = await call(path + "/entries/" + entries[0].id);
  assert.equal(detail.ephemeral, null);
  assert(detail.answers[0].text.includes("Story"));
  assert.equal(detail.answers[0].question, "Original question");
  assert.equal((await fetch(url + detail.attachments[0])).status, 403);
  const ids = entries.filter((e) => e.name !== "Kavin").map((e) => e.id);
  await call(path + "/pdf", { ids }, 410);
  await call("/keys", {}, 404);
  await call(s, { ...sample, ephemeral: "obsolete" }, 400, [], true);
  console.log(
    "Auth, unique links, private uploads, snapshots and duplicates passed",
  );
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(30000);
  p.on("pageerror", console.error);
  await p.context().addCookies([{ name: "sid", value: cookie.slice(4), url }]);
  const homepage = await (await fetch(url)).text();
  assert.match(homepage, /<title>MemoWeave .*Digital Scrapbook/);
  assert(
    homepage.includes("application/ld+json") &&
      homepage.includes('rel="canonical"'),
  );
  assert(
    (await (await fetch(url + "/sitemap.xml")).text()).includes(
      "/scrapbook-questions",
    ),
  );
  assert((await (await fetch(url + s)).text()).includes("noindex"));
  await p.goto(url + "/scrapbook-questions");
  assert.equal(await p.locator(".guide li").count(), 24);
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await p.getByRole("button", { name: "Copy question 1", exact: true }).click();
  await p.getByText("Copied!").waitFor();
  assert(
    (await p.evaluate(() => navigator.clipboard.readText())).includes(
      "first spoke",
    ),
  );
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  console.log(
    "Search metadata, private link exclusion and mobile prompt copying passed",
  );
  for (const dest of ["/", s, path]) {
    await p.goto(url + dest);
    await p.waitForSelector(
      dest === "/" ? ".hero" : dest === s ? "form" : "article",
    );
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  const demoPage = await browser.newPage({
    viewport: { width: 375, height: 780 },
  });
  await demoPage.goto(url + "/#sample");
  await demoPage.locator(".samplePage[width]").waitFor();
  assert.equal(await demoPage.locator(".samplePage").count(), 1);
  await demoPage.getByLabel("Next page").click();
  await demoPage.getByText("2 / 6", { exact: true }).waitFor();
  await demoPage.getByRole("button", { name: "Spooky Nights" }).click();
  await demoPage.locator(".spooky .samplePage[width]").waitFor();
  assert(
    await demoPage.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth <=
        document.querySelector("dialog").clientWidth,
    ),
  );
  const sampleFile = dir + "/sample.pdf";
  const saveSample = demoPage.waitForEvent("download");
  await demoPage.getByText("Download sample PDF").click();
  await (await saveSample).saveAs(sampleFile);
  const sampleText = exec("pdftotext", [sampleFile, "-"]).toString();
  assert.match(sampleText, /School Days Forever/);
  assert.match(sampleText, /Spooky Nights/);
  assert.match(sampleText.replace(/\s/g, ""), /MEMOWEAVE/);
  assert.match(sampleText, /Priya/);
  await demoPage.close();
  console.log(
    "Mobile sample page turns, theme switching and PDF download passed",
  );
  await p.getByText("Share Scrapbook").click();
  const wa = new URL(
    await p.getByText("WhatsApp").getAttribute("href"),
  ).searchParams.get("text");
  assert(wa.startsWith("Hey! It's Alex here. 💖"));
  assert(wa.includes("called *Test* and I'd love"));
  assert(wa.endsWith("🔗 " + url + s));
  const email = new URL(
    await p.getByText("Email", { exact: true }).getAttribute("href"),
  ).searchParams.get("body");
  assert.equal(email, wa.replace("*Test*", "Test"));
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.getByText("Download as Book").click();
  await p.waitForSelector(".choose");
  assert.equal(await p.locator("input:checked").count(), 4);
  await p.getByText(/Kavin/).click();
  assert.equal(await p.locator("input:checked").count(), 3);
  const requests = [];
  p.on("request", (r) => requests.push(r.url()));
  await p.getByText("Preview Book").click();

  await p.waitForSelector("iframe");
  assert.equal(requests.filter((x) => x.includes("/entries/")).length, 3);
  assert(!requests.some((x) => x.endsWith("/pdf")));
  const result = Buffer.from(
    await p.evaluate(async () =>
      Array.from(
        new Uint8Array(
          await (
            await fetch(document.querySelector("iframe").src)
          ).arrayBuffer(),
        ),
      ),
    ),
  );
  if (process.env.CAPTURE) {
    await p.waitForTimeout(1200);
    await p.screenshot({ path: "work/preview.png" });
  }
  const download = p.waitForEvent("download");
  await p.getByText("Download PDF").click();
  const file = dir + "/book.pdf";
  await (await download).saveAs(file);
  assert.deepEqual(fs.readFileSync(file), result);
  const text = exec("pdftotext", [file, "-"]).toString();
  assert.doesNotMatch(text, /A dedication/i);
  assert.match(text.replace(/\s/g, ""), /MOMENTSTHATSTAY/);
  for (const word of ["ArunStory", "PriyaStory", "DivyaStory", "FinalLine"])
    assert(text.includes(word), word);
  assert(!text.includes("Kavin"));
  assert.doesNotMatch(text, /Twemoji|creativecommons|Twitter/);
  assert.match(exec("pdfinfo", [file]).toString(), /Twemoji contributors/);
  assert.match(text, /Thank you/);
  const fontsUsed = exec("pdffonts", [file]).toString();
  assert.match(fontsUsed, /Caveat/);
  assert.doesNotMatch(fontsUsed, /NotoEmoji/);

  const pictures = exec("pdfimages", ["-list", file])
    .toString()
    .trim()
    .split("\n")
    .slice(2)
    .map((l) => l.trim().split(/\s+/));
  assert.deepEqual(
    pictures.map((row) => +row[3]),
    [110, 111, 111, 111, 111, 111, 111, 113, 113],
  );
  for (const width of ["111", "113"]) {
    assert.equal(
      new Set(pictures.filter((row) => row[3] === width).map((row) => row[0]))
        .size,
      1,
    );
  }
  console.log("Six-photo and two-photo groups each fit on a single page");
  assert.equal((await call(path)).total, 4);
  await register({ ...user, email: "b@example.org" });
  await call(path + "/pdf", { ids }, 404);
  await call(path + "/entries/" + entries[0].id, null, 404);
  console.log(
    "Mobile, sharing, PDF selection, all four retained, access checks passed",
    file,
  );
  const guest = await browser.newPage({
    viewport: { width: 375, height: 780 },
  });
  guest.setDefaultTimeout(8000);
  await guest.goto(url + "/signup");
  await guest.getByLabel("Name").fill("Taylor");
  await guest.getByLabel("Email").fill("t@example.org");
  await guest.locator("#password").fill(user.password);
  const passwordField = guest.locator("#password");
  await guest.getByRole("button", { name: "Show password" }).click();
  assert.equal(await passwordField.getAttribute("type"), "text");
  assert.equal(await passwordField.inputValue(), user.password);
  await guest.getByRole("button", { name: "Hide password" }).click();
  assert.equal(await passwordField.getAttribute("type"), "password");
  await guest.getByRole("button", { name: "Sign Up" }).click();
  await guest.getByText("Log out").click();
  await guest.locator("nav").getByText("Log In").click();
  await guest.getByLabel("Email").fill("t@example.org");
  await guest.locator("#password").fill(user.password);
  await guest.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await guest.getByRole("button", { name: "Show password" }).click();
  await guest.getByRole("button", { name: "Copy password" }).click();
  await guest.getByText("Password copied").waitFor();
  assert.equal(
    await guest.evaluate(() => navigator.clipboard.readText()),
    user.password,
  );
  assert((await guest.screenshot()).length > 0);
  await guest.getByRole("button", { name: "Hide password" }).click();
  assert.equal(await guest.locator(".copy-password").count(), 0);
  await guest.getByRole("button", { name: "Log In" }).click();
  await guest.getByText("Create scrapbook").click();
  await guest.getByLabel("Scrapbook title").fill("Best friends");
  assert.equal(await guest.getByLabel(/dedication/i).count(), 0);
  await guest
    .getByRole("heading", { name: "Choose your scrapbook theme" })
    .waitFor();
  await guest.getByRole("button", { name: "Spooky Nights" }).click();
  await guest.getByText("Moments That Stay", { exact: true }).waitFor();
  await guest.getByRole("button", { name: "Create scrapbook" }).click();
  await guest.getByText("Share Scrapbook").click();
  const share = await guest.getByLabel("Share link").inputValue();
  const profile = dir + "/draft-browser";
  const launchDraftBrowser = () =>
    chromium.launchPersistentContext(profile, {
      executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
      args: ["--no-sandbox"],
    });
  const first = await launchDraftBrowser();
  try {
    const page = await first.newPage();
    await page.goto(share);
    await page.getByLabel("Your display name").fill("Robin");
    await page.getByLabel("Personal message (optional)").fill("My note");
    await page.locator("textarea").first().fill("So happy!");
  } finally {
    await first.close();
  }
  const reopened = await launchDraftBrowser();
  try {
    const page = await reopened.newPage();
    await page.goto(url + s);
    assert.equal(await page.getByLabel("Your display name").inputValue(), "");
    await page.goto(share);
    assert.equal(
      await page.getByLabel("Your display name").inputValue(),
      "Robin",
    );
    assert.equal(
      await page.getByLabel("Personal message (optional)").inputValue(),
      "My note",
    );
    assert.equal(
      await page.locator("textarea").first().inputValue(),
      "So happy!",
    );
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByText("Clear draft").click();
    await page.reload();
    assert.equal(await page.getByLabel("Your display name").inputValue(), "");
    console.log("Draft browser restart, isolation and clearing passed");
  } finally {
    await reopened.close();
  }
  const friend = await browser.newPage({
    viewport: { width: 375, height: 780 },
  });
  friend.setDefaultTimeout(8000);
  await friend.goto(share);
  await friend.getByLabel("Your display name").fill("Robin");
  await friend.locator("textarea").first().fill("So happy!");
  const upload = friend.locator("input[type=file]");
  assert.equal(await upload.count(), 1);
  assert.equal(await friend.locator(".prompt input[type=file]").count(), 0);
  const oneMB = Buffer.alloc(1048576);
  fs.readFileSync("public/laugh.jpg").copy(oneMB);
  const photo = (name) => ({ name, mimeType: "image/jpeg", buffer: oneMB });
  await upload.setInputFiles(["a.jpg", "b.jpg", "c.jpg", "d.jpg"].map(photo));
  await friend.getByText("4 MB of 4 MB used").waitFor();
  await upload.setInputFiles(photo("extra.jpg"));
  await friend.getByText(/Over the limit by 1 MB/).waitFor();
  assert(await friend.getByText("Review answers").isDisabled());
  await friend.getByRole("button", { name: "Remove extra.jpg" }).click();
  assert.equal(await friend.locator(".file-item").count(), 4);
  assert(
    await friend.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const permission = friend.locator("input[type=checkbox]");
  assert(await permission.isChecked());
  await permission.uncheck();
  await friend.getByText("Review answers").click();
  assert(!(await permission.isChecked()));
  assert(await friend.getByText("Submit memories").isDisabled());
  await friend.getByText("Edit answers").click();
  assert(!(await permission.isChecked()));
  await permission.check();
  await friend.getByText("Review answers").click();
  assert.equal(await friend.locator(".file-item").count(), 4);
  assert.equal(await friend.getByText("Want your own scrapbook?").count(), 0);
  await friend.getByText("Submit memories").click();
  await friend.getByText(/added successfully/).waitFor();
  await friend.getByText("Want your own scrapbook?").waitFor();
  assert(
    await friend.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await friend.getByRole("link", { name: "Create my scrapbook" }).click();
  await friend.waitForURL(url + "/signup");
  await friend.goto(share);
  assert.equal(await friend.getByLabel("Your display name").inputValue(), "");
  assert.equal(await friend.locator("textarea").first().inputValue(), "");
  await guest.reload();
  await guest.getByText("Read album").click();
  await guest.getByText("Next →").click();
  await guest.locator(".spooky .entryPage").waitFor();
  await guest.getByText("Close album").click();
  await guest.getByText(/Robin/).click();
  await guest.getByText("So happy!").waitFor();
  assert.equal(await guest.locator("article img").count(), 4);
  await guest
    .locator("article img")
    .first()
    .evaluate((img) => img.decode());
  console.log("Mobile registration through owner photo viewing passed");
  // Synthetic response made with the retired v1 writer.
  const {
    box,
    code,
    data: archived,
  } = {
    box: {
      pub: "BMCzSR-sUnwtZo_RYMloyrOC7azoNoKOMMLj3FG3NcQyTUw0zmdqJvVE-ZNIXj1B7tT_lQ6k6jhCzn-aC5NWgiE",
      wrapped:
        "_3bTwQeXNP4LjYCTewgvfkfiZzqb53LWZs40Wwc8rXR_8us9J0rOy37gP37mbhs54VzdINej_G46sdrCuEBJc2exyJlsSqMiYlXaGbWoCFxy9kVjG14Jq-pCxnT--L7cVo_-wXSVkYlAP-SOYin1g31EbUoT_qXUiOZJ8xQ8DjdzL4gjT-_NoN1s-OSINL4w-GBYd4707bH_6EnNfnZ14LyxMwtijg",
    },
    code: "kCOKuaEZiWCXoHFH5NE-28vljDAnUWADBsbzj-oKWNU",
    data: {
      nonce: "aa9780a8-871b-4307-bda9-a98c9201eddf",
      ephemeral:
        "BB8XiROhSzZxOKR3SrqQPuko2WcVDTy7MoyktfP3mBqDwHK5UiNa5qKcBATv0NEvXQSK9rlYGcLVpKFTU9E-90M",
      pub: "BMCzSR-sUnwtZo_RYMloyrOC7azoNoKOMMLj3FG3NcQyTUw0zmdqJvVE-ZNIXj1B7tT_lQ6k6jhCzn-aC5NWgiE",
      answers: {},
      message: "L8pNJcYwFO5JMOWZXxGkxKxqaS5PQ5SZ2YnErTJvNNaIfrV_aLrxdi7ntg",
    },
  };
  await p.route("**/api/keys", (r) => r.fulfill({ json: { box } }));
  await p.route("**/api/books/sampleBook/entries/**", (r) =>
    r.fulfill({
      json: {
        ...archived,
        bid: "sampleBook",
        answers: [],
        attachments: [],
        name: "Sample",
        theme: 0,
      },
    }),
  );
  await p.goto(url + "/books/sampleBook/entry/sample");
  await p.getByLabel("Recovery code").fill(code);
  await p.getByRole("button", { name: "Unlock" }).click();
  await p.getByText("Archived memory").waitFor();
  console.log("Previously encrypted entry opened");
} finally {
  await browser?.close();
  server.kill();
}
