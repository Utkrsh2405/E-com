/** Maps technical validation messages ("heading: Too big: expected string to have <=200 characters") to plain English. */

const FIELD_WORDS: Record<string, string> = {
  heading: "heading",
  subheading: "text under the heading",
  text: "text",
  label: "button text",
  href: "link",
  url: "link",
  link: "link",
  image: "picture",
  alt: "picture description",
  body: "text",
  content: "text",
  collectionSlug: "collection",
  items: "list",
  question: "question",
  answer: "answer",
  quote: "quote",
};

function wordFor(path: string): string {
  const parts = path.split(".").filter((p) => !/^\d+$/.test(p));
  const last = parts[parts.length - 1] ?? "";
  return FIELD_WORDS[last] ?? (last ? last.replace(/([A-Z])/g, " $1").toLowerCase() : "section");
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function plainIssue(raw: string): string {
  const m = /^([\w.[\]-]+):\s*(.*)$/.exec(raw.trim());
  const path = m ? m[1] : "";
  const msg = (m ? m[2] : raw).trim();
  const w = wordFor(path);
  const max = /(?:<=|at most|no more than)\D*(\d+)/i.exec(msg);
  if (max) return `The ${w} is too long. Please keep it under ${Number(max[1]) + 1} characters.`;
  if (/https:\/\/ URL or a \/path|invalid url|valid url/i.test(msg)) return `The ${w} does not look right. Start it with https:// (or / for a page on your own shop).`;
  if (/hex|colou?r/i.test(msg)) return `Please pick a colour from the colour chooser (the ${w} is not a valid colour).`;
  if (/unknown block type/i.test(raw)) return "This section type is no longer available and will be removed when you save.";
  if (/too small|at least|>=|required|cannot be empty|nonempty/i.test(msg)) return `Please fill in the ${w}.`;
  if (/invalid input|invalid option|invalid enum|expected one of/i.test(msg)) return `Please choose one of the available options for the ${w}.`;
  if (/expected (string|number|object|array|boolean)/i.test(msg)) return `The ${w} needs a value.`;
  return cap(msg.replace(/\.$/, "")) + ".";
}

export const plainIssues = (raws: readonly string[]): string[] => [...new Set(raws.map(plainIssue))];
