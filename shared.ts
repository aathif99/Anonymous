export type Message = {
  id: string;
  content: string;
  created_at: string;
  updated_at: string;
  read_at: string | null;
  is_read: boolean;
  is_favourite: boolean;
  is_archived: boolean;
};
export type Settings = { enabled: boolean; blocked: string; reports: number };
export const unavailable = "Anonymous messages are temporarily unavailable.";
export const count = (s: string) => s.match(/\S+/gu)?.length ?? 0;
export function validate(s: string) {
  if (!s.replace(/[\s\p{C}]/gu, "")) return "Please write a message first.";
  if (count(s) > 1000) return "Please keep your message within 1,000 words.";
  if (s.includes("\0") || s.length > 32000 || !s.isWellFormed())
    return "Use valid text up to 32,000 characters.";
}
export const localDay = (d: string | number) =>
  new Date(+new Date(d) + 19800000).toISOString().slice(0, 10);
