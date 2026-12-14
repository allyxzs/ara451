// grafico.ts — SVG determinístico do ARA 451 Antena (820×460).
//
// Mostrador de rádio antigo: nota no dial, barras de achados por
// severidade, canais pareados × órfãos e a curva do backoff de
// referência. Gerado só dos números do relatório — sem data, sem
// aleatoriedade: mesmo relatório, mesmo byte.

import type { Relatorio } from "./analise.ts";

function esc(texto: string): string {
  return texto
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function gerarGrafico(relatorio: Relatorio): string {
  const r = relatorio.resumo;
  const barras: Array<[string, number, string]> = [
    ["alta", r.alta, "#b3261e"],
    ["média", r.media, "#c96a12"],
    ["baixa", r.baixa, "#8a6d1f"],
    ["canais pareados", r.canaisPareados, "#2e6b34"],
    ["canais órfãos", r.canaisOrfaos, "#6d4c2f"],
  ];
  const maximo = Math.max(1, ...barras.map((b) => b[1]));
  const linhasBarras = barras.map(([rotulo, valor, cor], i) => {
    const y = 168 + i * 34;
    const largura = Math.round((valor / maximo) * 300);
    return [
      `<text x="56" y="${y + 15}" font-size="15" fill="#3b2a18">${esc(rotulo)}</text>`,
      `<rect x="210" y="${y}" width="${largura}" height="20" rx="3" fill="${cor}"/>`,
      `<text x="${222 + largura}" y="${y + 15}" font-size="15" font-weight="bold" fill="#3b2a18">${valor}</text>`,
    ].join("\n  ");
  }).join("\n  ");

  // Curva do backoff: x = tentativa, y = espera (escala linear no teto).
  const passos = relatorio.backoff.passos;
  const pontos = passos.map((p, i) => {
    const x = 580 + i * 28;
    const y = 330 - Math.round((p.esperaMs / relatorio.backoff.tetoMs) * 130);
    return `${x},${y}`;
  }).join(" ");
  const rotulosBackoff = passos.map((p, i) => {
    const x = 580 + i * 28;
    return `<text x="${x}" y="352" font-size="11" text-anchor="middle" fill="#5a4630">${p.tentativa}</text>`;
  }).join("\n  ");

  const ponteiroX = 56 + Math.round((r.nota / 100) * 708);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="820" height="460" viewBox="0 0 820 460" role="img" aria-label="ARA 451 Antena: nota ${r.nota} de 100, faixa ${esc(r.faixa)}, ${r.achados} achados, ${r.canaisOrfaos} canais órfãos">
  <rect width="820" height="460" fill="#f3e5c3"/>
  <rect x="14" y="14" width="792" height="432" rx="26" fill="#efe0ba" stroke="#6d4c2f" stroke-width="5"/>
  <text x="56" y="62" font-family="Georgia, 'Times New Roman', serif" font-size="34" font-weight="bold" fill="#3b2a18">ARA 451 · Antena</text>
  <text x="56" y="90" font-family="Georgia, 'Times New Roman', serif" font-size="17" font-style="italic" fill="#6d4c2f">No ar, sem cair. — ${r.arquivos} arquivos · ${r.conexoes} conexões · ${r.canais} canais</text>
  <rect x="620" y="34" width="144" height="42" rx="6" fill="#7a1710"/>
  <text x="692" y="63" font-family="'Courier New', monospace" font-size="22" font-weight="bold" text-anchor="middle" fill="#ffd9d2">ON AIR</text>
  <rect x="56" y="108" width="708" height="26" rx="13" fill="#fff8e1" stroke="#6d4c2f" stroke-width="2"/>
  <rect x="56" y="108" width="${ponteiroX - 56}" height="26" rx="13" fill="#c96a12" opacity="0.55"/>
  <line x1="${ponteiroX}" y1="100" x2="${ponteiroX}" y2="142" stroke="#b3261e" stroke-width="4"/>
  <text x="56" y="158" font-size="13" fill="#5a4630">0 · fora do ar</text>
  <text x="764" y="158" font-size="13" text-anchor="end" fill="#5a4630">100 · sinal limpo</text>
  <text x="410" y="158" font-size="15" font-weight="bold" text-anchor="middle" fill="#3b2a18">nota ${r.nota}/100 · faixa ${esc(r.faixa)} (${esc(r.rotuloSinal)})</text>
  ${linhasBarras}
  <text x="580" y="188" font-size="15" font-weight="bold" fill="#3b2a18">backoff de referência</text>
  <text x="580" y="208" font-size="12" fill="#5a4630">base ${relatorio.backoff.baseMs} ms · teto ${relatorio.backoff.tetoMs} ms</text>
  <line x1="572" y1="330" x2="790" y2="330" stroke="#6d4c2f" stroke-width="2"/>
  <polyline points="${pontos}" fill="none" stroke="#b3261e" stroke-width="3"/>
  ${rotulosBackoff}
  <text x="580" y="376" font-size="12" fill="#5a4630">tentativa → espera dobra até o teto</text>
  <text x="56" y="424" font-family="'Courier New', monospace" font-size="13" fill="#5a4630">achados ${r.achados} (${r.alta} alta · ${r.media} média · ${r.baixa} baixa) · reconexão ${r.comReconexao}/${r.comReconexao + r.semReconexao} clientes · heartbeat ${r.comHeartbeat}/${r.comHeartbeat + r.semHeartbeat} pontas</text>
</svg>
`;
}
