import { execFileSync } from "node:child_process";
import { postgresURL } from "./database.js";
const env = process.env;
const connection = postgresURL(env);
const schema = "prisma/pg/schema.prisma";
function prisma(...args) {
  execFileSync("prisma", [...args, "--schema", schema], {
    stdio: "inherit",
    env: {
      ...env,
      DATABASE_URL: connection || "postgresql://localhost/unconfigured",
    },
  });
}
prisma("generate");
execFileSync("vite", ["build"], { stdio: "inherit" });
if (!connection)
  console.warn("Connect Prisma Postgres in Vercel to enable accounts.");
else if (env.VERCEL_ENV === "production") prisma("migrate", "deploy");
