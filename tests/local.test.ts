import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localInbox } from "../server/local.ts";
test("local messages survive reopening, including flags and deliberate deletion", () => {
  const dir = mkdtempSync(join(tmpdir(), "anonymous-inbox-"));
  const path = join(dir, "test.sqlite");
  let db = localInbox(path);
  try {
    const now = new Date().toISOString();
    db.insert({
      id: "test",
      content: "Hello 🌍",
      created_at: now,
      updated_at: now,
      is_read: false,
      is_archived: false,
      is_favourite: false,
      read_at: null,
    });
    db.patch("test", { is_read: true, is_favourite: true, is_archived: true });
    db.save({ enabled: false });
    db.close();
    db = localInbox(path);
    const [row] = db.list();
    assert.equal(row.content, "Hello 🌍");
    assert.equal(row.created_at, now);
    assert(row.read_at && row.is_favourite && row.is_archived);
    assert.equal(db.settings().enabled, false);
    db.remove("test", true);
    db.close();
    db = localInbox(path);
    assert.equal(db.list().length, 0);
    assert.equal(db.settings().reports, 1);
  } finally {
    db.close();
    rmSync(dir, { recursive: true });
  }
});
