import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { criarServidor } from "../src/servidor.ts";

let servidor: Server;
let base: string;

before(async () => {
  servidor = criarServidor();
  await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  const porta = (servidor.address() as AddressInfo).port;
  base = `http://127.0.0.1:${porta}`;
});

after(() => servidor.close());

test("GET / entrega o rádio com ON AIR e a nota do exemplo", async () => {
  const resp = await fetch(base + "/");
  assert.equal(resp.status, 200);
  const html = await resp.text();
  assert.match(html, /ARA 451 · ANTENA/);
  assert.match(html, /ON AIR/);
  assert.match(html, /No ar, sem cair/);
  assert.doesNotMatch(html, /https?:\/\/cdn|unpkg|jsdelivr/);
});

test("GET /api/saude e /api/demo", async () => {
  const saude = await (await fetch(base + "/api/saude")).json() as { ok: boolean };
  assert.equal(saude.ok, true);
  const demo = await (await fetch(base + "/api/demo")).json() as {
    resumo: { nota: number; achados: number };
  };
  assert.equal(demo.resumo.nota, 36);
  assert.equal(demo.resumo.achados, 13);
});

test("GET /api/backoff simula e valida", async () => {
  const ok = await fetch(base + "/api/backoff?base=500&teto=2000&tentativas=4");
  assert.equal(ok.status, 200);
  const corpo = await ok.json() as { totalMs: number };
  assert.equal(corpo.totalMs, 5500);
  const ruim = await fetch(base + "/api/backoff?base=0");
  assert.equal(ruim.status, 400);
});

test("POST /api/analisar audita código colado", async () => {
  const resp = await fetch(base + "/api/analisar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ codigo: 'const ws = new WebSocket("ws://x.invalid/?token=abc");' }),
  });
  assert.equal(resp.status, 200);
  const corpo = await resp.json() as { achados: Array<{ codigo: string }> };
  const codigos = corpo.achados.map((a) => a.codigo);
  assert.ok(codigos.includes("ANT001"));
  assert.ok(codigos.includes("ANT002"));
});

test("POST /api/analisar com corpo inválido é 400", async () => {
  for (const corpo of ["não é json", "{}", '{"arquivos": []}', '{"arquivos": [{"caminho": "a.ts"}]}']) {
    const resp = await fetch(base + "/api/analisar", { method: "POST", body: corpo });
    assert.equal(resp.status, 400, corpo);
  }
});

test("rota desconhecida é 404 e método errado é 405", async () => {
  assert.equal((await fetch(base + "/api/nada")).status, 404);
  assert.equal((await fetch(base + "/api/demo", { method: "POST" })).status, 405);
  assert.equal((await fetch(base + "/api/analisar")).status, 405);
  assert.equal((await fetch(base + "/", { method: "DELETE" })).status, 405);
});
