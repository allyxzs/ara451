// main.ts — CLI do ARA 451 Antena.
//
//   bin/ara451 demo            audita a estação de exemplo embutida
//   bin/ara451 scan <pasta>    audita código/configs locais
//   bin/ara451 serve [porta]   interface web em 127.0.0.1:4510
//   bin/ara451 grafico         imprime o SVG determinístico
//   bin/ara451 help            esta ajuda
//
// Tudo local: nada é executado, nada sai da máquina.

import { analisar } from "./analise.ts";
import type { Relatorio } from "./analise.ts";
import { arquivosDoExemplo } from "./exemplo.ts";
import { coletarArquivos } from "./varredura.ts";
import { gerarGrafico } from "./grafico.ts";
import { servir, PORTA_PADRAO } from "./servidor.ts";

const VERSAO = "1.0.0";

const AJUDA = `ARA 451 · Antena ${VERSAO}
No ar, sem cair.

Auditor local de WebSockets, SSE e eventos em TypeScript
(Node 22+, zero dependências): lê código e configurações da sua
máquina e aponta reconexão ausente ou sem backoff/jitter/teto,
heartbeat que falta ou não tem timeout, canais órfãos (escuta sem
emissor, emite sem escuta), token na URL, ws:// sem TLS, join sem
leave e conexão que nunca fecha. Nada é enviado a serviço nenhum
e o código auditado nunca é executado.

Uso:
  bin/ara451 demo              audita a estação de exemplo embutida
  bin/ara451 demo --json       o mesmo, em JSON
  bin/ara451 scan <pasta>      audita uma pasta (recursivo) ou arquivo
  bin/ara451 scan <pasta> --json
                               o mesmo, em JSON
  bin/ara451 serve [porta]     interface web em http://127.0.0.1:${PORTA_PADRAO}
  bin/ara451 grafico           imprime assets/grafico.svg (determinístico)
  bin/ara451 help              esta ajuda
  bin/ara451 --version         versão

Códigos de saída do scan: 0 sem achados de severidade alta,
1 com achados de severidade alta, 2 uso incorreto ou pasta ilegível.
`;

export function formatarRelatorio(relatorio: Relatorio, titulo: string): string {
  const r = relatorio.resumo;
  const linhas: string[] = [];
  linhas.push(titulo);
  linhas.push("=".repeat(titulo.length));
  linhas.push(
    `Sinal: nota ${r.nota}/100 · faixa ${r.faixa} (${r.rotuloSinal})`,
  );
  linhas.push(
    `Arquivos: ${r.arquivos} (${r.linhas} linhas) · conexões: ${r.conexoes} ` +
      `(${r.clientes} arquivo(s) cliente, ${r.servidores} servidor)`,
  );
  linhas.push(
    `Reconexão: ${r.comReconexao} de ${r.comReconexao + r.semReconexao} cliente(s) · ` +
      `heartbeat: ${r.comHeartbeat} de ${r.comHeartbeat + r.semHeartbeat} ponta(s)`,
  );
  linhas.push(
    `Canais: ${r.canais} (${r.canaisPareados} pareados, ${r.canaisOrfaos} órfãos)` +
      (r.ambosLados ? "" : " — só um lado na varredura, órfãos não acusados"),
  );
  const orfaos = relatorio.canais.filter((c) => c.orfao);
  if (orfaos.length > 0) {
    linhas.push(
      "Canais órfãos: " +
        orfaos
          .map((c) => `${c.nome} (${c.tipoOrfao === "sem-emissor" ? "só escuta" : "só emite"})`)
          .join(", "),
    );
  }
  const b = relatorio.backoff;
  linhas.push(
    `Backoff de referência (base ${b.baseMs} ms, teto ${b.tetoMs} ms): ` +
      b.passos.map((p) => p.esperaMs).join(" → ") +
      ` ms (total ${b.totalMs} ms em ${b.passos.length} tentativas)`,
  );
  linhas.push("");
  linhas.push(
    `Achados: ${r.achados} (${r.alta} alta, ${r.media} média, ${r.baixa} baixa)`,
  );
  if (relatorio.achados.length === 0) {
    linhas.push("  Nenhum achado — sinal limpo nesta frequência.");
  }
  for (const achado of relatorio.achados) {
    const onde = achado.linha ? `${achado.caminho}:${achado.linha}` : achado.caminho;
    linhas.push(
      `  [${achado.severidade.toUpperCase()}] ${achado.codigo} ${onde} — ${achado.titulo}`,
    );
    linhas.push(`         ${achado.detalhe}`);
    linhas.push(`         Correção: ${achado.correcao}`);
  }
  return linhas.join("\n") + "\n";
}

function main(argv: string[]): number {
  const [comando, ...resto] = argv;
  const json = resto.includes("--json");
  const posicional = resto.filter((a) => a !== "--json");

  switch (comando) {
    case undefined:
    case "help":
    case "--help":
    case "-h":
      process.stdout.write(AJUDA);
      return 0;
    case "--version":
    case "-v":
    case "version":
      console.log(`ara451-antena ${VERSAO}`);
      return 0;
    case "demo": {
      if (posicional.length > 0) {
        console.error("uso: bin/ara451 demo [--json]");
        return 2;
      }
      const relatorio = analisar(arquivosDoExemplo());
      if (json) console.log(JSON.stringify(relatorio, null, 2));
      else {
        process.stdout.write(
          formatarRelatorio(relatorio, "ARA 451 · Antena — estação de exemplo"),
        );
      }
      return 0;
    }
    case "scan": {
      if (posicional.length !== 1) {
        console.error("uso: bin/ara451 scan <pasta|arquivo> [--json]");
        return 2;
      }
      let coleta;
      try {
        coleta = coletarArquivos(posicional[0]);
      } catch (e) {
        console.error(`não deu para ler ${posicional[0]}: ${e instanceof Error ? e.message : e}`);
        return 2;
      }
      if (coleta.arquivos.length === 0) {
        console.error(`nenhum arquivo auditável em ${posicional[0]}`);
        return 2;
      }
      const relatorio = analisar(coleta.arquivos);
      if (json) {
        console.log(JSON.stringify(
          { ...relatorio, coleta: { ignorados: coleta.ignorados, truncado: coleta.truncado } },
          null, 2,
        ));
      } else {
        process.stdout.write(
          formatarRelatorio(relatorio, `ARA 451 · Antena — scan de ${posicional[0]}`),
        );
        if (coleta.ignorados > 0 || coleta.truncado) {
          console.log(
            `Coleta: ${coleta.ignorados} arquivo(s) ignorado(s) (grande ou link)` +
              (coleta.truncado ? " · teto de 2000 arquivos atingido" : ""),
          );
        }
      }
      return relatorio.resumo.alta > 0 ? 1 : 0;
    }
    case "grafico": {
      if (posicional.length > 0) {
        console.error("uso: bin/ara451 grafico");
        return 2;
      }
      process.stdout.write(gerarGrafico(analisar(arquivosDoExemplo())));
      return 0;
    }
    case "serve": {
      if (posicional.length > 1) {
        console.error("uso: bin/ara451 serve [porta]");
        return 2;
      }
      const porta = posicional.length === 1 ? Number(posicional[0]) : PORTA_PADRAO;
      if (!Number.isInteger(porta) || porta < 1 || porta > 65535) {
        console.error(`porta inválida: ${posicional[0]}`);
        return 2;
      }
      servir(porta);
      return 0;
    }
    default:
      console.error(`comando desconhecido: ${comando}\n`);
      process.stderr.write(AJUDA);
      return 2;
  }
}

process.exitCode = main(process.argv.slice(2));
