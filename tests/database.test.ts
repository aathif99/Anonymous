import { PGlite } from "@electric-sql/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("migration, access controls, timestamps, filtering and pause", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(
      "create role anon; create role authenticated; create role service_role bypassrls; create publication supabase_realtime;",
    );
    await pg.exec(
      readFileSync("supabase/migrations/001_inbox.sql", "utf8").replace(
        /^\uFEFF/,
        "",
      ),
    );
    await pg.exec(
      readFileSync("supabase/migrations/002_vercel.sql", "utf8").trim(),
    );
    for (const role of ["anon", "authenticated"]) {
      await pg.exec("set role " + role);
      for (const query of [
        "select * from admin_sessions",
        "select * from request_limits",
        "select record_attempt('test',60)",
      ])
        await assert.rejects(pg.exec(query));
    }
    await pg.exec("set role service_role");
    await pg.exec(
      "insert into admin_sessions values ('expired',gen_random_uuid(),now()-interval '1 hour')",
    );
    for (const expected of [1, 2])
      assert.equal(
        (await pg.query<any>("select record_attempt('test',60) as hits"))
          .rows[0].hits,
        expected,
      );
    assert.equal(
      (await pg.query("select * from admin_sessions")).rows.length,
      0,
    );
    await pg.query("insert into messages(content) values ($1)", [
      "hello ".repeat(1000).trim(),
    ]);
    await assert.rejects(
      pg.query("insert into messages(content) values ($1)", [
        "hello ".repeat(1001),
      ]),
    );
    const {
      rows: [before],
    } = await pg.query<any>("select * from messages");
    const {
      rows: [after],
    } = await pg.query<any>(
      "update messages set is_read=true,created_at='2000-01-01' returning *",
    );
    assert.deepEqual(before.created_at, after.created_at);
    assert(after.read_at);
    for (const role of ["anon", "authenticated"]) {
      await pg.exec("set role " + role);
      for (const sql of [
        "select * from messages",
        "delete from messages",
        "select * from settings",
        "insert into messages(content) values ('x')",
        "update messages set is_read=false",
        "select remove_abuse(gen_random_uuid())",
      ])
        await assert.rejects(pg.exec(sql));
    }
    await pg.exec("set role service_role;update settings set enabled=false");
    await assert.rejects(pg.exec("insert into messages(content) values ('x')"));
    await pg.query("select remove_abuse($1)", [before.id]);
    assert.equal((await pg.query("select * from messages")).rows.length, 0);
  } finally {
    await pg.close();
  }
});
