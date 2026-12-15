import {
  makeBox,
  unlock,
  remember,
  resume,
  lock,
  fingerprint,
  encryptEntry,
  decryptEntry,
  checkedImage,
  fetchMedia,
  photoLinks,
  release,
} from "./vault";
import { makeBook } from "./book-client";
import { Sample, Cover, Choices, Sticker, design } from "./album";
import React, { useState as state, useEffect as effect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Home, Logo } from "./home";
import { themes, suggestions } from "./shared";
import {
  Copy,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Trash2,
  Download,
  Share2,
  Plus,
  X,
} from "lucide-react";
import "./style.css";
const [, route, id, action, sid] = location.pathname.split("/"),
  page = Number(new URLSearchParams(location.search).get("page") || 1),
  go = (url) => location.assign(url);
const labels = {
  signup: "Sign Up",
  login: "Log In",
  forgot: "Reset password",
  reset: "Set new password",
  verify: "Verify email",
};
const path = "/books/" + id;
let notice,
  loading,
  config = {};
function api(url, data, files, method) {
  return new Promise((resolve, reject) => {
    const req = new XMLHttpRequest();
    req.open(method || (data ? "POST" : "GET"), "/api" + url);
    req.setRequestHeader("X-Nest", "1");
    let body;
    if (files) {
      if (
        config.hosted &&
        Object.values(files)
          .flat()
          .reduce((n, f) => n + f.size, 0) >
          4 * 1024 * 1024 + (files.photos?.length || 0) * 28
      )
        return reject(
          Error("Choose photos totalling 4 MB or less for this upload."),
        );
      body = new FormData();
      body.append("data", JSON.stringify(data));
      for (const [key, list] of Object.entries(files))
        for (const f of list) body.append(key, f);
    } else if (data) {
      req.setRequestHeader("Content-Type", "application/json");
      body = JSON.stringify(data);
    }
    req.responseType = "blob";
    req.upload.onprogress = (e) =>
      loading(e.lengthComputable ? e.loaded / e.total : 0);
    req.onload = async () => {
      if (req.status === 401) return go("/login");
      if (req.response.type === "application/pdf") return resolve(req.response);
      try {
        const result = JSON.parse(await req.response.text());
        if (req.status >= 400) reject(Error(result.error));
        else resolve(result);
      } catch {
        reject(
          Error(
            req.status === 413
              ? "Upload too large. Choose smaller photos."
              : "The server could not handle this request (HTTP " +
                  req.status +
                  ").",
          ),
        );
      }
    };
    req.onerror = () => reject(Error("Connection interrupted. Please retry."));
    req.send(body);
  });
}
async function run(fn) {
  notice("");
  loading(0);
  try {
    await fn();
  } catch (e) {
    notice(e.message);
  } finally {
    loading(null);
  }
}
function Field({ label, k, obj, set, area, ...props }) {
  const Tag = area ? "textarea" : "input";
  return (
    <label>
      {label}
      <Tag
        value={obj[k] || ""}
        onChange={(e) => set({ ...obj, [k]: e.target.value })}
        maxLength={100}
        required
        {...props}
      />
    </label>
  );
}
function Auth() {
  const [data, set] = state({}),
    [visible, toggle] = state(false),
    passwordInput = useRef(null),
    [copyStatus, setCopyStatus] = state(""),
    [result, done] = state(),
    props = { obj: data, set },
    pwd = !["verify", "forgot"].includes(route);
  async function copyPassword() {
    const field = passwordInput.current;
    if (!field?.value || field.type !== "text") return;
    const value = field.value;
    try {
      await navigator.clipboard.writeText(value);
      if (field.value === value && field.type === "text")
        setCopyStatus("Password copied");
    } catch {
      if (field.value !== value || field.type !== "text") return;
      field.focus();
      field.select();
      setCopyStatus("Password selected. Use your device’s Copy command.");
    }
  }
  async function submit() {
    const result = await api("/auth/" + route, {
      ...data,
      token: location.hash.slice(1),
    });
    if (result.signedIn) {
      lock();
      go("/dashboard");
    } else done(result);
  }
  if (["signup", "forgot"].includes(route) && config.signupReady === false) {
    return (
      <section className="panel narrow">
        <h2>{labels[route]}</h2>
        <p role="status">
          {route === "signup" ? "New registrations" : "Password resets"} are
          temporarily unavailable.
          {config.databaseReady
            ? " Verification email is still being set up."
            : " The account database is still being connected."}
        </p>
        <a href="/login">Back to login</a>
      </section>
    );
  }
  return (
    <form
      className="panel narrow"
      onSubmit={(e) => {
        e.preventDefault();
        run(submit);
      }}
    >
      <h2>{labels[route]}</h2>
      {result?.preview ||
      (config.preview && ["forgot", "verify", "reset"].includes(route)) ? (
        <>
          <p>
            {route === "verify"
              ? "Email verification isn’t required in this preview. Log in with the email and password you used to sign up."
              : "Password resets are unavailable because this preview can’t send email."}
          </p>
          <a className="btn" href="/login">
            Back to login
          </a>
        </>
      ) : result ? (
        <>
          <p>
            {result.verify
              ? "Check your inbox for a verification link. Confirm your email address before logging in."
              : route === "forgot"
                ? "If your email is registered, a reset link is on its way."
                : "All set. Log in to continue."}
          </p>
          <a href="/login">Back to login</a>
        </>
      ) : (
        <>
          {route === "signup" && <Field {...props} label="Name" k="name" />}
          {!["verify", "reset"].includes(route) && (
            <Field
              {...props}
              label="Email"
              k="email"
              type="email"
              autoComplete="username"
              maxLength={254}
            />
          )}
          {pwd && (
            <div className="password-wrap">
              <label htmlFor="password">
                {route === "login" ? "Password" : "Password (10+ characters)"}
              </label>
              <div>
                <input
                  id="password"
                  ref={passwordInput}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  autoComplete={
                    route === "login" ? "current-password" : "new-password"
                  }
                  type={visible ? "text" : "password"}
                  minLength={10}
                  maxLength={128}
                  value={data.password || ""}
                  onChange={(e) => {
                    setCopyStatus("");
                    set({ ...data, password: e.target.value });
                  }}
                />
                <button
                  type="button"
                  className="plain"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => {
                    setCopyStatus("");
                    toggle(!visible);
                  }}
                >
                  {visible ? <EyeOff size={20} /> : <Eye size={20} />}{" "}
                  {visible ? "Hide" : "Show"}
                </button>
              </div>
              {visible && data.password && (
                <aside className="copy-password">
                  <button
                    type="button"
                    className="plain"
                    onClick={copyPassword}
                  >
                    <Copy size={17} />
                    Copy password
                  </button>
                  <span role="status">{copyStatus}</span>
                </aside>
              )}
            </div>
          )}
          <button>{labels[route]}</button>
          <div className="row">
            {route === "login" && !config.preview && (
              <a href="/forgot">Forgot password?</a>
            )}
            <a href={route === "login" ? "/signup" : "/login"}>
              {route === "login" ? "Create an account" : "Back to login"}
            </a>
          </div>
        </>
      )}
    </form>
  );
}
function FileBox({ label, files, set, limit = 1 }) {
  return (
    <>
      <label>
        {label}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple={limit > 1}
          onChange={(e) => {
            const all = [...e.target.files];
            if (
              all.length > limit ||
              all.some((f) => f.size > config.mb * 1048576)
            ) {
              e.target.value = "";
              set([]);
              return notice(
                "Choose up to " + limit + " photos, " + config.mb + " MB each.",
              );
            }
            notice("");
            set(all);
          }}
        />
      </label>
      <Previews files={files} />
      {files?.length > 0 && (
        <button
          className="plain"
          type="button"
          onClick={(e) => {
            e.currentTarget.parentElement.querySelector(
              "input[type=file]",
            ).value = "";
            set([]);
          }}
        >
          Clear photos
        </button>
      )}
    </>
  );
}
const empty = [];
function Previews({ files = empty }) {
  const [urls, set] = state([]);
  effect(() => {
    const list = files.map((f) => URL.createObjectURL(f));
    set(list);
    return () => list.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  return urls.map((u) => (
    <img key={u} className="thumb" src={u} alt="Photo preview" />
  ));
}
function Pager({ total }) {
  return (
    <div className="row">
      {page > 1 && <a href={"?page=" + (page - 1)}>← Previous</a>}
      {page * 12 < total && <a href={"?page=" + (page + 1)}>Next →</a>}
    </div>
  );
}
function Summary({ s }) {
  return (
    <>
      {s.name} · {s.count} {s.count === 1 ? "answer" : "answers"} · {s.photos}{" "}
      {s.photos === 1 ? "photo" : "photos"}
    </>
  );
}
function Cards({ list }) {
  return list.length ? (
    list.map((s) => (
      <a
        className="panel row spread"
        key={s.id}
        href={"/books/" + s.bid + "/entry/" + s.id}
      >
        <Summary s={s} />{" "}
        <span>{new Date(s.created).toLocaleDateString()} →</span>
      </a>
    ))
  ) : (
    <p>Share your link to collect your first memory.</p>
  );
}
function KeySetup({ box, ready }) {
  const [pending, save] = state(null),
    [value, type] = state(""),
    [saved, confirm] = state(false);
  const code = pending?.code;
  const [copied, mark] = state(false);
  return (
    <form
      className="panel narrow vault"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          if (!box && !pending) {
            save(await makeBox());
            return;
          }
          const secret = value.trim();
          if (!box && (!saved || secret !== code))
            throw Error(
              "Save your recovery code and enter it exactly as shown.",
            );
          const selected = box || pending.box;
          await unlock(selected, secret);
          remember(secret);
          if (!box) await api("/keys", selected);
          type("");
          save(null);
          await ready(selected);
        });
      }}
    >
      <h2>{box ? "Unlock your memories" : "Protect your memories"}</h2>
      {box ? (
        <p>
          Enter the recovery code you saved when you set up encryption. This
          unlocks your responses in this tab. Your login password cannot replace
          this code.
        </p>
      ) : (
        <>
          <p>
            Friends’ answers, personal notes and photos are encrypted before
            they leave their device. One recovery code unlocks all your
            scrapbooks.
          </p>
          <p>
            <strong>Save it in your password manager.</strong> You’ll need it
            again in a new tab or on another device. We can’t restore it, even
            if you reset your password.
          </p>
          {code && (
            <>
              <label>
                Your recovery code
                <textarea
                  readOnly
                  spellCheck={false}
                  value={code}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <button
                type="button"
                className="soft"
                onClick={() =>
                  run(async () => {
                    await navigator.clipboard.writeText(code);
                    mark(true);
                  })
                }
              >
                {copied ? "Code copied" : "Copy recovery code"}
              </button>
              <label>
                <input
                  required
                  type="checkbox"
                  checked={saved}
                  onChange={(e) => confirm(e.target.checked)}
                />{" "}
                I saved my code somewhere safe.
              </label>
            </>
          )}
        </>
      )}
      {(box || code) && (
        <label>
          {box ? "Recovery code" : "Confirm recovery code"}
          <input
            type="password"
            autoComplete="off"
            spellCheck="false"
            required
            value={value}
            onChange={(e) => type(e.target.value)}
          />
        </label>
      )}
      <button>
        {box ? "Unlock" : code ? "Enable encryption" : "Generate recovery code"}
      </button>
      <p>
        Never share the code with friends. They only need your invitation link.
        You can lock this tab from your dashboard.
      </p>
    </form>
  );
}
function Legacy({ d }) {
  const [status, setStatus] = state("");
  if (!d.legacy) return null;
  return (
    <div className="panel">
      <h3>Protect older responses</h3>
      <p>
        {d.legacy} older {d.legacy === 1 ? "response is" : "responses are"}{" "}
        still readable on the server. Encrypting replaces these copies one at a
        time. Older backups and downloaded PDFs may still contain the originals.
      </p>
      <button
        onClick={() =>
          run(async () => {
            if (
              !confirm(
                "Make sure your recovery code is saved. Replace the older responses with encrypted copies?",
              )
            )
              return;
            const pending = (await api(path + "/selection")).filter(
              (s) => !s.encrypted,
            );
            for (const [i, row] of pending.entries()) {
              setStatus(
                "Encrypting " + (i + 1) + " of " + pending.length + "…",
              );
              const target = path + "/entries/" + row.id;
              const entry = await api(target);
              if (entry.ephemeral) continue;
              const files = [];
              for (const url of photoLinks(entry))
                files.push(await checkedImage(await fetchMedia(url)));
              const answers = Object.fromEntries(
                entry.answers.map((a) => [a.qid, a.text]),
              );
              const { data, photos } = await encryptEntry(
                d.pub,
                d.id,
                { nonce: entry.nonce, message: entry.message, answers },
                files,
                true,
              );
              await api(target + "/encrypt", data, { photos });
            }
            location.reload();
          }).finally(() => setStatus(""))
        }
      >
        Encrypt older responses
      </button>
      <p role="status">{status}</p>
    </div>
  );
}

