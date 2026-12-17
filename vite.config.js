import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { defineConfig } from "vite";

const site = new URL(process.env.ORIGIN || "https://memorynest-ten.vercel.app")
  .origin;
const brand = "MemoWeave";
const pages = {
  "/index.html": {
    path: "/",
    title: "MemoWeave | Free Digital Scrapbook Maker for Friends",
    description:
      "Make a digital scrapbook with friends. Share one link to collect stories, messages and photos, then download a printable PDF memory book for free.",
  },
  "/scrapbook-questions.html": {
    path: "/scrapbook-questions",
    title:
      "24 Friendship Scrapbook Questions for Friends & Farewells | MemoWeave",
    description:
      "Choose from 24 funny, heartfelt and nostalgic questions for a friendship scrapbook, college farewell or digital slam book. Copy your favourites into MemoWeave.",
  },
};
export default defineConfig({
  build: {
    rolldownOptions: {
      input: ["index.html", "app.html", "scrapbook-questions.html"],
    },
  },
  plugins: [
    {
      name: "pdf-emoji-art",
      apply: "build",
      generateBundle() {
        // A single same-origin asset keeps emoji choices out of request logs.
        const dir = "node_modules/twemoji-svg/dist/";
        const icons = {};
        for (const file of readdirSync(dir)) {
          if (!file.endsWith(".svg")) continue;
          const key = file.slice(0, -4).replaceAll("-fe0f", "");
          icons[key] = readFileSync(dir + file, "utf8");
        }
        this.emitFile({
          type: "asset",
          fileName: "assets/twemoji-17.bin",
          source: gzipSync(JSON.stringify(icons)),
        });
      },
    },
    {
      name: "memoweave-head",
      transformIndexHtml(html, ctx) {
        const page = pages[ctx.path];
        const tags = [];
        const tag = (tag, attrs, children) =>
          tags.push({ tag, attrs, children, injectTo: "head" });
        const meta = (name, content) =>
          tag("meta", {
            [name.startsWith("og:") ? "property" : "name"]: name,
            content,
          });
        tag("link", {
          rel: "icon",
          type: "image/png",
          sizes: "96x96",
          href: "/favicon.png",
        });
        tag("link", { rel: "apple-touch-icon", href: "/apple-touch-icon.png" });
        meta("theme-color", "#df493f");
        tag("title", {}, page?.title || brand);
        if (!page) {
          meta("robots", "noindex, nofollow");
          return tags;
        }
        const url = site + page.path;
        tag("link", { rel: "canonical", href: url });
        meta("description", page.description);
        meta("og:site_name", brand);
        meta("og:type", "website");
        meta("og:title", page.title);
        meta("og:description", page.description);
        meta("og:url", url);
        meta("og:image", site + "/memoweave-share.jpg");
        meta("og:image:alt", "MemoWeave scrapbook with two photos of friends");
        meta("twitter:card", "summary_large_image");
        if (page.path === "/")
          tag(
            "script",
            { type: "application/ld+json" },
            JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "WebSite",
                  name: brand,
                  url,
                  publisher: { "@id": url + "#brand" },
                },
                {
                  "@type": "Organization",
                  "@id": url + "#brand",
                  name: brand,
                  url,
                  logo: site + "/memoweave.png",
                },
              ],
            }),
          );
        return tags;
      },
    },
  ],
});
