/**
 * Custom Node server: Next.js + a WebSocket endpoint (/ws) for group-session coordination.
 * Next route handlers can't hold WebSockets, so the HTTP server is created here.
 */
import { createServer } from "node:http";
import next from "next";
import { WebSocketServer } from "ws";
import { attachSocket } from "./src/lib/server/realtime";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT ?? 3000);
const app = next({ dev, hostname: "0.0.0.0", port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer((req, res) => void handle(req, res));
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  const upgradeNext = app.getUpgradeHandler();
  server.on("upgrade", (req, socket, head) => {
    const { pathname } = new URL(req.url ?? "/", "http://x");
    if (pathname === "/ws") wss.handleUpgrade(req, socket, head, (ws) => attachSocket(ws, req));
    else void upgradeNext(req, socket, head); // Next dev HMR
  });
  server.listen(port, () => console.log(`> Flushii ready on http://localhost:${port} (${dev ? "dev" : "production"})`));
});
