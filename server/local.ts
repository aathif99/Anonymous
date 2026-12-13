import { DatabaseSync } from "node:sqlite";
import type { Message, Settings } from "../shared.ts";

export function localInbox(file: string) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS preferences(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
 INSERT OR IGNORE INTO preferences VALUES(1,'{"enabled":true,"blocked":"","reports":0}');`);
  function settings(): Settings {
    return JSON.parse(
      String(db.prepare("SELECT data FROM preferences WHERE id=1").get()!.data),
    );
  }
  function save(values: Partial<Settings>) {
    db.prepare("UPDATE preferences SET data=? WHERE id=1").run(
      JSON.stringify({ ...settings(), ...values }),
    );
  }
  function insert(row: Message) {
    return db
      .prepare("INSERT OR IGNORE INTO inbox VALUES(?,?)")
      .run(row.id, JSON.stringify(row)).changes;
  }
  function list(): Message[] {
    return db
      .prepare("SELECT data FROM inbox ORDER BY rowid DESC")
      .all()
      .map((r) => JSON.parse(String(r.data)));
  }
  function patch(
    id: string,
    values: Partial<Pick<Message, "is_read" | "is_archived" | "is_favourite">>,
  ) {
    const found = db.prepare("SELECT data FROM inbox WHERE id=?").get(id);
    if (!found) return;
    const row: Message = JSON.parse(String(found.data));
    Object.assign(row, values, { updated_at: new Date().toISOString() });
    row.read_at = row.is_read ? (row.read_at ?? row.updated_at) : null;
    db.prepare("UPDATE inbox SET data=? WHERE id=?").run(
      JSON.stringify(row),
      id,
    );
  }
  function transaction(work: () => void) {
    db.exec("BEGIN IMMEDIATE");
    try {
      work();
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function remove(id: string, report: boolean) {
    transaction(() => {
      if (db.prepare("DELETE FROM inbox WHERE id=?").run(id).changes && report)
        save({ reports: settings().reports + 1 });
    });
  }
  return {
    insert,
    list,
    patch,
    remove,
    save,
    settings,
    transaction,
    close: () => db.close(),
  };
}
