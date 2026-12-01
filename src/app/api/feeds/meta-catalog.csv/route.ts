import { checkFeedToken, streamFeed } from "@/lib/feeds/stream";
import { csvHeader, csvRow } from "@/lib/feeds/format";

export async function GET(req: Request) {
  const denied = checkFeedToken(req);
  if (denied) return denied;
  return streamFeed({
    contentType: "text/csv; charset=utf-8",
    header: csvHeader(),
    footer: "",
    serialize: csvRow,
  });
}
