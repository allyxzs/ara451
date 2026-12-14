// analise.ts — núcleo do ARA 451 Antena.
//
// Auditoria estática e 100% local de código/configs de tempo real:
// WebSockets, SSE (Server-Sent Events) e socket.io. Procura os
// defeitos que fazem o sinal cair em produção — sem reconexão,
// reconexão sem backoff/jitter/teto, sem heartbeat, canais órfãos
// (quem escuta sem ninguém emitir, e vice-versa), token na URL,
// ws:// sem TLS e conexão que nunca fecha.
//
// É heurística textual determinística, NÃO um parser AST: comentários
// e strings contam como código, e nomes dinâmicos de canal escapam.
// Nada aqui executa o código auditado nem abre rede.

export interface ArquivoBruto {
  caminho: string;
  conteudo: string;
}

export type Severidade = "alta" | "media" | "baixa";

export interface Achado {
  codigo: string;
  severidade: Severidade;
  caminho: string;
  linha: number | null;
  titulo: string;
  detalhe: string;
  correcao: string;
}

export interface Canal {
  nome: string;
  escuta: string[];
  emite: string[];
  orfao: boolean;
  tipoOrfao: "sem-emissor" | "sem-escuta" | null;
}

export interface Sinais {
  reconexao: boolean;
  backoff: boolean;
  jitter: boolean;
  teto: boolean;
  heartbeat: boolean;
  pongTimeout: boolean;
  limpeza: boolean;
  erroTratado: boolean;
}

export interface ArquivoAnalisado {
  caminho: string;
  linhas: number;
  conexoes: number;
  tipos: string[];
  cliente: boolean;
  servidor: boolean;
  sinais: Sinais;
  canaisEscuta: string[];
  canaisEmite: string[];
}

export interface PassoBackoff {
  tentativa: number;
  esperaMs: number;
}

export interface Relatorio {
  resumo: {
    arquivos: number;
    linhas: number;
    conexoes: number;
    clientes: number;
    servidores: number;
    comReconexao: number;
    semReconexao: number;
    comHeartbeat: number;
    semHeartbeat: number;
    canais: number;
    canaisPareados: number;
    canaisOrfaos: number;
    ambosLados: boolean;
    achados: number;
    alta: number;
    media: number;
    baixa: number;
    nota: number;
    faixa: string;
    rotuloSinal: string;
  };
  arquivos: ArquivoAnalisado[];
  canais: Canal[];
  achados: Achado[];
  backoff: { baseMs: number; tetoMs: number; passos: PassoBackoff[]; totalMs: number };
}

const RESERVADOS = new Set([
  "connection", "connect", "disconnect", "disconnecting", "message",
  "open", "close", "error", "ping", "pong", "reconnect",
  "reconnect_attempt", "reconnect_error", "connect_error", "newListener",
  "removeListener", "join", "leave", "upgrade", "headers", "listening",
  "request", "response", "data", "end", "finish", "timeout", "abort",
  "change", "click", "submit", "input", "load", "resize", "scroll",
  "keydown", "keyup", "DOMContentLoaded", "beforeunload",
  "visibilitychange", "online", "offline", "storage", "focus", "blur",
]);

function linhaDe(conteudo: string, padrao: RegExp): number | null {
  const linhas = conteudo.split("\n");
  for (let i = 0; i < linhas.length; i++) {
    if (padrao.test(linhas[i])) return i + 1;
  }
  return null;
}

function contar(conteudo: string, padrao: RegExp): number {
  const achados = conteudo.match(padrao);
  return achados ? achados.length : 0;
}

function canaisDe(conteudo: string, padrao: RegExp): string[] {
  const nomes = new Set<string>();
  for (const m of conteudo.matchAll(padrao)) {
    const nome = m[1].trim();
    if (
      nome.length >= 1 && nome.length <= 80 &&
      /^[A-Za-z0-9][A-Za-z0-9:_.\/-]*$/.test(nome) &&
      !RESERVADOS.has(nome)
    ) {
      nomes.add(nome);
    }
  }
  return [...nomes].sort();
}

