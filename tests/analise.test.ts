import { test } from "node:test";
import assert from "node:assert/strict";
import { analisar, simularBackoff } from "../src/analise.ts";
import { arquivosDoExemplo } from "../src/exemplo.ts";

test("exemplo embutido: valores-âncora", () => {
  const r = analisar(arquivosDoExemplo());
  assert.deepEqual(r.resumo, {
    arquivos: 6,
    linhas: 102,
    conexoes: 5,
    clientes: 3,
    servidores: 2,
    comReconexao: 2,
    semReconexao: 1,
    comHeartbeat: 3,
    semHeartbeat: 1,
    canais: 5,
    canaisPareados: 3,
    canaisOrfaos: 2,
    ambosLados: true,
    achados: 13,
    alta: 3,
    media: 8,
    baixa: 2,
    nota: 36,
    faixa: "E",
    rotuloSinal: "chiado forte",
  });
});

test("exemplo: canais órfãos são alertas (só escuta) e precos (só emite)", () => {
  const r = analisar(arquivosDoExemplo());
  const orfaos = r.canais.filter((c) => c.orfao);
  assert.deepEqual(
    orfaos.map((c) => [c.nome, c.tipoOrfao]),
    [["alertas", "sem-emissor"], ["precos", "sem-escuta"]],
  );
  const pareados = r.canais.filter((c) => !c.orfao).map((c) => c.nome);
  assert.deepEqual(pareados, ["chat:mensagens", "cotacao", "presenca"]);
});

test("exemplo: códigos dos achados, na ordem de severidade", () => {
  const r = analisar(arquivosDoExemplo());
  assert.deepEqual(
    r.achados.map((a) => a.codigo),
    ["ANT001", "ANT002", "ANT011",
     "ANT009", "ANT009", "ANT004", "ANT010", "ANT003", "ANT007", "ANT010", "ANT017",
     "ANT012", "ANT014"],
  );
});

test("arquivo exemplar (chat.ts) só acusa o canal cujo emissor é o servidor", () => {
  const chat = arquivosDoExemplo().filter((a) => a.caminho === "cliente/chat.ts");
  const r = analisar(chat);
  assert.deepEqual(r.achados.map((a) => a.codigo), ["ANT009"]);
  assert.match(r.achados[0].titulo, /presenca/);
  assert.equal(r.resumo.nota, 96);
  assert.equal(r.resumo.faixa, "A");
});

test("ws:// em localhost não é acusado; fora, é alta", () => {
  const local = analisar([{ caminho: "a.ts", conteudo:
    'const ws = new WebSocket("ws://localhost:8080"); ws.close();' }]);
  assert.ok(!local.achados.some((a) => a.codigo === "ANT001"));
  const remoto = analisar([{ caminho: "a.ts", conteudo:
    'const ws = new WebSocket("ws://api.exemplo.invalid"); ws.close();' }]);
  assert.ok(remoto.achados.some((a) => a.codigo === "ANT001" && a.severidade === "alta"));
});

test("backoff sem jitter e sem teto gera ANT005 e ANT006", () => {
  const r = analisar([{ caminho: "c.ts", conteudo: `
    function conectar() {
      const ws = new WebSocket("wss://x.invalid");
      ws.onclose = () => setTimeout(conectar, 1000 * 2 ** tentativa);
      ws.send("ping");
    }` }]);
  const codigos = r.achados.map((a) => a.codigo);
  assert.ok(codigos.includes("ANT005"));
  assert.ok(codigos.includes("ANT006"));
  assert.ok(!codigos.includes("ANT004"));
});

test("EventSource sem onerror gera ANT013; http gera ANT019", () => {
  const r = analisar([{ caminho: "s.ts", conteudo:
    'const f = new EventSource("http://api.exemplo.invalid/ev"); f.close();' }]);
  const codigos = r.achados.map((a) => a.codigo);
  assert.ok(codigos.includes("ANT013"));
  assert.ok(codigos.includes("ANT019"));
});

test("só um lado na varredura: órfão contado, mas não acusado", () => {
  const r = analisar([{ caminho: "c.ts", conteudo: `
    const ws = new WebSocket("wss://x.invalid");
    bus.subscribe("alertas", mostrar);
    ws.close();` }]);
  assert.equal(r.resumo.canaisOrfaos, 1);
  assert.equal(r.resumo.ambosLados, false);
  assert.ok(!r.achados.some((a) => a.codigo === "ANT009"));
});

test("eventos reservados não viram canal", () => {
  const r = analisar([{ caminho: "c.ts", conteudo: `
    socket.on("connect", () => {});
    socket.on("disconnect", () => {});
    socket.emit("ping");` }]);
  assert.equal(r.resumo.canais, 0);
});

test("config: tentativas infinitas, heartbeat 0 e intervalo longo", () => {
  const r = analisar([{ caminho: "config.json", conteudo:
    '{"reconnectionAttempts": -1, "heartbeatMs": 0, "pingIntervalMs": 90000}' }]);
  assert.deepEqual(r.achados.map((a) => a.codigo).sort(), ["ANT011", "ANT012", "ANT017"]);
});

test("simularBackoff: dobra até o teto, total âncora 121000", () => {
  const b = simularBackoff();
  assert.deepEqual(b.passos.map((p) => p.esperaMs),
    [1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
  assert.equal(b.totalMs, 121000);
  assert.deepEqual(simularBackoff(500, 2000, 4).passos.map((p) => p.esperaMs),
    [500, 1000, 2000, 2000]);
});

test("simularBackoff rejeita parâmetros fora da faixa", () => {
  assert.throws(() => simularBackoff(0), RangeError);
  assert.throws(() => simularBackoff(1000, 500), RangeError);
  assert.throws(() => simularBackoff(1000, 30000, 0), RangeError);
  assert.throws(() => simularBackoff(1000.5), RangeError);
});

test("nota tem piso zero e relatório vazio é limpo", () => {
  const vazio = analisar([]);
  assert.equal(vazio.resumo.nota, 100);
  assert.equal(vazio.resumo.achados, 0);
  const ruim = analisar(arquivosDoExemplo().concat(arquivosDoExemplo()
    .map((a) => ({ caminho: "copia/" + a.caminho, conteudo: a.conteudo }))));
  assert.equal(ruim.resumo.nota, 0);
  assert.equal(ruim.resumo.faixa, "F");
});
