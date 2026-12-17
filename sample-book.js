import {
  getDocument,
  GlobalWorkerOptions,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { renderBook } from "./book-client";
GlobalWorkerOptions.workerSrc = workerUrl;

const stories = [
  [
    "Priya",
    "The last bus home",
    "We sang so loudly we missed our stop. I’d walk those extra two miles with you any day. 💖🫶🏽",
  ],
  [
    "Arun",
    "Lunch break legends",
    "One sandwich, three forks, four opinions on the playlist. Somehow you always got the last song.",
  ],
  [
    "Diya",
    "One more summer",
    "We wrote our names in the sand and tried to outrun the tide. My shoes were wet for a week.",
  ],
];
export async function sampleBook(theme) {
  const images = await Promise.all(
    ["friends", "laugh", "campus", "beach", "sunset"].map(async (name) => {
      const response = await fetch("/" + name + ".jpg");
      if (!response.ok) throw Error("Missing sample photo");
      return response.arrayBuffer();
    }),
  );
  const entries = stories.map(([name, question, text], i) => ({
    respondent: { name },
    created: "2026-04-1" + (i + 1),
    answers: [{ question, text, photos: [] }],
    photos: i === 2 ? [{ ref: "3" }, { ref: "4" }] : [{ ref: String(i + 1) }],
    message: i === 1 ? "Save me a seat at the reunion!" : "",
  }));
  const blob = await renderBook(
    { title: "School Days Forever", display: "Maya", theme, cover: "0" },
    entries,
    images,
  );
  const pdf = await getDocument({
    data: await blob.arrayBuffer(),
    isEvalSupported: false,
  }).promise;
  const url = URL.createObjectURL(blob);
  return {
    pdf,
    url,
    dispose() {
      URL.revokeObjectURL(url);
      pdf.destroy();
    },
  };
}
