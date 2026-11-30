import { NextResponse } from "next/server";
import { audit } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { detectMapping } from "@/lib/import/columns";
import { MAX_ROWS, parseCsv } from "@/lib/import/csv";
import { createJob, pruneOldJobs } from "@/lib/import/job";
import { guard } from "../_guard";

const MAX_BYTES = 10 * 1024 * 1024;

export async function POST(req: Request) {
  const g = await guard("import:run");
  if ("res" in g) return g.res;
  const user = g.user;

  if (!(await limitBy("import-upload", user.id, 30, 3600))) return NextResponse.json({ error: "Too many uploads; try again later" }, { status: 429 });
  const cl = req.headers.get("content-length");
  const declared = cl === null ? NaN : Number(cl);
  if (!Number.isFinite(declared)) return NextResponse.json({ error: "Content-Length required" }, { status: 411 });
  if (declared > MAX_BYTES + 64 * 1024) return NextResponse.json({ error: "File exceeds 10MB" }, { status: 413 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a CSV file" }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ error: "The file is empty" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "File exceeds 10MB" }, { status: 413 });
  if (!/\.(csv|tsv|txt)$/i.test(file.name)) {
    return NextResponse.json({ error: "Only .csv files are supported. For Excel (.xlsx), use File > Save As > CSV UTF-8 first." }, { status: 400 });
  }
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.subarray(0, 2).toString("latin1") === "PK" || buf.subarray(0, 4).toString("latin1") === "%PDF" || buf.includes(0)) {
    return NextResponse.json({ error: "This looks like a binary file (e.g. .xlsx). Save it as CSV UTF-8 and upload again." }, { status: 400 });
  }
  const text = buf.toString("utf8");
  const parsed = parseCsv(text);
  if (parsed.unterminatedQuote) return NextResponse.json({ error: 'The file has an unterminated quote ("). Check for a stray quote character.' }, { status: 400 });
  if (parsed.rows.length < 2) return NextResponse.json({ error: "The file needs a header row and at least one data row" }, { status: 400 });
  if (parsed.truncated || parsed.rows.length - 1 > MAX_ROWS) {
    return NextResponse.json({ error: `Too many rows (limit ${MAX_ROWS.toLocaleString("en-US")}). Split the file and import in parts.` }, { status: 400 });
  }
  const headers = parsed.rows[0].map((h) => h.trim().slice(0, 100));
  if (headers.length > 80) return NextResponse.json({ error: "Too many columns (limit 80)" }, { status: 400 });

  await pruneOldJobs().catch(() => {});
  const mapping = detectMapping(headers);
  const job = await createJob({
    userId: user.id,
    fileName: file.name.replace(/[^\w.\- ]+/g, "_"),
    csv: text,
    headers,
    sample: parsed.rows.slice(1, 4).map((r) => r.map((c) => c.slice(0, 60))),
    rowCount: parsed.rows.length - 1,
    truncated: false,
    delimiter: parsed.delimiter,
    mapping,
  });
  await audit(user.id, "import.upload", { type: "ImportJob", id: job.id }, { rows: job.rowCount, bytes: file.size });
  return NextResponse.json({ jobId: job.id });
}
