// varredura.ts — coleta local de código/configs para auditar.
//
// Recursivo, ordenado e com tetos: no máximo 2000 arquivos de até
// 512 KB cada, só extensões conhecidas, pulando node_modules/.git/
// dist/build/coverage e SEM seguir links simbólicos (um link não
// arrasta a auditoria para fora da pasta apontada). Lê texto; nunca
// executa o que lê.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import type { ArquivoBruto } from "./analise.ts";

export const MAX_ARQUIVOS = 2000;
export const MAX_BYTES = 512 * 1024;

const EXTENSOES = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
  ".py", ".go", ".rb", ".php", ".java", ".cs",
  ".json", ".yaml", ".yml", ".toml",
]);

const PASTAS_PULADAS = new Set([
  "node_modules", ".git", "dist", "build", "coverage",
  ".next", ".turbo", ".cache", "vendor", "__pycache__",
]);

function aceito(nome: string): boolean {
  return EXTENSOES.has(extname(nome).toLowerCase()) ||
    nome === ".env.example" || nome.endsWith(".env.example");
}

export interface Coleta {
  arquivos: ArquivoBruto[];
  ignorados: number;
  truncado: boolean;
}

export function coletarArquivos(alvo: string): Coleta {
  const info = statSync(alvo); // lança se não existe — o chamador traduz
  const arquivos: ArquivoBruto[] = [];
  let ignorados = 0;
  let truncado = false;

  const ler = (caminhoAbs: string, caminhoRel: string): void => {
    if (arquivos.length >= MAX_ARQUIVOS) {
      truncado = true;
      return;
    }
    const st = statSync(caminhoAbs);
    if (st.size > MAX_BYTES) {
      ignorados++;
      return;
    }
    arquivos.push({ caminho: caminhoRel, conteudo: readFileSync(caminhoAbs, "utf8") });
  };

  if (info.isFile()) {
    if (!aceito(alvo)) {
      throw new Error(`extensão não auditável: ${alvo}`);
    }
    ler(alvo, alvo.split("/").pop() ?? alvo);
    return { arquivos, ignorados, truncado };
  }
  if (!info.isDirectory()) {
    throw new Error(`não é arquivo nem pasta: ${alvo}`);
  }

  const andar = (pasta: string): void => {
    const entradas = readdirSync(pasta, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entrada of entradas) {
      if (truncado) return;
      const abs = join(pasta, entrada.name);
      if (entrada.isSymbolicLink()) {
        if (aceito(entrada.name)) ignorados++;
        continue;
      }
      if (entrada.isDirectory()) {
        if (!PASTAS_PULADAS.has(entrada.name)) andar(abs);
      } else if (entrada.isFile() && aceito(entrada.name)) {
        ler(abs, relative(alvo, abs));
      }
    }
  };
  andar(alvo);
  arquivos.sort((a, b) => a.caminho.localeCompare(b.caminho));
  return { arquivos, ignorados, truncado };
}
