import { localInbox } from "./local.ts";
import { createClient } from "@supabase/supabase-js";

import type { Message, Settings } from "../shared.ts";
export type Patch = Partial<
  Pick<Message, "is_read" | "is_favourite" | "is_archived">
>;
export function storage(
  demo: boolean,
  signal: () => void,
  localFile = ":memory:",
) {
  const {
    SUPABASE_URL: url,
    SUPABASE_SERVICE_ROLE_KEY: key,
    ADMIN_USER_ID: admin,
  } = process.env;
  if (!demo && (!url || !key || !admin))
    throw Error("Configure .env using README.md first");
  const client = () =>
    createClient(url!, key!, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  const db = demo ? null : client();
  db?.channel("private-inbox")
    .on(
      "postgres_changes",
      { schema: "public", table: "settings", event: "UPDATE" },
      signal,
    )
    .subscribe();
  const local = demo ? localInbox(localFile) : null;
  function check<T>(r: { data: T; error: unknown }) {
    if (r.error) throw Error("Database error");
    return r.data!;
  }
  return {
    async login(email: string, password: string, token?: string) {
      if (demo)
        return email === "demo@example.test" &&
          password === process.env.DEMO_PASSWORD &&
          !token
          ? { expires: Date.now() + 3000000 }
          : null;
      const auth = client().auth;
      const { data, error } = token
        ? await auth.verifyOtp({ type: "recovery", token_hash: token })
        : await auth.signInWithPassword({ email, password });
      if (error || data.user?.id !== admin || !data.session) return null;
      return {
        expires: Math.min(
          Date.now() + 3000000,
          (data.session.expires_at ?? 0) * 1000,
        ),
        auth,
      };
    },
    async recover(email: string) {
      if (!db) return;
      const { data } = await db.auth.admin.getUserById(admin!);
      if (data.user?.email === email)
        await client().auth.resetPasswordForEmail(email);
    },
    async settings(): Promise<Settings> {
      return db
        ? (check(
            await db
              .from("settings")
              .select("enabled,blocked,reports")
              .single(),
          ) as Settings)
        : local!.settings();
    },
    async save(values: Partial<Settings>) {
      if (db) check(await db.from("settings").update(values).eq("id", true));
      else local!.save(values);
    },
    async list(): Promise<Message[]> {
      if (!db) return local!.list();
      const all: Message[] = [];
      for (;;) {
        const page = check(
          await db
            .from("messages")
            .select("*")
            .order("created_at", { ascending: false })
            .order("id")
            .range(all.length, all.length + 499),
        );
        all.push(...page);
        if (page.length < 500) return all;
      }
    },
    async add(id: string, content: string) {
      if (db) {
        check(
          await db
            .from("messages")
            .upsert({ id, content }, { ignoreDuplicates: true }),
        );
        return;
      }
      const now = new Date().toISOString();
      if (
        local!.insert({
          id,
          content,
          created_at: now,
          updated_at: now,
          read_at: null,
          is_read: false,
          is_favourite: false,
          is_archived: false,
        })
      )
        signal();
    },
    async patch(id: string, values: Patch) {
      if (db) {
        check(await db.from("messages").update(values).eq("id", id));
        return;
      }
      local!.patch(id, values);
    },
    async remove(id: string, report: boolean) {
      if (db)
        check(
          report
            ? await db.rpc("remove_abuse", { target: id })
            : await db.from("messages").delete().eq("id", id),
        );
      else local!.remove(id, report);
    },
  };
}
