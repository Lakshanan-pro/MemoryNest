// Keep the static search metadata, sitemap and account emails on the same domain.
export function publicOrigin(env) {
  const current = "https://memoweave-app.vercel.app";
  const configured = env.ORIGIN ? new URL(env.ORIGIN).origin : current;
  return configured === "https://memorynest-ten.vercel.app"
    ? current
    : configured;
}
