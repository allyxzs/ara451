// exemplo.ts — estação de exemplo embutida, determinística.
//
// Seis arquivos fictícios (domínios .invalid, token de mentira) que
// misturam o bem-comportado e o chiado: chat socket.io exemplar,
// notificações ws:// com token na URL e sem reconexão, SSE que
// reconecta em intervalo fixo, servidor socket.io com sala sem saída,
// servidor SSE com batida e uma config com tentativas infinitas.
// A pasta exemplo/ no repositório traz os mesmos arquivos para o
// `scan exemplo` reproduzir o demo byte a byte nos totais.

import type { ArquivoBruto } from "./analise.ts";

export function arquivosDoExemplo(): ArquivoBruto[] {
  return [
    {
      caminho: "cliente/chat.ts",
      conteudo: `// Cliente de chat (socket.io) — o exemplo bem-comportado da estação.
import { io } from "socket.io-client";

let ultimaBatida = 0;

export const socket = io("wss://chat.exemplo.invalid", {
  reconnection: true,
  reconnectionAttempts: 8,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 30000,
  randomizationFactor: 0.5,
  timeout: 10000,
});

socket.io.engine.on("ping", () => {
  ultimaBatida = Date.now();
});
socket.on("pong", (latencia: number) => {
  console.log("latência", latencia, "última batida", ultimaBatida);
});
socket.on("chat:mensagens", (msg: { texto: string }) => mostrar(msg.texto));
socket.on("presenca", (quem: string[]) => listarPresentes(quem));

export function enviar(texto: string): void {
  socket.emit("chat:mensagens", { texto });
}

export function sair(): void {
  socket.disconnect();
  socket.close();
}

declare function mostrar(texto: string): void;
declare function listarPresentes(quem: string[]): void;
`,
    },
    {
      caminho: "cliente/notificacoes.ts",
      conteudo: `// Cliente de notificações — pressa que virou chiado.
const ws = new WebSocket("ws://api.exemplo.invalid/notificacoes?token=segredo123");

ws.onmessage = (evento) => {
  mostrar(JSON.parse(evento.data));
};

export function assinarAlertas(bus: { subscribe: (canal: string, fn: unknown) => void }): void {
  bus.subscribe("alertas", mostrar);
}

declare function mostrar(dado: unknown): void;
`,
    },
    {
      caminho: "cliente/cotacoes-sse.ts",
      conteudo: `// Cotações via SSE — volta sempre depois de 1 segundo, chova ou faça sol.
let fonte: EventSource | null = null;

export function conectarCotacoes(): void {
  fonte = new EventSource("https://api.exemplo.invalid/cotacoes");
  fonte.addEventListener("cotacao", (evento) => {
    atualizarPainel(JSON.parse((evento as MessageEvent).data));
  });
  fonte.onerror = () => {
    setTimeout(conectarCotacoes, 1000);
  };
}

declare function atualizarPainel(dado: unknown): void;
`,
    },
    {
      caminho: "servidor/tempo-real.ts",
      conteudo: `// Servidor socket.io do chat e dos preços.
import { Server } from "socket.io";
import type { Server as HttpServer } from "node:http";

export function ligarTempoReal(httpServer: HttpServer): Server {
  const io = new Server(httpServer, { pingInterval: 25000, pingTimeout: 20000 });

  io.on("connection", (socket) => {
    socket.join("sala:geral");
    socket.on("chat:mensagens", (msg: { texto: string }) => {
      socket.broadcast.emit("presenca", ["ana", "bia"]);
      console.log("mensagem", msg.texto);
    });
    io.emit("precos", { ativo: "PETR4", valor: 38.42 });
  });

  return io;
}
`,
    },
    {
      caminho: "servidor/eventos-sse.ts",
      conteudo: `// Servidor SSE das cotações, com batida para o proxy não derrubar.
import type { IncomingMessage, ServerResponse } from "node:http";

export function eventosSse(req: IncomingMessage, res: ServerResponse): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  const heartbeat = setInterval(() => {
    res.write(": ping\\n\\n");
  }, 15000);
  res.write("event: cotacao\\ndata: {\\"ativo\\":\\"PETR4\\",\\"valor\\":38.42}\\n\\n");
  req.on("close", () => {
    clearInterval(heartbeat);
    res.end();
  });
}
`,
    },
    {
      caminho: "config/realtime.json",
      conteudo: `{
  "reconnectionAttempts": -1,
  "heartbeatMs": 0,
  "pingIntervalMs": 90000,
  "canalPadrao": "chat:mensagens"
}
`,
    },
  ];
}
