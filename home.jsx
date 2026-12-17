import React from "react";
import {
  ArrowRight,
  BookHeart,
  Link2,
  Download,
  Heart,
  PenLine,
  LockKeyhole,
  Camera,
  Palette,
  ChevronDown,
  Menu,
} from "lucide-react";
export function Logo() {
  return (
    <a href="/" className="logo">
      <img src="/memoveeb.svg" alt="" width="36" height="36" />
      MemoVeeb
    </a>
  );
}
const steps = [
  [
    PenLine,
    "Create your scrapbook",
    "Pick a theme, add a cover and ask the questions that matter to you.",
  ],
  [
    Link2,
    "Share your link",
    "Send one link to your friends. They can write and add photos without signing up.",
  ],
  [
    Download,
    "Keep it forever",
    "Choose your favorite entries and download a printable PDF memory book.",
  ],
];
const faq = [
  [
    "What does MemoVeeb mean?",
    "“Memo” stands for memories. “Veeb” is our playful spelling of “weave”. Every friend adds a story, and together you weave them into one scrapbook.",
  ],
  [
    "Do my friends need an account?",
    "No. Anyone with your link can add a memory while submissions are open.",
  ],
  [
    "Who can read the responses?",
    "You can view and download responses from your dashboard. Friends who open your link can see your cover, introduction and questions, but they can’t see other responses. New responses are stored without end-to-end encryption.",
  ],
  [
    "Can I change my questions later?",
    "Yes. Past answers stay with the questions your friends originally saw.",
  ],
  [
    "Can I make more than one PDF?",
    "Yes. Choose different entries each time. Leaving someone out of a download keeps their memories in your scrapbook.",
  ],
];
export function Home({ show, source }) {
  const cta = (
    <a className="btn" href="/signup">
      Create My Scrapbook <ArrowRight size={20} />
    </a>
  );
  return (
    <>
      <header>
        <nav>
          <Logo />
          <div className="links">
            <a href="#how">How It Works</a>
            <a href="#features">Features</a>
            <a href="#faq">FAQ</a>
          </div>
          <div className="row">
            <a href="/login">Log In</a>
            <a className="btn" href="/signup">
              Sign Up
            </a>
          </div>
        </nav>
      </header>
      <section className="hero">
        <div className="intro">
          <div className="tag">
            <Heart size={16} fill="currentColor" /> Free digital scrapbook for
            friends
          </div>
          <h1>
            Turn Your
            <br />
            Friendships Into
            <br />
            <em>
              Forever Memories.
              <svg viewBox="0 0 410 23">
                <path d="M3 18 Q153 -6 406 11 Q175 4 16 22Z" />
              </svg>
            </em>
          </h1>
          <p>
            Create a digital scrapbook with friends. Share one link to collect
            stories and photos, then download your memory book as a PDF.
          </p>
          <div className="heroActions">
            {cta}
            <button className="plain" onClick={() => show("Sample scrapbook")}>
              <BookHeart size={20} />
              View sample
            </button>
          </div>
        </div>
        <div className="art" aria-label="Example scrapbook photographs">
          <div className="print first">
            <img src="/laugh.jpg" alt="Friends laughing together at sunset" />
            <span aria-hidden="true">&nbsp;</span>
          </div>
          <div className="print second">
            <img src="/summer.jpg" alt="Three friends enjoying summer" />
            us, always!
          </div>
          <div className="note">
            Little moments,
            <br />
            big memories!
            <br />
            <span>♡</span>
          </div>
          <svg
            className="doodle"
            viewBox="0 0 550 500"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path
              d="M396 98 C478 134 515 34 468 31 C443 27 440 64 475 68 Q505 73 530 42 M513 44 L532 38 L531 56"
              stroke="#594236"
              strokeDasharray="6 7"
              strokeWidth="2.4"
            />
            <path
              d="M6 68 l-15 -18 M22 59 l-1 -25 M-4 85 l-22 -5"
              stroke="#fa785d"
              strokeWidth="5"
            />
            <path
              d="M29 324 C-72 283 2 228 18 281 C47 223 94 276 29 324Z"
              fill="#ff857e"
              stroke="white"
              strokeWidth="7"
            />
            <path d="M9 285 Q13 303 29 312" stroke="#d5504b" strokeWidth="3" />
            <path
              d="M476 135 l12 26 30 2 -23 20 7 29 -27 -16 -25 14 6 -29 -21 -21 30 1Z"
              stroke="white"
              fill="#ffca52"
              strokeWidth="7"
            />
            <g
              transform="translate(261 453) rotate(-12)"
              stroke="white"
              strokeWidth="9"
              paintOrder="stroke"
            >
              <path
                fill="#b6a1e4"
                d="M0 -16 C10 -62 55 -28 20 -5 C69 -9 47 39 14 16 C34 61 -21 65 -10 19 C-41 56 -66 8 -22 4 C-65 -13 -24 -51 0 -16Z"
              />
              <circle r="12" fill="#ffdf74" stroke="none" />
            </g>
          </svg>
        </div>
      </section>
      <section id="how">
        <small>THE PROCESS</small>
        <h2>How It Works</h2>
        <div className="grid">
          {steps.map(([I, t, p], i) => (
            <article key={t}>
              <I size={32} />
              <h3>
                {i + 1}. {t}
              </h3>
              {p}
            </article>
          ))}
        </div>
      </section>
      <section id="features">
        <h2>Made for your memories</h2>
        <div className="grid">
          {[
            [
              Palette,
              "Make it personal",
              "Seven illustrated themes, custom questions and your own cover photo.",
            ],
            [
              Camera,
              "More than words",
              "Add photos at the end of your response and revisit them in full size.",
            ],
            [
              LockKeyhole,
              "Private by design",
              "Only you can browse responses and choose who appears in each book.",
            ],
          ].map(([I, t, p]) => (
            <article key={t}>
              <I />
              <h3>{t}</h3>
              {p}
            </article>
          ))}
        </div>
        <button onClick={() => show("Sample scrapbook")}>
          View sample scrapbook <BookHeart />
        </button>
      </section>
      <section id="faq">
        <h2>Frequently Asked Questions</h2>
        <p>
          Need ideas for a farewell or digital slam book?{" "}
          <a href="/scrapbook-questions">
            <u>Browse 24 friendship scrapbook questions</u>
          </a>
        </p>
        {faq.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <ChevronDown />
            </summary>
            {a}
          </details>
        ))}
        {cta}
      </section>
      <footer>
        <Logo />
        {["Privacy Policy", "Terms of Service", "Contact"].map((t) => (
          <button className="plain" key={t} onClick={() => show(t)}>
            {t}
          </button>
        ))}
        {source && <a href="/source.zip">Download project ZIP</a>}
      </footer>
    </>
  );
}
