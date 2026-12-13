import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { randomBytes } from "node:crypto";
import { storage } from "./storage.ts";
import { validate, unavailable } from "../shared.ts";
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const memoryLimit = (max: number, windowMs: number) =>
  rateLimit({
    limit: max,
    windowMs,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts. Please try again later." },
  });
export function createApp(
  origin: string,
  demo = false,
  localFile?: string,
  serverless = false,
) {
  if (
    demo &&
    (!process.env.DEMO_PASSWORD ||
      process.env.NODE_ENV === "production" ||
      !/^http:\/\/localhost:\d+$/.test(origin))
  )
    throw Error("Demo requires localhost and DEMO_PASSWORD");
  const app = express(),
    secure = origin.startsWith("https:");
  if (process.env.NODE_ENV === "production" && !secure)
    throw Error("Set HTTPS ORIGIN");
  if (!secure && !demo && !origin.startsWith("http://localhost:"))
    throw Error("HTTPS required");
  const listeners = new Set<() => void>();
  const store = storage(
    demo,
    () => listeners.forEach((fn) => fn()),
    localFile,
    serverless,
  );
  const limit = (max: number, ms: number): express.RequestHandler =>
    serverless
      ? async (req, res, next) => {
          const hits = await store.attempt(
            ipKeyGenerator(req.ip || "unknown"),
            max + "-" + ms,
            ms / 1000,
          );
          if (hits > max)
            return res
              .status(429)
              .json({ error: "Too many attempts. Please try again later." });
          next();
        }
      : memoryLimit(max, ms);
  type Session = NonNullable<Awaited<ReturnType<typeof store.login>>>;
  const sessions = new Map<string, Session>();
  if (!serverless)
    setInterval(() => {
      for (const [key, v] of sessions)
        if (v.expires < Date.now()) sessions.delete(key);
    }, 60000).unref();
  app.set(
    "trust proxy",
    serverless ? 1 : Number(process.env.TRUST_PROXY_HOPS || 0),
  );
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          upgradeInsecureRequests: secure ? [] : null,
          frameAncestors: ["'none'"],
          scriptSrc: ["'self'"],
        },
      },
      strictTransportSecurity: secure ? undefined : false,
    }),
  );
  const api = express.Router();
  app.use("/api", api);
  api.use(
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (
        req.method !== "GET" &&
        (req.headers.origin !== origin || !req.is("application/json"))
      )
        return res
          .status(403)
          .json({ error: "Invalid request origin or type." });
      next();
    },
    express.json({ limit: "160kb" }),
    cookieParser(),
  );
  api.get("/mode", (_, res) => {
    res.json({ poll: serverless });
  });
  api.get("/status", async (_, res) => {
    res.json({ enabled: (await store.settings()).enabled });
  });
  api.post(
    "/messages",
    limit(6, 60000),
    limit(40, 3600000),
    async (req, res) => {
      const { content, id, website } = req.body ?? {};
      if (
        typeof content !== "string" ||
        typeof id !== "string" ||
        !uuid.test(id) ||
        website !== ""
      )
        return res.status(400).json({ error: "Invalid submission." });
      const problem = validate(content);
      if (problem) return res.status(400).json({ error: problem });
      const { enabled, blocked } = await store.settings();
      if (!enabled) return res.status(409).json({ error: unavailable });
      const normalize = (s: string) =>
        s
          .normalize("NFKC")
          .replace(/\p{Cf}/gu, "")
          .toLowerCase()
          .trim();
      const plain = normalize(content);
      if (
        /\b(?:kill yourself|kys|i will kill you)\b|(.)(?:\1){29}|(?:https?:\/\/[\s\S]*?){4}/u.test(
          plain,
        ) ||
        blocked
          .split("\n")
          .map(normalize)
          .some((word) => word && plain.includes(word))
      )
        return res.status(422).json({
          error: "Please remove spam or abusive language and try again.",
        });
      await store.add(id, content.trim());
      res.sendStatus(204);
    },
  );
  const attempts = limit(6, 900000);
  api.post("/login", attempts, async (req, res) => {
    const { email, password } = req.body ?? {};
    const session =
      typeof email === "string" &&
      typeof password === "string" &&
      email &&
      password &&
      (await store.login(email, password));
    if (!session)
      return res.status(401).json({ error: "Invalid login details." });
    const id = randomBytes(32).toString("hex");
    sessions.delete(req.cookies.sid);
    if (serverless) {
      await session.auth?.signOut({ scope: "local" });
      if (typeof req.cookies.sid === "string" && req.cookies.sid)
        await store.forget(req.cookies.sid);
      await store.remember(id, session.expires);
    } else sessions.set(id, session);
    res
      .cookie("sid", id, {
        secure,
        httpOnly: true,
        sameSite: "strict",
        path: "/api",
        maxAge: session.expires - Date.now(),
      })
      .sendStatus(204);
  });
  api.post("/recover", limit(3, 900000), async (req, res) => {
    if (typeof req.body?.email === "string")
      await store.recover(req.body.email).catch(() => {});
    res.sendStatus(204);
  });
  async function passwordChange(
    session: Session | undefined,
    password: string,
  ) {
    if (
      !session ||
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 128
    )
      return false;
    if (session.auth) {
      const { error } = await session.auth.updateUser({ password });
      if (error) return false;
      await session.auth.signOut();
    } else process.env.DEMO_PASSWORD = password;
    if (serverless) await store.forget();
    else sessions.clear();
    return true;
  }
  api.post("/reset", attempts, async (req, res) => {
    const { token, password } = req.body ?? {};
    if (
      typeof token !== "string" ||
      !token ||
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 128 ||
      !(await passwordChange(
        (await store.login("", "", token)) ?? undefined,
        password,
      ))
    )
      return res.status(400).json({
        error: "Reset failed. Request a new link and use a strong password.",
      });
    res.sendStatus(204);
  });
  api.use(async (req, res, next) => {
    if (serverless) {
      if (!(await store.authorized(req.cookies.sid)))
        return res.status(401).json({ error: "Sign in again." });
      return next();
    }
    const s = sessions.get(req.cookies.sid);
    if (!s || s.expires <= Date.now())
      return res.status(401).json({ error: "Sign in again." });
    next();
  });
  api.post("/password", async (req, res) => {
    if (serverless) {
      const password = req.body?.password;
      if (
        typeof password !== "string" ||
        password.length < 12 ||
        password.length > 128 ||
        !(await store.changeAdminPassword(password))
      )
        return res.status(400).json({ error: "Choose a stronger password." });
      await store.forget();
      return res.clearCookie("sid", { path: "/api" }).sendStatus(204);
    }
    if (
      !(await passwordChange(sessions.get(req.cookies.sid), req.body?.password))
    )
      return res
        .status(400)
        .json({ error: "Choose a stronger password or sign in again." });
    res.clearCookie("sid", { path: "/api" }).sendStatus(204);
  });
  api.post("/logout", async (req, res) => {
    if (serverless) await store.forget(req.cookies.sid);
    const s = sessions.get(req.cookies.sid);
    sessions.delete(req.cookies.sid);
    res.clearCookie("sid", { path: "/api" }).sendStatus(204);
    await s?.auth?.signOut({ scope: "local" });
  });
  api.get("/inbox", async (_, res) => {
    res.json({
      messages: await store.list(),
      settings: await store.settings(),
    });
  });
  if (!serverless)
    api.get("/events", (req, res) => {
      res.set({
        "Content-Type": "text/event-stream",
        "X-Accel-Buffering": "no",
      });
      res.flushHeaders();
      const push = () => {
        const s = sessions.get(req.cookies.sid);
        if (!s || s.expires <= Date.now()) res.end();
        else res.write("data: refresh\n\n");
      };
      listeners.add(push);
      push();
      const timer = setInterval(push, 60000);
      const heartbeat = setInterval(() => res.write(": keepalive\n\n"), 15000);
      res.on("close", () => {
        listeners.delete(push);
        clearInterval(timer);
        clearInterval(heartbeat);
      });
    });
  api.patch("/settings", async (req, res) => {
    const { enabled, blocked } = req.body ?? {};
    if (
      typeof enabled !== "boolean" ||
      typeof blocked !== "string" ||
      blocked.length > 4000
    )
      return res.status(400).json({ error: "Invalid settings." });
    await store.save({ enabled, blocked });
    res.sendStatus(204);
  });
  api.patch("/messages/:id", async (req, res) => {
    const keys = Object.keys(req.body ?? {}),
      key = keys[0];
    if (
      !uuid.test(req.params.id) ||
      keys.length !== 1 ||
      !["is_read", "is_archived", "is_favourite"].includes(key) ||
      typeof req.body[key] !== "boolean"
    )
      return res.status(400).json({ error: "Invalid change." });
    await store.patch(req.params.id, { [key]: req.body[key] });
    res.sendStatus(204);
  });
  api.delete("/messages/:id", async (req, res) => {
    if (!uuid.test(req.params.id))
      return res.status(400).json({ error: "Invalid message." });
    await store.remove(req.params.id, req.body?.report === true);
    res.sendStatus(204);
  });
  api.use((_, res) => {
    res.sendStatus(404);
  });
  api.use(((err, req, res, next) => {
    res
      .status(err.status === 413 ? 413 : err instanceof SyntaxError ? 400 : 503)
      .json({ error: "Request failed. Please try again." });
  }) as express.ErrorRequestHandler);
  return app;
}
