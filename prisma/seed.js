import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { suggestions } from "../shared.js";
if (process.env.NODE_ENV === "production" || !process.env.SEED_EMAIL)
  throw Error("Specify SEED_EMAIL for a registered development account");
const db = new PrismaClient();
const user = await db.user.findUniqueOrThrow({
  where: { email: process.env.SEED_EMAIL },
});
await db.scrapbook.create({
  data: {
    uid: user.id,
    title: "School Days Forever",
    display: user.name,
    description: "Tell me a story from our school days!",
    dedication: "",
    theme: 0,
    questions: {
      create: suggestions.map((text, position) => ({
        text,
        position,
        long: true,
        required: false,
        photos: 2,
      })),
    },
  },
});
await db.$disconnect();
