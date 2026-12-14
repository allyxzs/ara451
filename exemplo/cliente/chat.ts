// Cliente de chat (socket.io) — o exemplo bem-comportado da estação.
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