function Dashboard({ d }) {
  const [u, set] = state(d),
    [avatar, file] = state([]);
  if (route === "profile")
    return (
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await api("/me", { name: u.name }, { avatar });
            go("/dashboard");
          });
        }}
      >
        <h2>My profile</h2>
        {d.email}
        <Field label="Name" k="name" obj={u} set={set} />
        <FileBox label="Profile photo" files={avatar} set={file} />
        <button>Save profile</button>
        <button
          type="button"
          className="plain danger"
          onClick={() => {
            const password = prompt(
              "Permanently delete your account, scrapbooks and responses? Enter your password to confirm.",
            );
            if (password)
              run(async () => {
                await api("/me", { password }, null, "DELETE");
                lock();
                go("/");
              });
          }}
        >
          Delete account
        </button>
      </form>
    );
  return (
    <>
      <div className="row spread">
        <h2>Hi, {d.name}!</h2>
        <a href="/profile" className="row">
          {d.avatar && <img className="avatar" src={d.avatar} alt="" />}Edit
          profile
        </a>
      </div>
      {!d.secured ? (
        <div className="panel">
          <h3>Protect your scrapbooks</h3>
          <p>
            Set up encryption to accept new responses. Existing links are paused
            until setup. Open each book afterwards to protect older responses.
          </p>
          <a className="btn" href="/security">
            Set up encryption
          </a>
        </div>
      ) : (
        <div className="row">
          <span>New responses are encrypted</span>
          <button
            className="soft"
            onClick={() => {
              lock();
              go("/security");
            }}
          >
            Lock this tab
          </button>
        </div>
      )}
      <div className="panel row spread">
        {d.total} scrapbooks{" "}
        <span title="Distinct display names">{d.friends} friends</span>
        {d.responses} responses
      </div>
      <div className="row spread">
        <h3>My scrapbooks</h3>
        <a className="btn" href="/new">
          <Plus /> Create scrapbook
        </a>
      </div>
      {!d.total && (
        <p>
          Start a scrapbook to collect messages and photos from your friends.
        </p>
      )}
      {d.books.map((b) => (
        <a className="panel row" key={b.id} href={"/books/" + b.id}>
          {b.cover && <img className="thumb" src={b.cover} alt="" />}
          <h3>{b.title}</h3>
          {b._count.submissions} responses · {b.closed ? "Closed" : "Open"} →
        </a>
      ))}
      <Pager total={d.total} />
      <h3>Recent memories</h3>
      <Cards list={d.recent} />
    </>
  );
}
const question = (text) => ({ text, long: true, required: false });
function Editor({ d }) {
  const [b, set] = state(
      id
        ? d
        : {
            title: "",
            display: d.name,
            description: "",
            theme: 0,
            closed: false,
            questions: suggestions.slice(0, 3).map(question),
          },
    ),
    [cover, file] = state([]),
    [localCover, setLocalCover] = state(null);
  effect(() => {
    const url = cover[0] ? URL.createObjectURL(cover[0]) : null;
    setLocalCover(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [cover]);
  const props = { obj: b, set },
    qs = b.questions,
    change = (questions) => set({ ...b, questions }),
    move = (i, j) => {
      let list = [...qs];
      list.splice(j, 0, ...list.splice(i, 1));
      change(list);
    };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const result = await api(id ? path : "/books", b, { cover });
          go("/books/" + result.id);
        });
      }}
    >
      <h2>{id ? "Scrapbook settings" : "Create your scrapbook"}</h2>
      <div className="panel" style={theme(b)}>
        <Field
          {...props}
          label="Scrapbook title"
          k="title"
          maxLength={120}
          placeholder="Our Beautiful Friendship"
        />
        <Field {...props} label="Your display name" k="display" />
        <Field
          {...props}
          label="Welcome message"
          k="description"
          area
          required={false}
          maxLength={1500}
        />
        {b.cover && <img src={b.cover} alt="Current cover" />}
        <FileBox
          label="Cover photo (visible to anyone with the link)"
          files={cover}
          set={file}
        />
        <h3>Choose your scrapbook theme</h3>
        <Choices value={b.theme} set={(theme) => set({ ...b, theme })} />
        <Cover b={{ ...b, cover: localCover || b.cover }} />
        <label>
          <input
            type="checkbox"
            checked={b.closed}
            onChange={() => set({ ...b, closed: !b.closed })}
          />{" "}
          Close submissions
        </label>
      </div>
      <h3 id="questions">Manage questions</h3>
      {qs.map((q, i) => {
        const update = (v) => change(qs.map((a, j) => (j === i ? v : a)));
        return (
          <div className="panel" key={i}>
            <Field
              label={"Question " + (i + 1)}
              obj={q}
              k="text"
              set={update}
              maxLength={500}
            />
            <div className="row">
              <label>
                <input
                  type="checkbox"
                  checked={q.required}
                  onChange={() => update({ ...q, required: !q.required })}
                />{" "}
                Required
              </label>
              <label>
                Answer
                <select
                  value={+q.long}
                  onChange={(e) => update({ ...q, long: !!+e.target.value })}
                >
                  <option value="1">Long text</option>
                  <option value="0">Short text</option>
                </select>
              </label>
              {[
                [ArrowUp, i - 1, "Move up"],
                [ArrowDown, i + 1, "Move down"],
                [Trash2, null, "Delete question"],
              ].map(([Icon, j, title]) => (
                <button
                  type="button"
                  className="soft"
                  key={title}
                  aria-label={title}
                  disabled={
                    j === null ? qs.length === 1 : j < 0 || j >= qs.length
                  }
                  onClick={() =>
                    j === null
                      ? change(qs.filter((_, k) => k !== i))
                      : move(i, j)
                  }
                >
                  <Icon size={18} />
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {qs.length < config.questions && (
        <>
          <select
            aria-label="Suggested questions"
            value=""
            onChange={(e) => change([...qs, question(e.target.value)])}
          >
            <option disabled value="">
              Add a suggested question…
            </option>
            {suggestions.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <button
            type="button"
            className="soft"
            onClick={() => change([...qs, question("")])}
          >
            + Add question
          </button>
        </>
      )}
      <div className="row">
        <button>{id ? "Save changes" : "Create scrapbook"}</button>
        {id && (
          <button
            className="plain danger"
            type="button"
            onClick={() => {
              if (confirm("Delete this scrapbook and all its entries forever?"))
                run(async () => {
                  await api(path, null, null, "DELETE");
                  go("/dashboard");
                });
            }}
          >
            Delete scrapbook
          </button>
        )}
      </div>
    </form>
  );
}
function theme(b) {
  return {
    background: themes[b.theme][1],
    color: themes[b.theme][2],
    "--coral": themes[b.theme][2],
  };
}
function Reader({ book, close }) {
  const [list, set] = state([]),
    [entry, show] = state(null),
    [index, jump] = state(-1);
  const top = useRef();
  effect(() => {
    run(async () => set(await api(path + "/selection")));
  }, []);
  function turn(j) {
    run(async () => {
      const next =
        j < 0
          ? null
          : await decryptEntry(await api(path + "/entries/" + list[j].id));
      show(next);
      jump(j);
      top.current?.scrollIntoView();
    });
  }
  return (
    <div ref={top}>
      <div className="row spread">
        <h3>{book.title}</h3>
        <button onClick={close} className="plain">
          Close album <X />
        </button>
      </div>
      <div key={index} className="readPage">
        {entry ? <Entry d={entry} /> : <Cover b={book} />}
      </div>
      <div className="row spread">
        <button disabled={index < 0} onClick={() => turn(index - 1)}>
          ← Back
        </button>
        {index < 0 ? "Cover" : index + 1 + " / " + list.length}
        <button
          disabled={index + 1 >= list.length}
          onClick={() => turn(index + 1)}
        >
          Next →
        </button>
      </div>
    </div>
  );
}
function invitation(display, title) {
  return `Hey! It's ${display} here. 💖
I'm creating a little scrapbook called ${title} and I'd love for you to be a part of it!
Share our favourite memories, funny moments and a few heartfelt words for me. 🫶

📖 Add your memories here:
🔗`;
}
function Manage({ d }) {
  const [reading, open] = state(false);
  const [share, toggle] = state(false),
    [copied, copy] = state(false),
    url = location.origin + "/s/" + id + "#" + d.pin,
    text = invitation(d.display, d.title),
    message = text + " " + url,
    whatsapp = invitation(d.display, "*" + d.title + "*") + " " + url;
  function copyShare(kind, value) {
    run(async () => {
      await navigator.clipboard.writeText(value);
      copy(kind);
    });
  }
  if (reading) return <Reader book={d} close={() => open(false)} />;
  return (
    <>
      <Cover b={d} />
      <Legacy d={d} />
      <div className="row">
        {d.total > 0 && (
          <button className="soft" onClick={() => open(true)}>
            Read album
          </button>
        )}
        <button onClick={() => toggle(!share)}>
          <Share2 />
          Share Scrapbook
        </button>
        <a className="btn" href={path + "/download"}>
          <Download />
          Download as Book
        </a>
        <a href={path + "/edit"}>Settings & questions</a>
      </div>
      {share && (
        <article>
          <h3>Your invitation</h3>
          <p>{message}</p>
          <div className="row">
            <button onClick={() => copyShare("invitation", message)}>
              {copied === "invitation"
                ? "Invitation copied!"
                : "Copy invitation"}
            </button>
            <a href={"https://wa.me/?text=" + encodeURIComponent(whatsapp)}>
              WhatsApp
            </a>
            <a href={"mailto:?body=" + encodeURIComponent(message)}>Email</a>
            {navigator.share && (
              <button
                onClick={() =>
                  run(() => navigator.share({ url, text, title: d.title }))
                }
              >
                More
              </button>
            )}
          </div>
          <input
            aria-label="Share link"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <div className="row">
            <button className="soft" onClick={() => copyShare("link", url)}>
              {copied === "link" ? "Link copied!" : "Copy link"}
            </button>
            <a href={url}>Open form</a>
          </div>
        </article>
      )}
      <h3>
        Responses ({d.total}) · {d.closed ? "Closed" : "Open"}
      </h3>
      <Cards list={d.entries} />
      <Pager total={d.total} />
    </>
  );
}
function Entry({ d }) {
  effect(() => () => release(d), [d]);
  return (
    <article {...design(d.theme)}>
      <div className="entryPage">
        <Sticker t={d.theme} n={3} place="corner" />
        <div className="kicker">From the pages of friendship</div>
        <h2>{d.name}</h2>
        {!d.ephemeral && (
          <p>Older response. Open this scrapbook to encrypt it.</p>
        )}
        {new Date(d.created).toLocaleString()}
        {d.answers.map((a, i) => (
          <div key={i}>
            <h3>{a.question}</h3>
            <p>{a.text || "—"}</p>
            {a.photos.map((url) => (
              <a key={url} href={url} target="_blank" rel="noopener">
                <img src={url} alt="Open original photo" />
              </a>
            ))}
          </div>
        ))}
        {d.message && (
          <>
            <h3>Personal message</h3>
            <p>{d.message}</p>
          </>
        )}
        {d.attachments?.length > 0 && (
          <div>
            <h3>Photos</h3>
            {d.attachments.map((url, i) => (
              <a key={url} href={url} target="_blank" rel="noopener">
                <img src={url} alt={"Open photo " + (i + 1)} />
              </a>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
const MB = 1024 * 1024;
function sizeLabel(bytes) {
  if (bytes === 0) return "0 MB";
  if (bytes < 1024) return bytes + " B";
  if (bytes < MB / 10) return (bytes / 1024).toFixed(1) + " KB";
  return Number((bytes / MB).toFixed(2)) + " MB";
}
function ResponsePhotos({ files, set, review, total, limit }) {
  const [error, report] = state("");
  const [previews, update] = state([]);
  effect(() => {
    const urls = files.map((f) =>
      f.size <= limit ? URL.createObjectURL(f) : null,
    );
    update(urls);
    return () => urls.forEach((url) => url && URL.revokeObjectURL(url));
  }, [files, limit]);
  if (review && !files.length) return null;
  const remaining = limit - total;
  function add(e) {
    const batch = Array.from(e.target.files);
    e.target.value = "";
    if (
      batch.some(
        (f) => !["image/jpeg", "image/png", "image/webp"].includes(f.type),
      )
    )
      return report("Choose JPG, PNG or WEBP photos.");
    if (files.length + batch.length > config.max)
      return report("Choose up to " + config.max + " photos in total.");
    report("");
    set([...files, ...batch]);
  }
  return (
    <div className="panel photo-batch">
      <h3>{review ? "Your photos" : "Upload photos (optional)"}</h3>
      {!review && (
        <>
          <p id="photo-guide">
            Choose one or more photos up to{" "}
            <strong>{sizeLabel(limit)} total</strong>.{" "}
            {limit === 4 * MB &&
              "For example, four 1 MB photos or one 3 MB photo plus one 1 MB photo."}
          </p>
          <p>JPG, PNG or WEBP · Up to {config.max} photos</p>
          <label className="batch-pick">
            {files.length ? "Add more photos" : "Choose photos"}
            <input
              aria-label="Upload photos"
              aria-describedby="photo-guide"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={add}
            />
          </label>
        </>
      )}
      <div role="status">
        <strong>
          {sizeLabel(total)} of {sizeLabel(limit)} used
        </strong>
        {remaining >= 0 && <> · {sizeLabel(remaining)} left</>}
      </div>
      <meter
        aria-label="Total photo size"
        min={0}
        max={limit}
        value={Math.min(limit, total)}
      />
      {remaining < 0 && (
        <p className="danger" role="alert">
          Over the limit by {sizeLabel(-remaining)}. Remove a photo to continue.
        </p>
      )}
      {error && !review && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      {files.map((f, i) => (
        <div className="file-item" key={i}>
          {previews[i] && <img src={previews[i]} alt="Photo preview" />}
          <span>
            {f.name}
            <br />
            <strong>{sizeLabel(f.size)}</strong>
          </span>
          {!review && (
            <button
              className="plain danger"
              type="button"
              aria-label={"Remove " + f.name}
              onClick={() => {
                report("");
                set(files.filter((_, j) => i !== j));
              }}
            >
              Remove
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
function Respond({ d }) {
  const [b, set] = state(() => ({
      name: "",
      message: "",
      answers: {},
      version: d.version,
      nonce: crypto.randomUUID(),
      consent: true,
    })),
    [files, file] = state([]),
    total = files.reduce((n, f) => n + f.size, 0),
    limit = (config.responseMB || 4) * MB,
    [review, show] = state(false),
    [success, done] = state(false);
  if (success)
    return (
      <div className="narrow sent-memory">
        <h2 role="status">Your memories have been added successfully! ❤️</h2>
        <p>
          Thank you for being part of <strong>{d.title}</strong>.
        </p>
        <article className="panel">
          <Sticker t={d.theme} n={3} />
          <h3>Want your own scrapbook?</h3>
          <p>
            Create an account, pick a theme, and share your link with friends.
            Collect their stories and photos in a book you can keep forever.
          </p>
          <a className="btn" href="/signup">
            Create my scrapbook
          </a>
          <p>
            Already have an account? <a href="/login">Log in</a>
          </p>
        </article>
      </div>
    );
  const submit = (e) => {
    e.preventDefault();
    if (total > limit) return;
    if (!review) {
      show(true);
      scrollTo(0, 0);
      return;
    }
    run(async () => {
      for (const f of files) await checkedImage(f);
      const sealed = await encryptEntry(d.pub, id, b, files);
      await api("/s/" + id, sealed.data, { photos: sealed.photos });
      done(true);
      scrollTo(0, 0);
    });
  };
  return (
    <>
      <Cover b={d} />
      {!d.pub && !d.closed ? (
        <p>
          New responses are paused until the owner sets up encryption. Please
          ask them to open their MemoryNest dashboard.
        </p>
      ) : d.closed ? (
        <p>Submissions are closed.</p>
      ) : (
        <form onSubmit={submit} {...design(d.theme)}>
          <p>
            Answers, personal messages and photos are encrypted on this device.
            Your display name is visible to the owner and the service.
          </p>
          {review ? (
            <h3>Review your memories, {b.name}</h3>
          ) : (
            <>
              <Field label="Your display name" obj={b} set={set} k="name" />
              <input
                type="text"
                hidden
                tabIndex="-1"
                autoComplete="off"
                aria-label="Leave blank"
                onChange={(e) => set({ ...b, website: e.target.value })}
              />
            </>
          )}
          {d.questions.map((q, i) => (
            <article className="panel prompt" key={q.id}>
              <Sticker t={d.theme} n={i % 3} place="corner" />
              {review ? (
                <>
                  <h3>{q.text}</h3>
                  <p>{b.answers[q.id] || "—"}</p>
                </>
              ) : (
                <>
                  <Field
                    label={q.text + (q.required ? " *" : " (optional)")}
                    k={q.id}
                    obj={b.answers}
                    set={(answers) => set({ ...b, answers })}
                    area={q.long}
                    required={q.required}
                    maxLength={q.long ? 8000 : 300}
                  />
                </>
              )}
            </article>
          ))}
          {review ? (
            <>
              <p>{b.message}</p>
              <button
                type="button"
                className="soft"
                onClick={() => show(false)}
              >
                Edit answers
              </button>
            </>
          ) : (
            <Field
              label="Personal message (optional)"
              k="message"
              obj={b}
              set={set}
              required={false}
              area
              maxLength={3000}
            />
          )}
          <ResponsePhotos
            files={files}
            set={file}
            review={review}
            total={total}
            limit={limit}
          />
          <label>
            <input
              type="checkbox"
              required={review}
              checked={b.consent}
              onChange={() => set({ ...b, consent: !b.consent })}
            />{" "}
            I have permission to share this material. The owner can keep my
            answers and photos and include them in downloaded books.
          </label>
          {!b.consent && (
            <p role="status" className="danger">
              Your response won’t be sent without permission. Check the box to
              allow the owner to receive your memories.
            </p>
          )}
          <button disabled={total > limit || (review && !b.consent)}>
            {review ? "Submit memories" : "Review answers"}
          </button>
        </form>
      )}
    </>
  );
}
function Export({ d }) {
  const [all, fill] = state([]),
    [ids, select] = state([]),
    [pdf, set] = state(null);
  effect(() => {
    run(async () => {
      let entries = await api(path + "/selection");
      fill(entries);
      select(entries.map((s) => s.id));
    });
  }, []);
  effect(
    () => () => {
      if (pdf) URL.revokeObjectURL(pdf);
    },
    [pdf],
  );
  function change(list) {
    select(list);
    set(null);
  }
  function generate(download) {
    run(async () => {
      const url =
        pdf ||
        URL.createObjectURL(
          await makeBook(
            d,
            all.filter((row) => ids.includes(row.id)).map((row) => row.id),
            api,
          ),
        );
      set(url);
      if (download) {
        const a = document.createElement("a");
        a.href = url;
        a.download =
          d.display.replace(/[^a-z0-9]+/gi, "_") + "_Memory_Book.pdf";
        a.click();
      } else
        setTimeout(
          () => document.querySelector("iframe")?.scrollIntoView(),
          100,
        );
    });
  }
  return (
    <>
      <article style={theme(d)}>
        <h2>Download as Book</h2>
        {d.title} · {ids.length} of {all.length} selected
      </article>
      <div className="row">
        <button className="soft" onClick={() => change(all.map((s) => s.id))}>
          Select all
        </button>
        <button className="soft" onClick={() => change([])}>
          Deselect all
        </button>
      </div>
      {all.map((s) => (
        <label key={s.id} className="choose">
          <input
            type="checkbox"
            checked={ids.includes(s.id)}
            onChange={(e) =>
              change(
                e.target.checked
                  ? [...ids, s.id]
                  : ids.filter((x) => x !== s.id),
              )
            }
          />{" "}
          <Summary s={s} />
        </label>
      ))}
      {!ids.length && <p>Select at least one response to make a book.</p>}
      <div className="row">
        <button disabled={!ids.length} onClick={() => generate(false)}>
          Preview Book
        </button>
        <button disabled={!ids.length} onClick={() => generate(true)}>
          Download PDF
        </button>
      </div>
      {pdf && (
        <>
          <a href={pdf} target="_blank" rel="noopener">
            Open preview in a new tab
          </a>
          <iframe title="Book preview" src={pdf} />
        </>
      )}
    </>
  );
}
function Info({ title, close }) {
  const contact = config.contact || "lakshanan14@gmail.com";
  const ref = useRef();
  effect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={close}>
      <button className="plain" aria-label="Close" onClick={close}>
        <X />
      </button>
      <h3>{title}</h3>
      {title === "Privacy Policy" ? (
        <p>
          We use a session cookie for seven days. Your name, email, password
          hash and scrapbook entries are stored to run this service. New
          answers, messages and response photos are encrypted on the sender’s
          device and unlocked in the owner’s browser. Display names, account
          information, questions, covers and submission metadata remain visible
          to the service. Cloudinary stores encrypted response photos and
          ordinary profile and cover images. Older responses remain readable
          until their owner encrypts them. A recovery code stays in this tab’s
          session storage until locked or logged out. Use only a trusted
          browser. PDFs are generated locally. Anyone with the link can see your
          cover and prompts. Owners can download responses and delete books or
          accounts. Entries remain until deletion. Backup copies may persist for
          30 days. Downloaded copies are controlled by the owner. Contact us for
          privacy requests.
        </p>
      ) : title === "Terms of Service" ? (
        <p>
          Only upload material you have permission to share. Do not submit
          abusive, unlawful or misleading content. You retain rights to your
          work and allow us to store and process it to operate your scrapbook.
          Respect your friends’ privacy when sharing exports. Keep your own
          backup of important memories.
        </p>
      ) : (
        <a href={"mailto:" + contact}>{contact}</a>
      )}
    </dialog>
  );
}
window.addEventListener("pageshow", (event) => {
  if (
    event.persisted &&
    ["books", "dashboard", "security", "new"].includes(route)
  )
    location.reload();
});
function App() {
  const [error, err] = state(""),
    [busy, load] = state(null),
    [d, set] = state(null),
    [info, show] = state(
      location.hash === "#sample" && !route ? "Sample scrapbook" : "",
    );
  notice = err;
  loading = load;
  const [gate, setGate] = state(null);
  async function loadPage(box) {
    const result = await api(
      (route === "s"
        ? "/s/" + id
        : route === "books"
          ? path + (action === "entry" ? "/entries/" + sid : "")
          : "/me") +
        "?page=" +
        page,
    );
    if (route === "s" && result.pub) {
      const pin = location.hash.slice(1);
      if (pin && pin !== (await fingerprint(result.pub)))
        throw Error(
          "The encryption key doesn’t match this invitation. Ask the owner for a new link.",
        );
    }
    if (box) {
      result.pub = box.pub;
      result.pin = await fingerprint(box.pub);
    }
    set(action === "entry" ? await decryptEntry(result) : result);
    setGate(null);
  }
  effect(() => {
    run(async () => {
      config = await api("/config");
      if (!route || labels[route]) return;
      if (["books", "new", "security"].includes(route)) {
        const keys = await api("/keys");
        if (!(await resume(keys.box))) {
          setGate(keys);
          return;
        }
        return loadPage(keys.box);
      }
      await loadPage();
    });
  }, []);
  const privatePage = route && route !== "s" && !labels[route];
  return (
    <>
      {!route ? (
        <Home show={show} source={config.source} />
      ) : (
        <>
          <header>
            <nav>
              <Logo />
              {privatePage ? (
                <div className="row">
                  <a href="/dashboard">Dashboard</a>
                  <button
                    className="plain"
                    onClick={() =>
                      run(async () => {
                        lock();
                        await api("/auth/logout", {});
                        go("/");
                      })
                    }
                  >
                    Log out
                  </button>
                </div>
              ) : (
                <a href="/login">Log In</a>
              )}
            </nav>
          </header>
          <main>
            {action && <a href={path}>← Back to scrapbook</a>}
            <fieldset
              disabled={busy !== null}
              style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
            >
              {labels[route] ? (
                config.questions ? (
                  <Auth />
                ) : (
                  <p>Loading account settings…</p>
                )
              ) : gate ? (
                <KeySetup box={gate.box} ready={loadPage} />
              ) : !d ? null : route === "s" ? (
                <Respond d={d} />
              ) : route === "new" || action === "edit" ? (
                <Editor d={d} />
              ) : action === "entry" ? (
                <Entry d={d} />
              ) : action === "download" ? (
                <Export d={d} />
              ) : route === "books" ? (
                <Manage d={d} />
              ) : (
                <Dashboard d={d} />
              )}
            </fieldset>
          </main>
        </>
      )}
      {info === "Sample scrapbook" ? (
        <Sample close={() => show("")} />
      ) : (
        info && <Info title={info} close={() => show("")} />
      )}
      {busy !== null && (
        <progress aria-label="Loading" value={busy || undefined} />
      )}
      {error && (
        <div className="error row spread" role="alert">
          {error}
          <button className="plain" onClick={() => err("")}>
            Dismiss
          </button>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
