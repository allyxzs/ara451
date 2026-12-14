// Servidor socket.io do chat e dos preços.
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
