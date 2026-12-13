import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef, lazy, Suspense } from "react";
import {
  Send,
  MessageSquareText,
  LoaderCircle,
  Check,
  ArrowRight,
} from "lucide-react";
import { api, Logo, Theme, Skeleton } from "./ui";
import { count, validate, unavailable } from "../shared";
import "@fontsource-variable/manrope";
import "./style.css";
const Admin = lazy(() => import("./admin"));
document.documentElement.classList.toggle(
  "dark",
  localStorage.theme === "dark",
);
function Home() {
  const [text, set] = useState(""),
    [busy, wait] = useState(false),
    [sent, done] = useState(false),
    [error, fail] = useState(""),
    [enabled, enable] = useState<boolean>();
  const id = useRef(""),
    lock = useRef(false);
  const words = count(text);
  useEffect(() => {
    const load = () =>
      api("status")
        .then((d) => enable(d.enabled))
        .catch(() => enable(true));
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    const problem = validate(text);
    if (problem) return fail(problem);
    lock.current = true;
    wait(true);
    fail("");
    try {
      id.current ||= crypto.randomUUID();
      await api("messages", {
        content: text,
        id: id.current,
        website: new FormData(e.currentTarget).get("website"),
      });
      done(true);
      set("");
      id.current = "";
    } catch (err) {
      fail((err as Error).message);
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  return (
    <>
      <header className="row">
        <Logo />
        <Theme />
      </header>
      <main className="home enter">
        {sent ? (
          <section className="glass success stack enter" role="status">
            <div className="check">
              <Check size={42} />
            </div>
            <h1>Message Sent Successfully!</h1>
            <p>Your anonymous message has been delivered to Aathif.</p>
            <button className="primary" onClick={() => done(false)}>
              Send Another Message <ArrowRight />
            </button>
          </section>
        ) : (
          <>
            <img className="plane" src="/plane.svg" alt="" />
            <h1>
              Send an anonymous
              <br />
              message to <span>Aathif.</span>
            </h1>
            <p className="intro">No name. No account. Just your message.</p>
            {enabled === undefined ? (
              <Skeleton />
            ) : !enabled ? (
              <div className="glass p-8">{unavailable}</div>
            ) : (
              <form className="glass composer" onSubmit={send}>
                <div className="row">
                  <label htmlFor="message" className="flex items-center gap-2">
                    <MessageSquareText className="accent" />
                    Your message
                  </label>
                </div>
                <div className="writing">
                  <textarea
                    id="message"
                    value={text}
                    disabled={busy}
                    onChange={(e) => {
                      set(e.target.value);
                      id.current = "";
                      fail("");
                    }}
                    placeholder="Write something you would like to tell Aathif..."
                    aria-describedby="counter"
                  />
                  <div id="counter" className={words > 1000 ? "error" : ""}>
                    {words} / 1000 words
                  </div>
                </div>
                <input hidden name="website" autoComplete="off" tabIndex={-1} />
                {error && (
                  <p role="alert" className="error mb-3">
                    {error}
                  </p>
                )}
                <button className="primary" disabled={busy || words > 1000}>
                  {busy ? (
                    <>
                      <LoaderCircle className="animate-spin" />
                      Sending…
                    </>
                  ) : (
                    <>
                      <Send size={20} />
                      Send Anonymously
                    </>
                  )}
                </button>
              </form>
            )}
          </>
        )}
      </main>
    </>
  );
}
const path = location.pathname;
createRoot(document.getElementById("root")!).render(
  path === "/" ? (
    <Home />
  ) : ["/admin", "/admin/login", "/admin/reset"].includes(path) ? (
    <Suspense fallback={<Skeleton />}>
      <Admin />
    </Suspense>
  ) : (
    <main className="home stack">
      <h1>404</h1>
      <p>Page not found</p>
      <a className="primary" href="/">
        Return home
      </a>
    </main>
  ),
);
