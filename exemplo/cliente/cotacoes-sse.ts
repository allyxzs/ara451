// Cotações via SSE — volta sempre depois de 1 segundo, chova ou faça sol.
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
