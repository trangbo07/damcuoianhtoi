/* Sổ lời chúc: đọc/ghi một file wishes.json trên Vercel Blob (kho private).
   Mở/sửa/xoá lời chúc: Vercel → Storage → kho Blob → wishes.json */
import { get, put } from "@vercel/blob";

const FILE = "wishes.json";
const MAX = 1000;

async function read() {
  const r = await get(FILE, { access: "private", useCache: false });
  if (!r) return { list: [], etag: null };
  const list = JSON.parse(await new Response(r.stream).text());
  if (!Array.isArray(list)) throw new Error("wishes.json không phải là danh sách");
  return { list, etag: r.blob.etag };
}

const json = (data, status = 200, cache = "no-store") =>
  Response.json(data, { status, headers: { "Cache-Control": cache } });

export async function GET() {
  try {
    return json((await read()).list, 200, "public, max-age=0, s-maxage=5");
  } catch (e) {
    console.error(e);
    return json({ error: "read" }, 500);
  }
}

export async function POST(req) {
  if (!(req.headers.get("content-type") || "").startsWith("application/json")) return json({ error: "type" }, 415);
  const body = await req.json().catch(() => null);
  const clean = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const name = clean(body?.name, 100), msg = clean(body?.msg, 1000);
  if (!name || !msg) return json({ error: "empty" }, 400);

  const wish = { name, msg, at: new Date().toISOString() };
  // Hai người gửi cùng lúc: chỉ ghi nếu file chưa đổi từ lúc đọc, nếu đổi thì đọc lại
  let err;
  for (let i = 0; i < 6; i++) {
    try {
      const { list, etag } = await read();
      if (list.length >= MAX) return json({ error: "full" }, 429);
      list.push(wish);
      await put(FILE, JSON.stringify(list, null, 2), {
        access: "private", contentType: "application/json", addRandomSuffix: false,
        ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }),
      });
      return json(list, 201);
    } catch (e) {
      err = e;
      await new Promise(r => setTimeout(r, 80 + Math.random() * 200 * (i + 1)));
    }
  }
  console.error(err);
  return json({ error: "write" }, 500);
}
