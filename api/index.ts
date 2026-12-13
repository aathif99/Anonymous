import { createApp } from "../server/app.ts";
const origin =
  process.env.ORIGIN ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL
    : "");
if (!origin.startsWith("https://") || new URL(origin).origin !== origin)
  throw Error("Set ORIGIN to the HTTPS production URL without trailing slash");
export default createApp(origin, false, undefined, true);
