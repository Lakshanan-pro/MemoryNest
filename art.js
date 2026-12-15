// Original vector stickers. Only static shapes and palette values enter this markup.
const path = (d, c, s = "none", w = 2) =>
  `<path d="${d}" fill="${c}" stroke="${s}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const dot = (x, y, r, c) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const group = (x, y, z, angle, art) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${z})">${art}</g>`;
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const radial = (n, art) => repeat(n, (i) => group(0, 0, 1, (i * 360) / n, art));
const gold = "#ffbc34",
  rose = "#ee6386",
  cream = "#fff9df",
  dark = "#39263c";
const star = (c = gold) =>
  path("M0 -39 Q4 -5 29 0 Q3 5 0 39 Q-5 5 -29 0 Q-4 -5 0 -39", c);
const flower = (c, n = 8) =>
  radial(n, path("M0 0 C-41 -67 41 -67 0 0", c)) +
  dot(0, 0, 16, gold) +
  radial(9, dot(0, -10, 1.5, "#c97228"));
const leaf =
  path("M0 0 Q-10 -28 -39 -25 Q-32 1 0 0", "#628653") +
  path("M0 0 L-30 -20", "none", "#abc28a", 1.5);
const sprig =
  path("M-28 46 Q-2 11 14 -44", "none", "#416644", 3) +
  repeat(
    3,
    (i) =>
      group(-20 + i * 10, 31 - i * 22, 1 - i * 0.11, 14, leaf) +
      group(-17 + i * 10, 31 - i * 22, 0.9 - i * 0.1, 101, leaf),
  );
const heart =
  path(
    "M0 41 C-93 -14 -23 -63 0 -25 C22 -63 91 -15 0 41",
    "#f37f99",
    "#fff",
    4,
  ) + path("M-36 -12 Q-33 -25 -22 -25", "none", "white", 5);
const bow =
  path(
    "M0 0 Q-6 34 -37 42 L-25 44 -23 54 Q0 40 0 0 M0 0 Q6 34 37 42 L25 44 23 54 Q0 40 0 0",
    "#ec6996",
    "#ad3e69",
  ) +
  path(
    "M0 0 Q-58 -72 -45 -4 Q-49 26 0 0 Q55 30 46 -6 Q52 -69 0 0",
    "#ffafc9",
    "#ad3e69",
  ) +
  path("M-7 0 Q-32 -18 -37 -9 M7 0 Q32 -18 37 -9", "none", "#c4577c", 3) +
  dot(0, 0, 11, "#e15b90");
const sun =
  radial(14, path("M-6 -30 L0 -55 L6 -30", gold)) +
  dot(0, 0, 30, "#ffae25") +
  dot(-10, -5, 3, dark) +
  dot(10, -5, 3, dark) +
  path("M-10 7 Q0 20 10 7", "none", dark, 3);
const ghost =
  path(
    "M-36 41 V-10 A36 36 0 0 1 36 -10 V41 L18 30 0 43 -18 30Z",
    "white",
    dark,
    4,
  ) +
  dot(-12, -9, 6, dark) +
  dot(12, -9, 6, dark) +
  dot(0, 7, 4, dark) +
  dot(-23, 2, 5, "#ffb2ae") +
  dot(23, 2, 5, "#ffb2ae");
const moon =
  path("M17 -45 A46 46 0 1 0 46 19 A38 38 0 0 1 17 -45", gold) +
  group(23, -13, 0.44, 10, star(rose));
const bat =
  path(
    "M-9 -9 L-15 -30 L0 -21 15 -30 9 -9 Q37 -44 56 -17 Q35 -15 38 7 Q14 1 0 33 Q-14 1 -38 7 Q-35 -15 -56 -17",
    dark,
  ) +
  dot(-5, -9, 2, gold) +
  dot(5, -9, 2, gold);
const seal =
  radial(24, path("M-8 -38 L0 -49 8 -38", "#a24834")) +
  dot(0, 0, 41, "#933a30") +
  dot(0, 0, 35, "#dc9572") +
  dot(0, 0, 32, "#ae4f3f") +
  group(0, 0, 0.5, -22, sprig);
const post =
  path("M-50 -35 H50 V35 H-50Z", "#fdf2d2", "#9e6e4e") +
  path("M-50 -35 L0 7 50 -35 M-50 35 L-8 0 M50 35 L8 0", "none", "#9e6e4e") +
  group(0, 6, 0.34, 0, seal);
const deco =
  radial(8, path("M0 0 L-11 -26 0 -53 11 -26Z", "none", "#b58b40", 3)) +
  dot(0, 0, 9, "#143b39");
const bolt = path(
  "M8 -51 L-37 6 -6 6 -18 51 39 -14 9 -14 24 -51Z",
  gold,
  dark,
  4,
);
const vinyl =
  dot(0, 0, 48, dark) +
  radial(4, path("M-15 -36 Q0 -44 15 -36", "none", "#6e577c", 3)) +
  dot(0, 0, 21, rose) +
  dot(0, 0, 6, cream);
const smile =
  dot(0, 0, 46, gold) +
  dot(-14, -10, 6, dark) +
  dot(14, -10, 6, dark) +
  path("M-26 7 Q0 45 26 7", "none", dark, 5);
const daisy = flower("#fffef7", 11),
  poppy = flower("#ee735b", 6);
const art = [
  [bow, heart, flower("#b29ae3", 6)],
  [post, seal, sprig],
  [deco, star("#b58b40"), deco],
  [poppy, sprig, daisy],
  [vinyl, bolt, smile],
  [sun, daisy, star("#ee862b")],
  [ghost, moon, bat],
];
export function sticker(t, i = 0) {
  const [a, b, c] = art[t];
  const cluster =
    group(-20, 12, 0.67, -16, b) +
    group(19, 12, 0.55, 14, c) +
    group(-3, -18, 0.62, 8, a);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-64 -64 128 128" width="128" height="128">${[a, b, c, cluster][i]}</svg>`;
}
