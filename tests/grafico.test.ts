import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analisar } from "../src/analise.ts";
import { arquivosDoExemplo } from "../src/exemplo.ts";
import { gerarGrafico } from "../src/grafico.ts";

test("gráfico é determinístico e traz as âncoras do exemplo", () => {
  const relatorio = analisar(arquivosDoExemplo());
  const a = gerarGrafico(relatorio);
  const b = gerarGrafico(analisar(arquivosDoExemplo()));
  assert.equal(a, b);
  assert.match(a, /nota 36\/100 · faixa E \(chiado forte\)/);
  assert.match(a, /ON AIR/);
  assert.match(a, /width="820" height="460"/);
});

test("assets/grafico.svg confere byte a byte com o gerado", () => {
  const emDisco = readFileSync(new URL("../assets/grafico.svg", import.meta.url), "utf8");
  assert.equal(emDisco, gerarGrafico(analisar(arquivosDoExemplo())));
});
