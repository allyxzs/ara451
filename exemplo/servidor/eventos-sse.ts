// Servidor SSE das cotações, com batida para o proxy não derrubar.
import type { IncomingMessage, ServerResponse } from "node:http";

export function eventosSse(req: IncomingMessage, res: ServerResponse): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  const heartbeat = setInterval(() => {
    res.write(": ping\n\n");
  }, 15000);
  res.write("event: cotacao\ndata: {\"ativo\":\"PETR4\",\"valor\":38.42}\n\n");
  req.on("close", () => {
    clearInterval(heartbeat);
    res.end();
  });
}
