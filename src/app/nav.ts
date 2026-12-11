export function activeNavId(pathname: string): string {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (normalized === "/app" || normalized.startsWith("/app/") || normalized === "/") return "register";
  if (normalized === "/settings" || normalized.startsWith("/settings/")) return "settings";
  if (normalized === "/admin" || normalized.startsWith("/admin/")) return "admin";
  const folder = /^\/library\/([^/]+)/.exec(normalized);
  if (folder) return `folder:${folder[1]}`;
  if (normalized === "/library" || normalized.startsWith("/archives/")) return "library";
  return "";
}
