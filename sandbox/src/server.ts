import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { ExpenseLedger } from "./ledger.ts";
import { JsonStorage } from "./storage.ts";
import type { Category } from "./types.ts";

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf-8").trim();
  return raw ? JSON.parse(raw) : {};
}

export function createLedgerServer(ledger: ExpenseLedger) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const method = req.method ?? "GET";

      if (method === "GET" && url.pathname === "/health") {
        return sendJson(res, 200, { status: "ok" });
      }

      if (method === "GET" && url.pathname === "/expenses") {
        const items = ledger.query({
          from: url.searchParams.get("from") ?? undefined,
          to: url.searchParams.get("to") ?? undefined,
          category: (url.searchParams.get("category") as Category) ?? undefined,
          tag: url.searchParams.get("tag") ?? undefined,
        });
        return sendJson(res, 200, { count: items.length, items });
      }

      if (method === "POST" && url.pathname === "/expenses") {
        const body = (await readBody(req)) as any;
        const created = ledger.add(body);
        return sendJson(res, 201, created);
      }

      const delMatch = url.pathname.match(/^\/expenses\/([^/]+)$/);
      if (method === "DELETE" && delMatch) {
        const ok = ledger.remove(delMatch[1]);
        return sendJson(res, ok ? 200 : 404, { deleted: ok });
      }

      const sumMatch = url.pathname.match(/^\/summary\/(\d{4}-\d{2})$/);
      if (method === "GET" && sumMatch) {
        const summary = ledger.getMonthlySummary(sumMatch[1]);
        return sendJson(res, 200, summary);
      }

      return sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return sendJson(res, 400, { error: message });
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT ?? 3456);
  const ledger = new ExpenseLedger(new JsonStorage("./data/ledger.json"));
  const server = createLedgerServer(ledger);
  server.listen(port, "127.0.0.1", () => {
    console.log(`Expense Ledger listening on http://127.0.0.1:${port}`);
  });
}