export function simularBackoff(
  baseMs = 1000,
  tetoMs = 30000,
  tentativas = 8,
): { baseMs: number; tetoMs: number; passos: PassoBackoff[]; totalMs: number } {
  if (!Number.isInteger(baseMs) || baseMs < 1 || baseMs > 60000) {
    throw new RangeError("baseMs deve ser inteiro entre 1 e 60000");
  }
  if (!Number.isInteger(tetoMs) || tetoMs < baseMs || tetoMs > 3600000) {
    throw new RangeError("tetoMs deve ser inteiro entre baseMs e 3600000");
  }
  if (!Number.isInteger(tentativas) || tentativas < 1 || tentativas > 32) {
    throw new RangeError("tentativas deve ser inteiro entre 1 e 32");
  }
  const passos: PassoBackoff[] = [];
  let totalMs = 0;
  for (let n = 1; n <= tentativas; n++) {
    const esperaMs = Math.min(tetoMs, baseMs * 2 ** (n - 1));
    passos.push({ tentativa: n, esperaMs });
    totalMs += esperaMs;
  }
  return { baseMs, tetoMs, passos, totalMs };
}

function faixaDe(nota: number): { faixa: string; rotuloSinal: string } {
  if (nota >= 90) return { faixa: "A", rotuloSinal: "sinal limpo" };
  if (nota >= 75) return { faixa: "B", rotuloSinal: "sinal firme" };
  if (nota >= 60) return { faixa: "C", rotuloSinal: "chiado leve" };
  if (nota >= 45) return { faixa: "D", rotuloSinal: "chiado" };
  if (nota >= 30) return { faixa: "E", rotuloSinal: "chiado forte" };
  return { faixa: "F", rotuloSinal: "fora do ar" };
}

interface Deteccao {
  analisado: ArquivoAnalisado;
  achados: Achado[];
  aplicavelHeartbeat: boolean;
  clienteWsOuSocketIo: boolean;
}

