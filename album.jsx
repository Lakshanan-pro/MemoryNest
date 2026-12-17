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
function Sheet({ pdf, i }) {
  const ref = useRef();
  const [failed, fail] = useState(false);
  useEffect(() => {
    let stop = false,
      task;
    pdf
      .getPage(i + 1)
      .then((page) => {
        if (stop) return;
        const canvas = ref.current;
        const viewport = page.getViewport({ scale: 1.7 });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        task = page.render({ canvas, viewport });
        return task.promise;
      })
      .catch(() => {
        if (!stop) fail(true);
      });
    return () => {
      stop = true;
      task?.cancel();
    };
  }, [pdf, i]);
  return failed ? (
    <p>Download the sample to see this page.</p>
  ) : (
    <canvas
      ref={ref}
      className="samplePage"
      aria-label={"Sample scrapbook page " + (i + 1)}
    />
  );
}
function SamplePages({ t }) {
  const start = useRef();
  const [book, load] = useState(null),
    [i, page] = useState(0),
    [single, narrow] = useState(innerWidth < 700);
  useEffect(() => {
    const resize = () => narrow(innerWidth < 700);
    window.addEventListener("resize", resize);
    let stop = false,
      result;
    const timer = setTimeout(async () => {
      try {
        const { sampleBook } = await import("./sample-book");
        if (stop) return;
        result = await sampleBook(t);
        if (stop) result.dispose();
        else load(result);
      } catch (err) {
        if (!stop) {
          console.error(err);
          load(false);
        }
      }
    }, 100);
    return () => {
      stop = true;
      clearTimeout(timer);
      result?.dispose();
      window.removeEventListener("resize", resize);
    };
  }, [t]);
  const step = single ? 1 : 2,
    at = single ? i : i - (i % 2),
    count = book?.pdf.numPages || 0;
  function turn(dir) {
    page(
      Math.max(
        0,
        Math.min(Math.floor((count - 1) / step) * step, at + dir * step),
      ),
    );
  }
  useEffect(() => {
    function onKey(e) {
      if (e.key === "ArrowRight") turn(1);
      if (e.key === "ArrowLeft") turn(-1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [at, step, count]);
  if (!book)
    return (
      <p className="sampleWait" role="status">
        {book === false
          ? "Couldn’t open the sample. Refresh and try again."
          : "Preparing your sample PDF…"}
      </p>
    );
  return (
    <>
      <div
        {...design(t)}
        onTouchStart={(e) => (start.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = start.current - e.changedTouches[0].clientX;
          if (Math.abs(dx) > 50) turn(Math.sign(dx));
        }}
      >
        <div className="spreadBook" key={at}>
          <Sheet i={at} pdf={book.pdf} />
          {!single && at + 1 < count && <Sheet i={at + 1} pdf={book.pdf} />}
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
          {!single && at + 1 < count ? " – " + (at + 2) : ""} / {count}
        </span>
        <button
          aria-label="Next page"
          disabled={at + step >= count}
          onClick={() => turn(1)}
        >
          <ChevronRight />
        </button>
      </div>
      <p className="sampleNote">
        <a href={book.url} download={"MemoWeave - " + themes[t][0] + ".pdf"}>
          Download sample PDF
        </a>{" "}
        · Your answers and photos determine the page count.
      </p>
    </>
  );
}
export function Sample({ close }) {
  const ref = useRef(),
    [t, set] = useState(3);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      aria-label="Sample scrapbook"
      className="reader"
      ref={ref}
      onClose={close}
    >
      <div className="readerbar">
        <h3>Sample scrapbook</h3>
        <button className="plain" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <Choices value={t} set={set} />
      <SamplePages t={t} key={t} />
    </dialog>
  );
}
