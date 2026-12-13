import { mkdirSync } from "node:fs";
import "dotenv/config";
import express from "express";
import path from "node:path";
import { createApp } from "./app.ts";
const port = Number(process.env.PORT || 3187),
  origin = process.env.ORIGIN || "http://localhost:" + port;
const demo = process.argv.includes("--demo");
if (
  demo &&
  !process.env.DEMO_PASSWORD &&
  process.env.NODE_ENV !== "production"
) {
  process.env.DEMO_PASSWORD = crypto.randomUUID();
  console.log(
    "Local inbox login - demo@example.test -",
    process.env.DEMO_PASSWORD,
  );
}
if (demo) mkdirSync(".local-inbox", { recursive: true, mode: 0o700 });
const app = createApp(
  origin,
  demo,
  demo ? ".local-inbox/messages.sqlite" : undefined,
);
app.use(express.static("dist"));
app.get("/{*path}", (req, res) =>
  res
    .status(
      ["/", "/admin", "/admin/login", "/admin/reset"].includes(req.path)
        ? 200
        : 404,
    )
    .sendFile(path.resolve("dist/index.html")),
);
app.listen(port, demo ? "127.0.0.1" : "0.0.0.0", () => console.log(origin));