function analisarArquivo(bruto: ArquivoBruto): Deteccao {
  const { caminho, conteudo } = bruto;
  const linhas = conteudo === "" ? 0 : conteudo.replace(/\n$/, "").split("\n").length;

  const wsCliente = contar(conteudo, /new\s+WebSocket\s*\(/g) +
    contar(conteudo, /websockets\.connect\s*\(/g);
  const sseCliente = contar(conteudo, /new\s+EventSource\s*\(/g);
  const socketIoCliente = contar(conteudo, /\bio\s*\(\s*["'`]/g);
  const socketIoServidor =
    /socket\.io/.test(conteudo) && /new\s+Server\s*\(/.test(conteudo)
      ? contar(conteudo, /new\s+Server\s*\(/g)
      : 0;
  const wsServidor = contar(conteudo, /WebSocketServer|websocket\.Upgrader/g);
  const sseServidor = contar(conteudo, /text\/event-stream/g);

  const tipos: string[] = [];
  if (wsCliente > 0) tipos.push("websocket-cliente");
  if (sseCliente > 0) tipos.push("sse-cliente");
  if (socketIoCliente > 0) tipos.push("socket.io-cliente");
  if (socketIoServidor > 0) tipos.push("socket.io-servidor");
  if (wsServidor > 0) tipos.push("websocket-servidor");
  if (sseServidor > 0) tipos.push("sse-servidor");

  const clientes = wsCliente + sseCliente + socketIoCliente;
  const servidores = socketIoServidor + wsServidor + sseServidor;
  const conexoes = clientes + servidores;
  const clienteWsOuSocketIo = wsCliente + socketIoCliente > 0;
  // Heartbeat se aplica a WS/socket.io (duas pontas) e ao servidor SSE
  // (comentário ": ping" mantém proxy e conexão vivos). O cliente SSE
  // nativo não manda heartbeat — quem bate é o servidor.
  const aplicavelHeartbeat =
    clienteWsOuSocketIo || socketIoServidor + wsServidor + sseServidor > 0;

  const sinais: Sinais = {
    reconexao:
      /reconnect|reconectar|tentarNovamente|retry/i.test(conteudo) ||
      (/(onclose|onerror|addEventListener\s*\(\s*["'`](close|error)["'`])/.test(conteudo) &&
        /setTimeout/.test(conteudo)),
    backoff:
      /backoff|exponencial|2\s*\*\*|Math\.pow\s*\(\s*2|reconnectionDelay|\*\s*2\b/.test(conteudo),
    jitter: /jitter|randomizationFactor|Math\.random/.test(conteudo),
    teto: /Math\.min|max\w*Delay|DelayMax|teto|maximoMs|maxDelay/.test(conteudo),
    heartbeat:
      /heartbeat|pingInterval|ping_interval|keepalive|keepAlive|["'`]ping["'`]|:\s*ping|\.ping\s*\(/i.test(conteudo),
    pongTimeout: /pong|pingTimeout|pongTimeout|heartbeatTimeout/i.test(conteudo),
    limpeza:
      /\.close\s*\(|\.disconnect\s*\(|unsubscribe|removeEventListener|AbortController|\.abort\s*\(|\.leave\s*\(/.test(conteudo),
    erroTratado:
      /onerror|addEventListener\s*\(\s*["'`]error["'`]|\.on\s*\(\s*["'`](error|connect_error)["'`]/.test(conteudo),
  };

  const escuta = canaisDe(
    conteudo,
    /\.(?:subscribe|on|once|addEventListener)\s*\(\s*["'`]([^"'`]+)["'`]/g,
  );
  const emiteSet = new Set(
    canaisDe(conteudo, /\.(?:emit|publish|broadcast)\s*\(\s*["'`]([^"'`]+)["'`]/g),
  );
  for (const nome of canaisDe(conteudo, /event:\s*([A-Za-z0-9][A-Za-z0-9:_-]*)/g)) {
    emiteSet.add(nome);
  }
  const emite = [...emiteSet].sort();

  const achados: Achado[] = [];
  const add = (
    codigo: string, severidade: Severidade, linha: number | null,
    titulo: string, detalhe: string, correcao: string,
  ) => achados.push({ codigo, severidade, caminho, linha, titulo, detalhe, correcao });

  // Regras que valem também para configs (sem conexão no arquivo).
  const ilimitada = /(reconnectionAttempts|maxRetries|maxTentativas|retries)["']?\s*[:=]\s*(-1|Infinity)/;
  if (ilimitada.test(conteudo)) {
    add("ANT011", "alta", linhaDe(conteudo, ilimitada),
      "Reconexão ilimitada",
      "Tentativas infinitas (-1/Infinity): com o servidor fora, cada cliente martela para sempre e a volta vira enxurrada.",
      "Ponha um teto de tentativas (ex.: 8) e desista com aviso ao usuário.");
  }
  const hbDesligado = /(heartbeat\w*|pingInterval\w*)["']?\s*[:=]\s*0\b|heartbeat["']?\s*[:=]\s*false/i;
  if (hbDesligado.test(conteudo)) {
    add("ANT017", "media", linhaDe(conteudo, hbDesligado),
      "Heartbeat desativado na configuração",
      "heartbeat/pingInterval em 0 ou false: conexão morta só é percebida quando alguém tenta enviar.",
      "Ligue o heartbeat (ex.: ping a cada 25 s com timeout de pong).");
  }
  const intervalos = [
    ...conteudo.matchAll(
      /(?:pingInterval|ping_interval|heartbeat)(?:Ms|_ms)?["']?\s*[:=]\s*(\d+)/g,
    ),
  ].map((m) => Number(m[1]));
  const foraDaFaixa = intervalos.find((v) => v > 60000 || (v > 0 && v < 5000));
  if (foraDaFaixa !== undefined) {
    const valor = foraDaFaixa;
    {
      add("ANT012", "baixa", linhaDe(conteudo, /pingInterval|ping_interval|heartbeat/),
        `Intervalo de heartbeat fora da faixa saudável (${valor} ms)`,
        valor > 60000
          ? "Acima de 60 s, proxy e NAT derrubam a conexão ociosa antes da próxima batida."
          : "Abaixo de 5 s, o heartbeat vira tráfego e bateria gastos à toa.",
        "Fique entre 15 s e 30 s na maioria dos casos.");
    }
  }

  if (conexoes > 0) {
    const wsInseguro = /ws:\/\/(?!localhost|127\.0\.0\.1|\[::1\])/;
    if (wsInseguro.test(conteudo)) {
      add("ANT001", "alta", linhaDe(conteudo, wsInseguro),
        "WebSocket sem TLS (ws://)",
        "ws:// fora de localhost trafega em texto puro: qualquer rede no caminho lê e injeta mensagens.",
        "Use wss:// (TLS) fora do desenvolvimento local.");
    }
    const httpSse = /new\s+EventSource\s*\(\s*["'`]http:\/\/(?!localhost|127\.0\.0\.1)/;
    if (httpSse.test(conteudo)) {
      add("ANT019", "media", linhaDe(conteudo, httpSse),
        "EventSource sem TLS (http://)",
        "SSE em http:// fora de localhost expõe o fluxo de eventos em texto puro.",
        "Sirva o fluxo em https://.");
    }
    const tokenUrl = /[?&](token|access_token|api_key|apikey|auth|senha|password)=/i;
    if (tokenUrl.test(conteudo)) {
      add("ANT002", "alta", linhaDe(conteudo, tokenUrl),
        "Segredo na query string da URL",
        "Token em ?token= vaza para log de proxy/servidor, histórico e ferramentas de observabilidade.",
        "Autentique por cabeçalho, cookie httpOnly ou mensagem inicial após conectar.");
    }
    if (clienteWsOuSocketIo && !sinais.reconexao) {
      add("ANT003", "media", null,
        "Cliente sem reconexão",
        "Caiu a conexão (rede, deploy, notebook que dormiu), o cliente fica mudo até recarregar a página.",
        "Reconecte com backoff exponencial, jitter e teto; avise a interface enquanto estiver fora.");
    }
    if (clientes > 0 && sinais.reconexao && !sinais.backoff) {
      add("ANT004", "media", null,
        "Reconexão sem backoff exponencial",
        "Intervalo fixo faz todos os clientes voltarem juntos, em ondas sincronizadas, sobre um servidor que acabou de cair.",
        "Espere base × 2^tentativa (ex.: 1 s, 2 s, 4 s, 8 s…), com teto.");
    }
    if (clientes > 0 && sinais.backoff && !sinais.jitter) {
      add("ANT005", "baixa", null,
        "Backoff sem jitter",
        "Sem aleatoriedade, clientes que caíram juntos continuam voltando juntos, só que mais espaçados.",
        "Some jitter (ex.: randomizationFactor 0,5 ou + Math.random() × 250 ms).");
    }
    if (clientes > 0 && sinais.backoff && !sinais.teto) {
      add("ANT006", "media", null,
        "Backoff sem teto",
        "Sem teto, a espera dobra até virar minutos/horas e o cliente parece morto mesmo com o servidor de volta.",
        "Limite a espera (ex.: Math.min(30000, …) ou reconnectionDelayMax).");
    }
    if (aplicavelHeartbeat && !sinais.heartbeat) {
      add("ANT007", "media", null,
        "Sem heartbeat (ping/pong)",
        "Sem batida periódica, conexão meio-aberta (NAT/proxy que sumiu) só aparece no próximo envio — tarde demais.",
        "Ping a cada 15–30 s; sem pong no prazo, feche e reconecte.");
    }
    if (
      sinais.heartbeat && !sinais.pongTimeout &&
      !(sseServidor > 0 && clientes === 0 && socketIoServidor + wsServidor === 0)
    ) {
      add("ANT008", "baixa", null,
        "Heartbeat sem timeout de pong",
        "Mandar ping sem prazo para o pong não detecta ponta morta: a batida vira enfeite.",
        "Defina pingTimeout/pongTimeout e encerre quem não responder.");
    }
    if (sseCliente > 0 && !sinais.erroTratado) {
      add("ANT013", "media", null,
        "EventSource sem tratamento de erro",
        "O EventSource reconecta sozinho, mas sem onerror ninguém avisa a interface nem desiste quando o servidor responde 401/404 para sempre.",
        "Trate onerror: conte falhas, avise o usuário e feche em erro definitivo.");
    }
    if (clientes > 0 && !sinais.limpeza) {
      add("ANT010", "media", null,
        "Conexão sem limpeza (close/unsubscribe)",
        "Sem close/disconnect/unsubscribe ao sair da tela, conexões e listeners vazam e duplicam a cada navegação.",
        "Feche a conexão e cancele assinaturas na desmontagem/saída.");
    }
    if (/\.join\s*\(/.test(conteudo) && !/\.leave\s*\(/.test(conteudo)) {
      add("ANT014", "baixa", linhaDe(conteudo, /\.join\s*\(/),
        "join() sem leave() correspondente",
        "Entra na sala e nunca sai: a sala acumula membros fantasmas e continua emitindo para quem já foi.",
        "Saia da sala (leave) ao trocar de contexto e na desconexão.");
    }
  }

  return {
    analisado: {
      caminho, linhas, conexoes, tipos,
      cliente: clientes > 0, servidor: servidores > 0,
      sinais, canaisEscuta: escuta, canaisEmite: emite,
    },
    achados,
    aplicavelHeartbeat,
    clienteWsOuSocketIo,
  };
}

const PESO: Record<Severidade, number> = { alta: 10, media: 4, baixa: 1 };
const ORDEM: Record<Severidade, number> = { alta: 0, media: 1, baixa: 2 };

export function analisar(brutos: ArquivoBruto[]): Relatorio {
  const ordenados = [...brutos].sort((a, b) => a.caminho.localeCompare(b.caminho));
  const deteccoes = ordenados.map(analisarArquivo);
  const arquivos = deteccoes.map((d) => d.analisado);
  const achados: Achado[] = deteccoes.flatMap((d) => d.achados);

  const mapaCanais = new Map<string, { escuta: Set<string>; emite: Set<string> }>();
  for (const arq of arquivos) {
    for (const nome of arq.canaisEscuta) {
      if (!mapaCanais.has(nome)) mapaCanais.set(nome, { escuta: new Set(), emite: new Set() });
      mapaCanais.get(nome)!.escuta.add(arq.caminho);
    }
    for (const nome of arq.canaisEmite) {
      if (!mapaCanais.has(nome)) mapaCanais.set(nome, { escuta: new Set(), emite: new Set() });
      mapaCanais.get(nome)!.emite.add(arq.caminho);
    }
  }
  const canais: Canal[] = [...mapaCanais.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([nome, lados]) => {
      const escuta = [...lados.escuta].sort();
      const emite = [...lados.emite].sort();
      const orfao = escuta.length === 0 || emite.length === 0;
      return {
        nome, escuta, emite, orfao,
        tipoOrfao: !orfao ? null : escuta.length === 0 ? "sem-escuta" : "sem-emissor",
      } as Canal;
    });

  const ambosLados =
    canais.some((c) => c.escuta.length > 0) && canais.some((c) => c.emite.length > 0);
  // Só acusa órfão quando a varredura enxerga os dois lados; auditar só
  // o cliente (ou só o servidor) tornaria todo canal "órfão".
  if (ambosLados) {
    for (const canal of canais) {
      if (!canal.orfao) continue;
      achados.push({
        codigo: "ANT009",
        severidade: "media",
        caminho: "(global)",
        linha: null,
        titulo: canal.tipoOrfao === "sem-emissor"
          ? `Canal órfão "${canal.nome}": escuta sem emissor`
          : `Canal órfão "${canal.nome}": emite sem escuta`,
        detalhe: canal.tipoOrfao === "sem-emissor"
          ? `Escutado em ${canal.escuta.join(", ")}, mas nenhum arquivo auditado emite nesse canal — ou o emissor ficou fora da varredura, ou a tela espera para sempre.`
          : `Emitido em ${canal.emite.join(", ")}, mas nenhum arquivo auditado escuta esse canal — trabalho jogado fora ou consumidor removido.`,
        correcao: "Confira o nome dos dois lados (typo é a causa clássica) ou remova o lado morto.",
      });
    }
  }

  achados.sort((a, b) =>
    ORDEM[a.severidade] - ORDEM[b.severidade] ||
    a.caminho.localeCompare(b.caminho) ||
    a.codigo.localeCompare(b.codigo) ||
    a.titulo.localeCompare(b.titulo),
  );

  const alta = achados.filter((a) => a.severidade === "alta").length;
  const media = achados.filter((a) => a.severidade === "media").length;
  const baixa = achados.filter((a) => a.severidade === "baixa").length;
  const nota = Math.max(0, 100 - (alta * PESO.alta + media * PESO.media + baixa * PESO.baixa));
  const { faixa, rotuloSinal } = faixaDe(nota);

  const clientesWs = deteccoes.filter((d) => d.analisado.cliente);
  const pontasHeartbeat = deteccoes.filter((d) => d.aplicavelHeartbeat);

  return {
    resumo: {
      arquivos: arquivos.length,
      linhas: arquivos.reduce((s, a) => s + a.linhas, 0),
      conexoes: arquivos.reduce((s, a) => s + a.conexoes, 0),
      clientes: arquivos.filter((a) => a.cliente).length,
      servidores: arquivos.filter((a) => a.servidor).length,
      comReconexao: clientesWs.filter((d) => d.analisado.sinais.reconexao).length,
      semReconexao: clientesWs.filter((d) => !d.analisado.sinais.reconexao).length,
      comHeartbeat: pontasHeartbeat.filter((d) => d.analisado.sinais.heartbeat).length,
      semHeartbeat: pontasHeartbeat.filter((d) => !d.analisado.sinais.heartbeat).length,
      canais: canais.length,
      canaisPareados: canais.filter((c) => !c.orfao).length,
      canaisOrfaos: canais.filter((c) => c.orfao).length,
      ambosLados,
      achados: achados.length,
      alta, media, baixa, nota, faixa, rotuloSinal,
    },
    arquivos,
    canais,
    achados,
    backoff: simularBackoff(),
  };
}
