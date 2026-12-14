// Cliente de notificações — pressa que virou chiado.
const ws = new WebSocket("ws://api.exemplo.invalid/notificacoes?token=segredo123");

ws.onmessage = (evento) => {
  mostrar(JSON.parse(evento.data));
};

export function assinarAlertas(bus: { subscribe: (canal: string, fn: unknown) => void }): void {
  bus.subscribe("alertas", mostrar);
}

declare function mostrar(dado: unknown): void;
