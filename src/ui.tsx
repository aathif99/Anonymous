import { Moon, Sun, X } from "lucide-react";
import { useState, useRef, useEffect, type ReactNode } from "react";
export async function api(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
) {
  const res = await fetch("/api/" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: JSON.stringify(body),
  });
  if (res.status === 401 && location.pathname === "/admin")
    location.replace("/admin/login");
  if (res.status === 204) return;
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Please try again.");
  return data;
}
export function Logo() {
  return (
    <div className="logo flex items-center gap-2.5">
      <img width="39" height="39" src="/ghost.svg" alt="" />
      Anonymous
    </div>
  );
}
export function Theme() {
  const [dark, set] = useState(
    document.documentElement.classList.contains("dark"),
  );
  return (
    <button
      type="button"
      className="theme icon glass"
      aria-label={dark ? "Use light mode" : "Use dark mode"}
      onClick={() => {
        document.documentElement.classList.toggle("dark", !dark);
        localStorage.theme = dark ? "light" : "dark";
        set(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="stack">
        <div className="row">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Skeleton() {
  return (
    <div
      className="glass stack animate-pulse p-7"
      role="status"
      aria-label="Loading"
    >
      <div className="shade h-6 w-40" />
      <div className="shade h-36" />
      <div className="shade h-12" />
    </div>
  );
}
