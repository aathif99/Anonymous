import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.ts";
import { localDay, validate } from "../shared.ts";
const origin = "http://localhost:3000";
const password = (process.env.DEMO_PASSWORD = randomUUID());
const credentials = { email: "demo@example.test", password };
function setup() {
  const app = createApp(origin, true);
  const agent = request.agent(app).set("Origin", origin);
  const send = (content: string, id = randomUUID()) =>
    agent.post("/api/messages").send({ id, content, website: "" });
  return { agent, send, app };
}
test("authentication, origin, session revocation and limits", async () => {
  const { agent, app } = setup();
  await agent.get("/api/inbox").expect(401);
  await agent.get("/api/events").expect(401);
  await agent.patch("/api/settings").send({}).expect(401);
  await request(app).post("/api/login").send(credentials).expect(403);
  await agent.post("/api/login").send(credentials).expect(204);
  await agent.get("/api/inbox").expect(200);
  await agent.post("/api/logout").send({}).expect(204);
  await agent.get("/api/inbox").expect(401);
  for (let i = 0; i < 5; i++)
    await agent.post("/api/login").send({}).expect(401);
  await agent.post("/api/login").send(credentials).expect(429);
});
test("moderation, word boundaries, spam control and Colombo midnight", async () => {
  const { send } = setup();
  assert.equal(localDay("2026-12-12T18:30:00Z"), "2026-12-13");
  assert(validate("\u200b"));
  await send("  ").expect(400);
  await send("a ".repeat(1001)).expect(400);
  await send("a ".repeat(1000)).expect(204);
  await send("kys").expect(422);
  await send("a".repeat(40)).expect(422);
  await send("😀").expect(204);
  await send("More").expect(429);
});
test("private inbox, immutable creation, report, pause and blocked phrases", async () => {
  const { agent, send } = setup();
  const id = randomUUID(),
    content = "தமிழ் 😀\nසිංහල <script>";
  await send(content, id).expect(204);
  await send(content, id).expect(204);
  await agent.post("/api/login").send(credentials).expect(204);
  const list = async () => (await agent.get("/api/inbox")).body;
  const first = await list();
  assert.equal(first.messages.length, 1);
  assert.equal(first.messages[0].content, content);
  const path = "/api/messages/" + id;
  await agent.patch(path).send({ content: "overwrite" }).expect(400);
  for (const key of ["is_read", "is_favourite", "is_archived"])
    await agent
      .patch(path)
      .send({ [key]: true })
      .expect(204);
  const row = (await list()).messages[0];
  assert(row.read_at && row.is_archived && row.is_favourite);
  assert.equal(row.created_at, first.messages[0].created_at);
  await agent.delete(path).send({ report: true }).expect(204);
  assert.equal((await list()).settings.reports, 1);
  assert.deepEqual((await list()).messages, []);
  await agent
    .patch("/api/settings")
    .send({ enabled: true, blocked: "foo" })
    .expect(204);
  await send("Foo").expect(422);
  await agent
    .patch("/api/settings")
    .send({ enabled: false, blocked: "" })
    .expect(204);
  await send("hey").expect(409);
});
