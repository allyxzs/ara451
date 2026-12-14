import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { coletarArquivos } from "../src/varredura.ts";
import { analisar } from "../src/analise.ts";
import { arquivosDoExemplo } from "../src/exemplo.ts";

test("scan da pasta exemplo reproduz o demo embutido", () => {
  const coleta = coletarArquivos(new URL("../exemplo", import.meta.url).pathname);
  assert.equal(coleta.arquivos.length, 6);
  assert.deepEqual(
    analisar(coleta.arquivos).resumo,
    analisar(arquivosDoExemplo()).resumo,
  );
});

test("varredura pula node_modules, extensões estranhas e links", () => {
  const raiz = mkdtempSync(join(tmpdir(), "ara451-"));
  mkdirSync(join(raiz, "node_modules"));
  mkdirSync(join(raiz, "src"));
  writeFileSync(join(raiz, "src", "a.ts"), 'const ws = new WebSocket("wss://x.invalid");');
  writeFileSync(join(raiz, "node_modules", "b.ts"), "lixo");
  writeFileSync(join(raiz, "notas.md"), "lixo");
  symlinkSync(join(raiz, "src", "a.ts"), join(raiz, "atalho.ts"));
  const coleta = coletarArquivos(raiz);
  assert.deepEqual(coleta.arquivos.map((a) => a.caminho), ["src/a.ts"]);
  assert.equal(coleta.ignorados, 1);
});

test("arquivo único é aceito; pasta inexistente lança", () => {
  const raiz = mkdtempSync(join(tmpdir(), "ara451-"));
  const alvo = join(raiz, "unico.ts");
  writeFileSync(alvo, 'const f = new EventSource("https://x.invalid");');
  assert.equal(coletarArquivos(alvo).arquivos.length, 1);
  assert.throws(() => coletarArquivos(join(raiz, "nada")));
});
