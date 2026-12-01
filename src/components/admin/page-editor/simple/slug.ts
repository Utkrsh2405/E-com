/** Turns a page title into a URL slug: lowercase letters, numbers and single hyphens (max 100). Pure. */
export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100)
    .replace(/-+$/g, "");
}

/** Plain-English message for a slug problem, or null when it looks fine. */
export function slugProblem(slug: string): string | null {
  if (!slug) return "Type a name for your page.";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return "The web address can only use letters, numbers and hyphens.";
  return null;
}

/** Friendly version of the server's create-page errors. */
export function plainCreateError(error: string): string {
  if (/already in use/i.test(error)) return "A page with this address already exists. Try a slightly different name.";
  if (/reserved/i.test(error)) return "That address is used by the shop itself. Please choose a different name.";
  if (/lowercase|hyphen/i.test(error)) return "The web address can only use letters, numbers and hyphens.";
  return error;
}
