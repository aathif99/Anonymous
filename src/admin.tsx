import { useState, useRef, useEffect, useCallback } from "react";
import {
  LayoutDashboard,
  Inbox,
  Mail,
  MailOpen,
  Star,
  Archive,
  Settings,
  LogOut,
  Menu,
  X,
  Eye,
  EyeOff,
  Trash2,
  ArchiveRestore,
  Flag,
  Copy,
  Share2,
  QrCode,
  CalendarDays,
  Ghost,
  LoaderCircle,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { api, Theme, Logo, Modal, Skeleton } from "./ui";
import { localDay, type Message, type Settings as Config } from "../shared";
const resetToken = new URLSearchParams(location.hash.slice(1)).get("token");
if (resetToken) history.replaceState(null, "", location.pathname);
function Password() {
  const [visible, toggle] = useState(false);
  return (
    <label>
      Password
      <div className="relative">
        <input
          name="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete={
            location.pathname === "/admin/login"
              ? "current-password"
              : "new-password"
          }
          type={visible ? "text" : "password"}
          placeholder="At least 12 characters"
        />
        <button
          type="button"
          className="icon absolute bottom-0 right-1"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </label>
  );
}
function Login() {
  const reset = location.pathname === "/admin/reset";
  const [forgot, set] = useState(false),
    [note, tell] = useState(""),
    [busy, wait] = useState(false);
  return (
    <>
      <header className="row">
        <Logo />
        <Theme />
      </header>
      <form
        className="home login glass stack enter"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          tell("");
          const data = Object.fromEntries(new FormData(e.currentTarget));
          try {
            await api(reset ? "reset" : forgot ? "recover" : "login", {
              ...data,
              token: resetToken,
            });
            if (forgot)
              tell(
                "If the address matches, check your email for a reset link.",
              );
            else location.replace(reset ? "/admin/login" : "/admin");
          } catch (e) {
            tell((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <h2>
          {reset
            ? "Choose a new password"
            : forgot
              ? "Recover access"
              : "Admin login"}
        </h2>
        {!reset && (
          <label>
            Email address
            <input type="email" name="email" autoComplete="username" required />
          </label>
        )}
        {!forgot && <Password />}
        {note && <p role="alert">{note}</p>}
        <button className="primary" disabled={busy}>
          {busy ? (
            <LoaderCircle className="animate-spin" />
          ) : reset ? (
            "Change password"
          ) : forgot ? (
            "Send reset link"
          ) : (
            "Login"
          )}
        </button>
        {!reset && (
          <button
            type="button"
            className="accent"
            onClick={() => {
              set(!forgot);
              tell("");
            }}
          >
            {forgot ? "Back to login" : "Forgot password?"}
          </button>
        )}
      </form>
    </>
  );
}
const links = [
  "Dashboard",
  "All Messages",
  "Unread Messages",
  "Favourites",
  "Archived Messages",
  "Settings",
];
const icons = [LayoutDashboard, Inbox, Mail, Star, Archive, Settings];
const timeFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Colombo",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Colombo",
  day: "numeric",
  month: "long",
  year: "numeric",
});
function relative(date: string, now: number) {
  const mins = Math.floor((now - Date.parse(date)) / 60000);
  if (mins < 1) return "Just now";
  const days =
    (Date.parse(localDay(now)) - Date.parse(localDay(date))) / 86400000;
  if (days === 1) return "Yesterday";
  const [n, unit] =
    days > 1
      ? [days, "day"]
      : mins >= 60
        ? [Math.floor(mins / 60), "hour"]
        : [mins, "minute"];
  return n + " " + unit + (n === 1 ? "" : "s") + " ago";
}
type Action = (
  path: string,
  body: unknown,
  method?: string,
) => Promise<boolean>;
function Preferences({
  config,
  act,
  notify,
  tell,
}: {
  config: Config;
  act: Action;
  notify: boolean;
  tell: (value: boolean) => void;
}) {
  const [qr, show] = useState(false),
    [status, set] = useState("");
  const url = location.origin + "/";
  return (
    <div className="stack prefs">
      <form
        className="glass stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          if (
            await act(
              "settings",
              { enabled: data.has("enabled"), blocked: data.get("blocked") },
              "PATCH",
            )
          )
            set("Settings saved.");
        }}
      >
        <label>
          <input
            type="checkbox"
            name="enabled"
            defaultChecked={config.enabled}
          />{" "}
          Accept incoming messages
        </label>
        <label>
          Blocked words or phrases
          <textarea
            name="blocked"
            maxLength={4000}
            rows={4}
            defaultValue={config.blocked}
            placeholder="One phrase per line"
          />
        </label>
        <p>
          Spam and threat filters are always active. Reports recorded:{" "}
          {config.reports}
        </p>
        <button className="primary">Save settings</button>
      </form>
      <div className="glass stack">
        <h2>Preferences</h2>
        <label>
          <input
            type="checkbox"
            checked={notify}
            onChange={(e) => tell(e.target.checked)}
          />{" "}
          New message alerts on this device
        </label>
        <div className="row">
          Appearance <Theme />
        </div>
      </div>
      <div className="glass stack">
        <h2>Share your link</h2>
        <p>{url}</p>
        <div className="flex gap-3 flex-wrap">
          <button
            onClick={() =>
              navigator.clipboard.writeText(url).then(
                () => set("Link copied."),
                () => set("Copy the link above manually."),
              )
            }
          >
            <Copy />
            Copy link
          </button>
          <button onClick={() => show(!qr)}>
            <QrCode />
            QR code
          </button>
          <a
            href={"https://wa.me/?text=" + encodeURIComponent(url)}
            target="_blank"
            rel="noreferrer"
          >
            <Share2 />
            WhatsApp
          </a>
        </div>
        {qr && <QRCodeSVG value={url} size={192} marginSize={4} />}
      </div>
      {status && (
        <button className="accent" onClick={() => set("")}>
          {status} <X />
        </button>
      )}
      <form
        className="glass stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await act(
              "password",
              Object.fromEntries(new FormData(e.currentTarget)),
            )
          )
            location.replace("/admin/login");
        }}
      >
        <h2>Change password</h2>
        <Password />
        <button className="primary">Update and sign out</button>
      </form>
    </div>
  );
}
function Dashboard() {
  const [data, set] = useState<{ messages: Message[]; settings: Config }>(),
    [page, go] = useState(0),
    [menu, open] = useState(false),
    [search, find] = useState(""),
    [date, filter] = useState(""),
    [old, sort] = useState(false),
    [expanded, expand] = useState(""),
    [remove, confirm] = useState<{ id: string; report: boolean }>(),
    [notice, tell] = useState(""),
    [notify, alerts] = useState(localStorage.alerts !== "off"),
    [now, tick] = useState(Date.now()),
    [limit, more] = useState(30);
  const newest = useRef<string | undefined>(undefined),
    seq = useRef(0);
  const refresh = useCallback(async () => {
    const n = ++seq.current;
    try {
      const value = await api("inbox");
      if (n !== seq.current) return;
      const first = value.messages[0]?.created_at ?? "";
      if (
        newest.current !== undefined &&
        first > newest.current &&
        localStorage.alerts !== "off"
      )
        tell("New anonymous message");
      newest.current = first;
      set(value);
      tick(Date.now());
    } catch {
      tell("Couldn’t load the inbox. Retrying…");
    }
  }, []);
  useEffect(() => {
    refresh();
    let es: EventSource | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    api("mode")
      .then(({ poll: usePolling }) => {
        if (stopped) return;
        if (usePolling) {
          poll = setInterval(() => {
            if (!document.hidden) refresh();
          }, 5000);
          return;
        }
        es = new EventSource("/api/events");
        es.onmessage = refresh;
        es.onerror = refresh;
      })
      .catch(() => {
        if (!stopped) poll = setInterval(refresh, 10000);
      });
    const timer = setInterval(() => tick(Date.now()), 15000);
    return () => {
      stopped = true;
      es?.close();
      clearInterval(poll);
      clearInterval(timer);
    };
  }, [refresh]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => tell(""), 5000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const act: Action = async (path, body, method) => {
    try {
      await api(path, body, method);
      if (path !== "password" && path !== "logout") await refresh();
      return true;
    } catch (e) {
      tell((e as Error).message);
      return false;
    }
  };
  const list = data?.messages ?? [];
  const unread = list.filter((m) => !m.is_read).length;
  const matches = list.filter(
    (m) =>
      (page !== 0 || !m.is_archived) &&
      (page !== 2 || !m.is_read) &&
      (page !== 3 || m.is_favourite) &&
      (page !== 4 || m.is_archived) &&
      (!date || localDay(m.created_at) === date) &&
      m.content.toLowerCase().includes(search.trim().toLowerCase()),
  );
  if (old) matches.reverse();
  const stats = [
    list.length,
    unread,
    list.length - unread,
    list.filter((m) => localDay(m.created_at) === localDay(now)).length,
    list.filter((m) => m.is_favourite).length,
    list.filter((m) => m.is_archived).length,
  ];
  return (
    <div className="dashboard">
      {menu && (
        <button
          className="veil"
          aria-label="Close navigation"
          onClick={() => open(false)}
        />
      )}
      <aside className={menu ? "shown" : ""}>
        <div className="row">
          <Logo />
          <button
            className="icon mobile"
            aria-label="Close"
            onClick={() => open(false)}
          >
            <X />
          </button>
        </div>
        {links.map((name, i) => {
          const Icon = icons[i];
          return (
            <button
              key={name}
              className={page === i ? "active" : ""}
              onClick={() => {
                go(i);
                open(false);
                find("");
                filter("");
                more(30);
                expand("");
              }}
            >
              <Icon />
              {name}
              {i === 2 && <b>{unread}</b>}
            </button>
          );
        })}
        <button
          className="mt-auto"
          onClick={async () => {
            if (await act("logout", {})) location.replace("/admin/login");
          }}
        >
          <LogOut />
          Logout
        </button>
      </aside>
      <main>
        <div className="row gap-3 mb-6">
          <button
            className="icon mobile"
            aria-label="Menu"
            onClick={() => open(true)}
          >
            <Menu />
          </button>
          <h1>{page ? links[page] : "Welcome back, Aathif!"}</h1>
          <Theme />
        </div>
        {!data ? (
          <Skeleton />
        ) : page === 5 ? (
          <Preferences
            config={data.settings}
            act={act}
            notify={notify}
            tell={(v) => {
              alerts(v);
              localStorage.alerts = v ? "on" : "off";
            }}
          />
        ) : (
          <section key={page} className="enter stack">
            {page === 0 && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    "Total Messages",
                    "Unread Messages",
                    "Read Messages",
                    "Today’s Messages",
                    "Favourite Messages",
                    "Archived Messages",
                  ].map((label, i) => {
                    const Icon = [
                      Inbox,
                      Mail,
                      MailOpen,
                      CalendarDays,
                      Star,
                      Archive,
                    ][i];
                    return (
                      <div className="glass stat" key={label}>
                        <div className="row">
                          <strong>{stats[i]}</strong>
                          <Icon className="accent" />
                        </div>
                        {label}
                      </div>
                    );
                  })}
                </div>
                <h2>Inbox</h2>
              </>
            )}
            <div className="filters">
              <input
                aria-label="Search messages"
                type="search"
                placeholder="Search messages…"
                value={search}
                onChange={(e) => find(e.target.value)}
              />
              <input
                aria-label="Filter by date"
                type="date"
                value={date}
                onChange={(e) => filter(e.target.value)}
              />
              <select
                aria-label="Sort"
                value={+old}
                onChange={(e) => sort(e.target.value === "1")}
              >
                <option value="0">Newest first</option>
                <option value="1">Oldest first</option>
              </select>
            </div>
            {!matches.length && (
              <div className="glass text-center p-10">
                <Inbox className="mx-auto mb-3 accent" />
                No messages here
              </div>
            )}
            {matches.slice(0, limit).map((m) => {
              const full = expanded === m.id,
                long =
                  m.content.length > 230 || m.content.split("\n").length > 4,
                d = new Date(m.created_at);
              const change = (
                key: "is_archived" | "is_favourite" | "is_read",
              ) => act("messages/" + m.id, { [key]: !m[key] }, "PATCH");
              function view() {
                expand(full ? "" : m.id);
                if (!full && !m.is_read) change("is_read");
              }
              return (
                <article className="glass stack" key={m.id}>
                  <div className="row">
                    <strong className="flex items-center gap-2">
                      <Ghost className="accent" />
                      Anonymous
                    </strong>
                    <button
                      className="privacy"
                      onClick={() => change("is_read")}
                      title={m.is_read ? "Mark unread" : "Mark read"}
                    >
                      {m.is_read ? "Read" : "Unread"}
                    </button>
                  </div>
                  <button
                    className="content"
                    onClick={view}
                    aria-expanded={full}
                  >
                    <span className={full ? "" : "line-clamp-4"}>
                      {long && !full
                        ? m.content.slice(0, 230) + "…"
                        : m.content}
                    </span>
                    <small className="accent">
                      {full
                        ? "Collapse"
                        : long
                          ? "Read Full Message"
                          : "Open message"}
                    </small>
                  </button>
                  <div className="row flex-wrap">
                    <time dateTime={m.created_at}>
                      {dateFormat.format(d)} | {timeFormat.format(d)}
                      <br />
                      {relative(m.created_at, now)}
                      {m.is_archived ? " · Archived" : ""}
                    </time>
                    <div className="flex">
                      <button
                        className="icon"
                        title={
                          m.is_favourite ? "Remove favourite" : "Favourite"
                        }
                        onClick={() => change("is_favourite")}
                      >
                        <Star fill={m.is_favourite ? "currentColor" : "none"} />
                      </button>
                      <button
                        className="icon"
                        title={m.is_archived ? "Restore" : "Archive"}
                        onClick={() => change("is_archived")}
                      >
                        {m.is_archived ? <ArchiveRestore /> : <Archive />}
                      </button>
                      <button
                        className="icon"
                        title="Report abuse"
                        onClick={() => confirm({ id: m.id, report: true })}
                      >
                        <Flag />
                      </button>
                      <button
                        className="icon error"
                        title="Delete"
                        onClick={() => confirm({ id: m.id, report: false })}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
            {matches.length > limit && (
              <button onClick={() => more(limit + 30)}>Show more</button>
            )}
          </section>
        )}
      </main>
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
      {remove && (
        <Modal
          title={remove.report ? "Report and delete?" : "Delete permanently?"}
          close={() => confirm(undefined)}
        >
          <p>
            {remove.report
              ? "This adds one to the private abuse count and deletes the message. "
              : ""}
            This cannot be undone.
          </p>
          <button
            className="primary danger"
            onClick={async () => {
              if (
                await act(
                  "messages/" + remove.id,
                  { report: remove.report },
                  "DELETE",
                )
              )
                confirm(undefined);
            }}
          >
            Delete permanently
          </button>
          <button onClick={() => confirm(undefined)}>Cancel</button>
        </Modal>
      )}
    </div>
  );
}
export default function Admin() {
  return location.pathname === "/admin" ? <Dashboard /> : <Login />;
}
