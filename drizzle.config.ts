import type { Config } from "drizzle-kit";

export default {
  schema: "./src/drizzle/schema.ts",
  dialect: "sqlite",
  out: "./drizzle",
} satisfies Config;
