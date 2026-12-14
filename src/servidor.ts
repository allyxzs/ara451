// servidor.ts — interface web local e API JSON do ARA 451 Antena.
//
// Escuta somente em 127.0.0.1: o código auditado nunca sai da máquina.
// A interface é um rádio de mesa antigo — gabinete de madeira em arco,
// mostrador creme com agulha na nota, dois VU meters, placa ON AIR,
// grade do alto-falante, botões giratórios de sintonia (filtros) e o
// boletim da estação em papel pautado. Fontes do sistema, sem CDN.

import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { analisar, simularBackoff } from "./analise.ts";
import type { ArquivoBruto } from "./analise.ts";
import { arquivosDoExemplo } from "./exemplo.ts";

export const PORTA_PADRAO = 4510;
const LIMITE_CORPO = 2 * 1024 * 1024;

function pagina(): string {
  const demo = analisar(arquivosDoExemplo());
  const dados = JSON.stringify(demo).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ARA 451 Antena — no ar, sem cair</title>
<style>
  * { box-sizing: border-box; }
  body { margin:0; padding:28px 14px 44px; color:#2e2013;
    font-family: Georgia, "Times New Roman", serif;
    background-color:#241811;
    background-image: repeating-linear-gradient(90deg, rgba(255,220,170,.045) 0 2px, transparent 2px 90px); }
  :focus-visible { outline:3px solid #e8b34b; outline-offset:2px; }

  /* Gabinete de madeira em arco, como rádio de mesa dos anos 40. */
  .radio { max-width:980px; margin:0 auto; padding:34px 34px 28px;
    border-radius:230px 230px 26px 26px; border:6px solid #3a2413;
    background-color:#6b4423;
    background-image:
      repeating-linear-gradient(93deg, rgba(0,0,0,.13) 0 3px, transparent 3px 26px),
      linear-gradient(#7d5229, #5d3a1c 70%, #4e3016);
    box-shadow: 0 18px 44px rgba(0,0,0,.55), inset 0 2px 0 rgba(255,225,180,.35); }

  .topo { display:flex; align-items:center; justify-content:space-between; gap:18px; flex-wrap:wrap; }
  .placa-latao { background:linear-gradient(#e8c877,#c9a24a); color:#3a2a08;
    border:2px solid #8a6d1f; border-radius:8px; padding:10px 22px; text-align:center;
    box-shadow: inset 0 1px 0 #fff3cf, 0 3px 6px rgba(0,0,0,.4); }
  .placa-latao h1 { margin:0; font-size:clamp(1.5rem,4vw,2.3rem); letter-spacing:.14em; }
  .placa-latao p { margin:2px 0 0; font-style:italic; font-size:1.02rem; }
  .onair { font-family:"Courier New", monospace; font-weight:bold; letter-spacing:.22em;
    font-size:1.35rem; color:#ffe3de; background:#8c1a10; border:3px solid #5d0f08;
    border-radius:8px; padding:12px 20px;
    box-shadow: 0 0 22px rgba(255,80,55,.75), inset 0 0 12px rgba(255,120,90,.8); }

  /* Mostrador creme com a escala da nota e a agulha. */
  .mostrador { margin-top:24px; background:#f6e8c4; border:4px solid #3a2413;
    border-radius:120px 120px 14px 14px; padding:26px 34px 16px; position:relative;
    box-shadow: inset 0 0 34px rgba(150,105,40,.4); }
  .escala { position:relative; height:64px; border-bottom:3px solid #6d4c2f;
    background-image: repeating-linear-gradient(90deg, rgba(109,76,47,.55) 0 2px, transparent 2px 5%); }
  .escala .numero { position:absolute; bottom:34px; transform:translateX(-50%);
    font-family:"Courier New", monospace; font-weight:bold; color:#4a3319; }
  .escala .estacao { position:absolute; bottom:8px; transform:translateX(-50%);
    font-size:.78rem; letter-spacing:.08em; text-transform:uppercase; color:#7a5a30; white-space:nowrap; }
  #agulha { position:absolute; bottom:0; width:4px; height:58px; background:#b3261e;
    transform:translateX(-50%); transition:left .7s ease; }
  #agulha::after { content:""; position:absolute; left:50%; bottom:-7px; width:14px; height:14px;
    border-radius:50%; background:#3a2413; transform:translateX(-50%); }
  .leitura { text-align:center; margin:12px 0 2px; font-size:1.15rem; }
  .leitura strong { font-size:1.7rem; }

  .meio { display:flex; gap:22px; margin-top:22px; flex-wrap:wrap; align-items:stretch; }
  .altofalante { flex:1 1 220px; min-height:190px; border:4px solid #3a2413; border-radius:14px;
    background-color:#4e3016;
    background-image: radial-gradient(circle, #2c1a0a 3.2px, transparent 3.8px);
    background-size:17px 17px; box-shadow: inset 0 0 26px rgba(0,0,0,.6); }
  .vu { flex:0 1 190px; background:#f6e8c4; border:4px solid #3a2413; border-radius:12px;
    padding:12px 10px 8px; text-align:center; box-shadow: inset 0 0 22px rgba(150,105,40,.45); }
  .vu .janela { position:relative; height:104px; overflow:hidden; }
  .vu .arco { position:absolute; left:50%; bottom:-58px; width:150px; height:150px;
    border:3px solid #6d4c2f; border-radius:50%; transform:translateX(-50%); }
  .vu .vermelho { position:absolute; right:12px; top:6px; color:#b3261e; font-weight:bold;
    font-family:"Courier New", monospace; }
  .vu .ponteiro { position:absolute; left:50%; bottom:6px; width:3px; height:88px;
    background:#2e2013; transform-origin:50% 100%; transform:translateX(-50%) rotate(-45deg);
    transition:transform .7s ease; }
  .vu .eixo { position:absolute; left:50%; bottom:0; width:15px; height:15px; border-radius:50%;
    background:#3a2413; transform:translateX(-50%); }
  .vu p { margin:4px 0 2px; letter-spacing:.18em; text-transform:uppercase; font-size:.82rem; color:#4a3319; }

  .sintonia { flex:1 1 230px; display:flex; flex-direction:column; gap:10px; justify-content:center; }
  .sintonia p { margin:0; color:#f0dcae; letter-spacing:.14em; text-transform:uppercase; font-size:.82rem; }
  .botoes { display:flex; gap:12px; flex-wrap:wrap; }
  .botao-giratorio { width:74px; height:74px; border-radius:50%; cursor:pointer;
    border:3px solid #2c1a0a; color:#f6e8c4; font-family:Georgia, serif; font-size:.8rem;
    letter-spacing:.05em; background:radial-gradient(circle at 36% 32%, #9a6a35, #54371a 72%);
    box-shadow: 0 5px 10px rgba(0,0,0,.5), inset 0 2px 3px rgba(255,225,180,.5); }
  .botao-giratorio[aria-pressed="true"] { color:#ffe9a8; border-color:#e8b34b;
    box-shadow: 0 0 0 3px rgba(232,179,75,.45), 0 5px 10px rgba(0,0,0,.5); }

  /* Boletim da estação em papel pautado. */
  .boletim { margin-top:22px; background:#fdf6dd; border-radius:6px; padding:20px 26px 14px;
    box-shadow: 0 8px 20px rgba(0,0,0,.45);
    background-image: repeating-linear-gradient(transparent 0 27px, rgba(140,110,60,.22) 27px 28px); }
  .boletim h2 { margin:0 0 4px; letter-spacing:.16em; text-transform:uppercase; font-size:1.05rem; color:#5d3a1c; }
  .boletim .resumo { margin:0 0 8px; font-family:"Courier New", monospace; font-size:.95rem; }
  .boletim ul { margin:0; padding:0; list-style:none; }
  .boletim li { padding:7px 0; border-bottom:1px dashed rgba(109,76,47,.4); line-height:1.45; }
  .boletim .selo { font-family:"Courier New", monospace; font-weight:bold; font-size:.8rem;
    padding:2px 8px; border-radius:3px; color:#fff8e1; margin-right:8px; white-space:nowrap; }
  .selo.alta { background:#b3261e; } .selo.media { background:#c96a12; } .selo.baixa { background:#8a6d1f; }
  .boletim .onde { font-family:"Courier New", monospace; font-size:.88rem; color:#6d4c2f; }
  .boletim .correcao { display:block; font-style:italic; color:#4a5a2a; }
  .boletim .limpo { font-weight:bold; color:#2e6b34; padding:10px 0; }

  .roteiro, .painel-backoff { margin-top:22px; background:#3a2413; border:2px solid #8a6d1f;
    border-radius:12px; padding:18px 22px 20px; color:#f0dcae; }
  .roteiro h2, .painel-backoff h2 { margin:0 0 4px; letter-spacing:.16em; text-transform:uppercase; font-size:1rem; }
  .roteiro p, .painel-backoff p { margin:0 0 12px; color:#d8c08a; }
  .roteiro label, .painel-backoff label { display:block; margin:10px 0 5px; font-weight:bold; }
  .roteiro textarea, .roteiro input, .painel-backoff input { width:100%; padding:10px 12px;
    border:2px solid #8a6d1f; border-radius:5px; background:#fdf6dd; color:#2e2013;
    font-family:"Courier New", monospace; font-size:.95rem; }
  .painel-backoff .campos { display:flex; gap:14px; flex-wrap:wrap; }
  .painel-backoff .campos > div { flex:1 1 130px; }
  .transmitir { margin-top:14px; cursor:pointer; border:2px solid #5d0f08; border-radius:7px;
    background:linear-gradient(#c93a2a,#8c1a10); color:#ffe3de; font-family:Georgia, serif;
    font-size:1.05rem; letter-spacing:.1em; padding:11px 24px;
    box-shadow: 0 4px 0 #5d0f08; }
  .transmitir:active { transform:translateY(3px); box-shadow: 0 1px 0 #5d0f08; }
  .voltar { margin-left:10px; cursor:pointer; border:2px solid #8a6d1f; border-radius:7px;
    background:transparent; color:#f0dcae; font-family:Georgia, serif; padding:11px 18px; }
  #backoff-saida { margin-top:14px; font-family:"Courier New", monospace; font-size:.92rem; }
  #backoff-saida .passo { display:flex; align-items:center; gap:10px; margin:4px 0; }
  #backoff-saida .barra { height:14px; background:#e8b34b; border-radius:3px; min-width:3px; }
  .erro { color:#ffb3a8; font-weight:bold; }
  footer { margin-top:20px; text-align:center; color:#d8c08a; font-size:.92rem; }
  @media (max-width:640px) { .radio { padding:24px 16px 20px; border-radius:120px 120px 20px 20px; }
    .mostrador { padding:20px 14px 12px; } }
</style>
</head>
<body>
<main class="radio">
  <div class="topo">
    <div class="placa-latao">
      <h1>ARA 451 · ANTENA</h1>
      <p>No ar, sem cair. — auditor de WebSockets, SSE e eventos</p>
    </div>
    <div class="onair" aria-label="No ar">ON AIR</div>
  </div>

  <section class="mostrador" aria-label="Mostrador da nota do sinal">
    <div class="escala">
      <span class="numero" style="left:0%">0</span>
      <span class="numero" style="left:25%">25</span>
      <span class="numero" style="left:50%">50</span>
      <span class="numero" style="left:75%">75</span>
      <span class="numero" style="left:100%">100</span>
      <span class="estacao" style="left:6%">fora do ar</span>
      <span class="estacao" style="left:50%">chiado</span>
      <span class="estacao" style="left:93%">sinal limpo</span>
      <div id="agulha"></div>
    </div>
    <p class="leitura" id="leitura"></p>
  </section>

  <div class="meio">
    <div class="altofalante" aria-hidden="true"></div>
    <div class="vu" aria-label="VU meter do sinal">
      <div class="janela"><div class="arco"></div><span class="vermelho">+3</span>
        <div class="ponteiro" id="vu-sinal"></div><div class="eixo"></div></div>
      <p>Sinal</p>
    </div>
    <div class="vu" aria-label="VU meter do chiado">
      <div class="janela"><div class="arco"></div><span class="vermelho">+3</span>
        <div class="ponteiro" id="vu-chiado"></div><div class="eixo"></div></div>
      <p>Chiado</p>
    </div>
    <div class="sintonia">
      <p>Sintonia — filtrar o boletim</p>
      <div class="botoes" id="filtros">
        <button type="button" class="botao-giratorio" data-filtro="todos" aria-pressed="true">TODOS</button>
        <button type="button" class="botao-giratorio" data-filtro="alta" aria-pressed="false">ALTA</button>
        <button type="button" class="botao-giratorio" data-filtro="media" aria-pressed="false">MÉDIA</button>
        <button type="button" class="botao-giratorio" data-filtro="baixa" aria-pressed="false">BAIXA</button>
      </div>
    </div>
  </div>

  <section class="boletim" aria-label="Boletim da estação">
    <h2>Boletim da estação</h2>
    <p class="resumo" id="resumo"></p>
    <ul id="achados"></ul>
  </section>

  <section class="roteiro">
    <h2>Roteiro — audite o seu código</h2>
    <p>Cole um arquivo de tempo real (cliente ou servidor). A análise roda
    só nesta máquina, em 127.0.0.1 — nada é enviado a serviço nenhum.
    Para auditar uma pasta inteira, use <code>bin/ara451 scan &lt;pasta&gt;</code>.</p>
    <label for="caminho">Nome do arquivo</label>
    <input id="caminho" type="text" value="colado.ts">
    <label for="codigo">Código ou configuração</label>
    <textarea id="codigo" rows="9" spellcheck="false" placeholder="const ws = new WebSocket(...)"></textarea>
    <button type="button" class="transmitir" id="analisar">Transmitir análise</button>
    <button type="button" class="voltar" id="voltar-demo">Voltar ao exemplo</button>
    <p class="erro" id="erro" role="alert"></p>
  </section>

  <section class="painel-backoff">
    <h2>Mesa de backoff</h2>
    <p>Simule a espera entre reconexões: base × 2<sup>tentativa−1</sup>, cortada no teto.
    Some jitter por cima para os clientes não voltarem em coro.</p>
    <div class="campos">
      <div><label for="base">Base (ms)</label><input id="base" type="number" value="1000" min="1"></div>
      <div><label for="teto">Teto (ms)</label><input id="teto" type="number" value="30000" min="1"></div>
      <div><label for="tentativas">Tentativas</label><input id="tentativas" type="number" value="8" min="1" max="32"></div>
    </div>
    <button type="button" class="transmitir" id="simular">Simular</button>
    <div id="backoff-saida"></div>
  </section>

  <footer>100% local e privado · zero dependências · o código auditado nunca é executado nem sai da máquina</footer>
</main>
<script>
var demo = ${dados};
var atual = demo;
var filtro = "todos";
function esc(t) { return String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
function render(rel) {
  atual = rel;
  var r = rel.resumo;
  document.getElementById("agulha").style.left = r.nota + "%";
  document.getElementById("leitura").innerHTML =
    "nota <strong>" + r.nota + "/100</strong> · faixa " + esc(r.faixa) + " (" + esc(r.rotuloSinal) + ")";
  document.getElementById("vu-sinal").style.transform =
    "translateX(-50%) rotate(" + (-45 + r.nota * 0.9) + "deg)";
  var chiado = Math.min(20, r.achados);
  document.getElementById("vu-chiado").style.transform =
    "translateX(-50%) rotate(" + (-45 + chiado * 4.5) + "deg)";
  document.getElementById("resumo").textContent =
    r.arquivos + " arquivo(s) · " + r.conexoes + " conexão(ões) · canais " + r.canais +
    " (" + r.canaisPareados + " pareados, " + r.canaisOrfaos + " órfãos) · achados " + r.achados +
    " (" + r.alta + " alta, " + r.media + " média, " + r.baixa + " baixa)";
  var lista = rel.achados.filter(function (a) { return filtro === "todos" || a.severidade === filtro; });
  var ul = document.getElementById("achados");
  if (lista.length === 0) {
    ul.innerHTML = '<li class="limpo">Nenhum achado neste filtro — sinal limpo nesta frequência.</li>';
    return;
  }
  ul.innerHTML = lista.map(function (a) {
    var onde = a.caminho + (a.linha ? ":" + a.linha : "");
    return "<li><span class=\\"selo " + a.severidade + "\\">" + a.codigo + " · " +
      a.severidade.toUpperCase() + "</span><strong>" + esc(a.titulo) + "</strong> " +
      '<span class="onde">' + esc(onde) + "</span><br>" + esc(a.detalhe) +
      '<span class="correcao">Correção: ' + esc(a.correcao) + "</span></li>";
  }).join("");
}
document.getElementById("filtros").addEventListener("click", function (ev) {
  var botao = ev.target.closest("button[data-filtro]");
  if (!botao) return;
  filtro = botao.getAttribute("data-filtro");
  var botoes = document.querySelectorAll("#filtros button");
  botoes.forEach(function (b) { b.setAttribute("aria-pressed", String(b === botao)); });
  render(atual);
});
document.getElementById("analisar").addEventListener("click", function () {
  var erro = document.getElementById("erro");
  erro.textContent = "";
  var codigo = document.getElementById("codigo").value;
  var caminho = document.getElementById("caminho").value || "colado.ts";
  fetch("/api/analisar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ arquivos: [{ caminho: caminho, conteudo: codigo }] })
  }).then(function (resp) {
    return resp.json().then(function (corpo) {
      if (!resp.ok) throw new Error(corpo.erro || ("HTTP " + resp.status));
      render(corpo);
    });
  }).catch(function (e) { erro.textContent = "Não deu para analisar: " + e.message; });
});
document.getElementById("voltar-demo").addEventListener("click", function () { render(demo); });
function simular() {
  var q = "?base=" + encodeURIComponent(document.getElementById("base").value) +
    "&teto=" + encodeURIComponent(document.getElementById("teto").value) +
    "&tentativas=" + encodeURIComponent(document.getElementById("tentativas").value);
  fetch("/api/backoff" + q).then(function (resp) {
    return resp.json().then(function (corpo) {
      var saida = document.getElementById("backoff-saida");
      if (!resp.ok) { saida.innerHTML = '<span class="erro">' + esc(corpo.erro || resp.status) + "</span>"; return; }
      saida.innerHTML = corpo.passos.map(function (p) {
        var largura = Math.max(3, Math.round(p.esperaMs / corpo.tetoMs * 320));
        return '<div class="passo"><span>tentativa ' + p.tentativa + '</span>' +
          '<span class="barra" style="width:' + largura + 'px"></span><span>' + p.esperaMs + " ms</span></div>";
      }).join("") + "<p>Total das esperas: " + corpo.totalMs + " ms</p>";
    });
  });
}
document.getElementById("simular").addEventListener("click", simular);
render(demo);
simular();
</script>
</body>
</html>
`;
}

function json(res: ServerResponse, status: number, corpo: unknown): void {
  const texto = JSON.stringify(corpo);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(texto);
}

function lerCorpo(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    req.on("data", (parte: Buffer) => {
      total += parte.length;
      if (total > LIMITE_CORPO) {
        reject(new Error("corpo maior que 2 MB"));
        req.destroy();
        return;
      }
      partes.push(parte);
    });
    req.on("end", () => resolve(Buffer.concat(partes).toString("utf8")));
    req.on("error", reject);
  });
}

function validarArquivos(corpo: unknown): ArquivoBruto[] | string {
  if (typeof corpo !== "object" || corpo === null) {
    return "corpo deve ser um objeto JSON";
  }
  const obj = corpo as Record<string, unknown>;
  if (typeof obj.codigo === "string") {
    if (obj.codigo.length === 0) return "codigo vazio";
    const caminho = typeof obj.caminho === "string" && obj.caminho ? obj.caminho : "colado.ts";
    return [{ caminho, conteudo: obj.codigo }];
  }
  if (!Array.isArray(obj.arquivos) || obj.arquivos.length === 0) {
    return "informe arquivos: [{caminho, conteudo}] ou codigo: \"...\"";
  }
  if (obj.arquivos.length > 200) return "no máximo 200 arquivos por análise";
  const arquivos: ArquivoBruto[] = [];
  for (const item of obj.arquivos) {
    if (typeof item !== "object" || item === null) return "cada arquivo deve ser {caminho, conteudo}";
    const arq = item as Record<string, unknown>;
    if (typeof arq.caminho !== "string" || !arq.caminho) return "arquivo sem caminho";
    if (typeof arq.conteudo !== "string") return `arquivo ${arq.caminho} sem conteudo textual`;
    if (arq.conteudo.length > 256 * 1024) return `arquivo ${arq.caminho} maior que 256 KB`;
    arquivos.push({ caminho: arq.caminho, conteudo: arq.conteudo });
  }
  return arquivos;
}

export function criarServidor(): Server {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const rota = url.pathname;
    const metodo = req.method ?? "GET";
    try {
      if (rota === "/") {
        if (metodo !== "GET") {
          res.setHeader("Allow", "GET");
          return json(res, 405, { erro: "método não permitido", rota, metodo });
        }
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        });
        return res.end(pagina());
      }
      if (rota === "/api/saude") {
        if (metodo !== "GET") {
          res.setHeader("Allow", "GET");
          return json(res, 405, { erro: "método não permitido", rota, metodo });
        }
        return json(res, 200, { ok: true, servico: "ara451-antena", versao: "1.0.0" });
      }
      if (rota === "/api/demo") {
        if (metodo !== "GET") {
          res.setHeader("Allow", "GET");
          return json(res, 405, { erro: "método não permitido", rota, metodo });
        }
        return json(res, 200, analisar(arquivosDoExemplo()));
      }
      if (rota === "/api/backoff") {
        if (metodo !== "GET") {
          res.setHeader("Allow", "GET");
          return json(res, 405, { erro: "método não permitido", rota, metodo });
        }
        const base = Number(url.searchParams.get("base") ?? 1000);
        const teto = Number(url.searchParams.get("teto") ?? 30000);
        const tentativas = Number(url.searchParams.get("tentativas") ?? 8);
        try {
          return json(res, 200, simularBackoff(base, teto, tentativas));
        } catch (e) {
          return json(res, 400, { erro: e instanceof Error ? e.message : "parâmetros inválidos" });
        }
      }
      if (rota === "/api/analisar") {
        if (metodo !== "POST") {
          res.setHeader("Allow", "POST");
          return json(res, 405, { erro: "método não permitido", rota, metodo });
        }
        let corpo: unknown;
        try {
          corpo = JSON.parse(await lerCorpo(req));
        } catch {
          return json(res, 400, { erro: "JSON inválido ou corpo maior que 2 MB" });
        }
        const arquivos = validarArquivos(corpo);
        if (typeof arquivos === "string") return json(res, 400, { erro: arquivos });
        return json(res, 200, analisar(arquivos));
      }
      return json(res, 404, { erro: "rota não encontrada", rota });
    } catch {
      return json(res, 400, { erro: "requisição inválida" });
    }
  });
}

export function servir(porta: number = PORTA_PADRAO): Server {
  const servidor = criarServidor();
  servidor.listen(porta, "127.0.0.1", () => {
    console.log(`ARA 451 Antena no ar em http://127.0.0.1:${porta} (só nesta máquina)`);
  });
  return servidor;
}
