import React, { useState, useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { sticker } from "./art";
import { themes } from "./shared";
import "./album.css";

export function design(t) {
  const [, sheet, ink, accent, kind] = themes[t];
  return {
    className: "edition " + kind,
    style: { "--sheet": sheet, "--inked": ink, "--accent": accent },
  };
}
export function Sticker({ t, n = 0, place = "" }) {
  return (
    <span
      aria-hidden="true"
      className={"decal " + place}
      dangerouslySetInnerHTML={{ __html: sticker(t, n) }}
    />
  );
}
export function Choices({ value, set }) {
  return (
    <div
      className="swatches"
      role="group"
      aria-label="Choose your scrapbook theme"
    >
      {themes.map(([label], i) => (
        <button
          key={label}
          type="button"
          {...design(i)}
          aria-pressed={value === i}
          onClick={() => set(i)}
        >
          <Sticker t={i} />
          {label}
        </button>
      ))}
    </div>
  );
}
export function Cover({ b }) {
  const t = b.theme;
  return (
    <article {...design(t)}>
      <div className="jacket">
        <div>
          <div className="kicker">Moments That Stay</div>
          <h2>{b.title || "Our story"}</h2>
          <strong>By {b.display || "you"}</strong>
          {b.description && <p>{b.description}</p>}
        </div>
        <div className="coverArt">
          {b.cover ? (
            <figure>
              <img src={b.cover} alt="Scrapbook cover" />
              <Sticker t={t} n={0} place="corner" />
            </figure>
          ) : (
            <Sticker t={t} n={3} />
          )}
        </div>
        <Sticker t={t} n={1} place="edge" />
      </div>
    </article>
  );
}
const stories = [
  [
    "friends",
    "School Days Forever",
    "A scrapbook by Maya",
    "Moments That Stay",
  ],
  [
    "laugh",
    "The last bus home",
    "We sang so loudly we missed our stop. I’d walk those extra two miles with you any day.",
    "With love, Priya",
  ],
  [
    "campus",
    "Lunch break legends",
    "One sandwich, three forks, four opinions on the playlist. Somehow you always got the last song.",
    "Arun remembers",
  ],
  [
    "beach",
    "One more summer",
    "We wrote our names in the sand and tried to outrun the tide. My shoes were wet for a week.",
    "A note from Diya",
  ],
  [
    "summer",
    "Three little words",
    "Loud. Loyal. Late. Especially to your own surprise birthday party.",
    "From Sam",
  ],
  [
    "sunset",
    "Until next time",
    "Let’s come back here in ten years. Same hill, same friends, same terrible singing.",
    "Maya’s promise",
  ],
];
function Sheet({ i, t }) {
  const [img, title, body, tag] = stories[i];
  return (
    <div className={"sheet layout" + i}>
      <div className="kicker">
        {i === 0 ? tag : "Nº 0" + i + "   /   " + tag}
      </div>
      <h2>{title}</h2>
      <figure>
        <img src={"/" + img + ".jpg"} alt={title} />
        <Sticker t={t} n={i % 3} place="corner" />
      </figure>
      <p>{body}</p>
      <Sticker t={t} n={(i + 1) % 3} place="edge" />
      <b className="folio">0{i + 1}</b>
    </div>
  );
}
export function Sample({ close }) {
  const ref = useRef(),
    start = useRef(),
    [t, set] = useState(3),
    [i, page] = useState(0),
    [single, narrow] = useState(innerWidth < 700);
  useEffect(() => {
    ref.current.showModal();
    const resize = () => narrow(innerWidth < 700);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const at = single ? i : i - (i % 2),
    step = single ? 1 : 2;
  const turn = (dir) =>
    page(Math.min(stories.length - step, Math.max(0, at + dir * step)));
  return (
    <dialog
      aria-label="Sample scrapbook"
      className="reader"
      ref={ref}
      onClose={close}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") turn(1);
        if (e.key === "ArrowLeft") turn(-1);
      }}
    >
      <div className="readerbar">
        <h3>Sample scrapbook</h3>
        <button className="plain" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <Choices value={t} set={set} />
      <div
        {...design(t)}
        onTouchStart={(e) => (start.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          let dx = start.current - e.changedTouches[0].clientX;
          if (Math.abs(dx) > 50) turn(Math.sign(dx));
        }}
      >
        <div className="spreadBook" key={at}>
          <Sheet i={at} t={t} />
          {!single && <Sheet i={at + 1} t={t} />}
        </div>
      </div>
      <div className="readerbar controls">
        <button
          aria-label="Previous page"
          disabled={!at}
          onClick={() => turn(-1)}
        >
          <ChevronLeft />
        </button>
        <span aria-live="polite">
          {at + 1}
          {!single ? " – " + (at + 2) : ""} / {stories.length}
        </span>
        <button
          aria-label="Next page"
          disabled={at + step >= stories.length}
          onClick={() => turn(1)}
        >
          <ChevronRight />
        </button>
      </div>
    </dialog>
  );
}
