# ARA 451 · Antena

![Demonstração do ARA 451 Antena: rádio de mesa antigo de madeira com placa de latão, placa ON AIR acesa, a agulha do mostrador varrendo até a nota 36, os VU meters de sinal e chiado subindo e o boletim da estação listando os achados ANT001, ANT002, ANT011 e ANT009](assets/demo.gif)

<p align="center">
  <img src="assets/logo.svg" alt="Logotipo do ARA 451: torre de transmissão de rádio antigo com ondas saindo do topo, sobre mostrador creme em arco de madeira, com a placa 451" width="140">
</p>

## No ar, sem cair

Auditor de **WebSockets, SSE e eventos** que roda **só na sua máquina**:
nenhum código é enviado a serviço nenhum, não há rede, conta nem
telemetria, e o código auditado **nunca é executado**. Aponte para a
pasta do seu projeto e ele lê o código e as configurações locais
procurando os defeitos que fazem o tempo real cair em produção —
**sem reconexão**, reconexão **sem backoff exponencial, sem jitter ou
sem teto**, **sem heartbeat** (ou heartbeat sem timeout de pong),
**canais órfãos** (quem escuta sem ninguém emitir, e quem emite sem
ninguém escutar), **token na URL**, `ws://`/`http://` **sem TLS**,
`join` sem `leave`, conexão que **nunca fecha** e tentativas de
reconexão **ilimitadas**. No fim, uma **nota de sinal de 0 a 100**
(faixa A–F) e o boletim completo, com correção sugerida para cada
achado. Em TypeScript no Node 22+, com **zero dependências** e sem
etapa de build (tipos erasáveis, *type stripping* nativo).

Faz parte da família **4xx**: ferramentas de desenvolvimento locais e
privadas, uma especialidade por número.

![Print da interface: rádio de mesa antigo de madeira com placa de latão ARA 451 ANTENA, placa ON AIR vermelha acesa, mostrador creme com a agulha na nota 36 de 100 faixa E chiado forte, grade do alto-falante, VU meters de sinal e chiado e boletim em papel com os achados](assets/print.png)

## A estação de exemplo

O `demo` audita uma estação fictícia embutida (domínios `.invalid`,
token de mentira), com o bem-comportado e o chiado lado a lado:
chat socket.io exemplar, notificações em `ws://` com token na URL e
sem reconexão, SSE que reconecta sempre depois de 1 segundo, servidor
socket.io que entra numa sala e nunca sai, servidor SSE com batida e
uma configuração com tentativas infinitas. Os números são
determinísticos e travados em teste:

| Medida | Valor |
|---|---|
| Arquivos / linhas | 6 / 102 |
| Conexões detectadas | 5 (3 arquivos cliente, 2 servidor) |
| Clientes com reconexão | 2 de 3 |
| Pontas com heartbeat | 3 de 4 |
| Canais | 5 (3 pareados, 2 órfãos: `alertas` só escuta, `precos` só emite) |
| Achados | 13 (3 alta, 8 média, 2 baixa) |
| **Nota do sinal** | **36/100 · faixa E (chiado forte)** |
| Backoff de referência | 1000 → 2000 → 4000 → 8000 → 16000 → 30000 → 30000 → 30000 ms (total 121000 ms) |

A pasta [`exemplo/`](exemplo/) traz os mesmos seis arquivos, para o
`scan exemplo` reproduzir o demo (e sair com código 1, porque há
achados de severidade alta).

![Gráfico do ARA 451: mostrador creme com a agulha na nota 36, barras de achados por severidade e de canais pareados e órfãos, e a curva do backoff de referência dobrando até o teto de 30000 ms](assets/grafico.svg)

## Como rodar

Requer **Node ≥ 22.18** (para o *type stripping* nativo de
TypeScript). Sem `npm install`, sem build:

```sh
./bin/ara451 demo              # audita a estação de exemplo embutida
./bin/ara451 demo --json       # o mesmo, em JSON
./bin/ara451 scan <pasta>      # audita seu projeto (recursivo)
./bin/ara451 scan <arquivo>    # ou um arquivo só
./bin/ara451 scan <pasta> --json
./bin/ara451 serve             # interface web em http://127.0.0.1:4510
./bin/ara451 serve 8080        # outra porta, sempre só em 127.0.0.1
./bin/ara451 grafico           # imprime o SVG determinístico
./bin/ara451 help              # ajuda completa
```

Códigos de saída do `scan`: **0** sem achados de severidade alta,
**1** com achados de severidade alta (dá para usar como trava de CI),
**2** uso incorreto ou pasta ilegível.

Também há atalhos no `Makefile` (`make test`, `make demo`,
`make grafico`, `make serve`) e scripts no `package.json`.

## O que ele lê

A varredura é recursiva e lê texto de `.ts`, `.tsx`, `.js`, `.jsx`,
`.mjs`, `.cjs`, `.py`, `.go`, `.rb`, `.php`, `.java`, `.cs`, `.json`,
`.yaml`, `.yml`, `.toml` e `.env.example`, pulando `node_modules`,
`.git`, `dist`, `build`, `coverage`, `.next`, `.turbo`, `.cache`,
`vendor` e `__pycache__`, **sem seguir links simbólicos**. Tetos de
segurança: no máximo **2000 arquivos** de até **512 KB** cada;
arquivos maiores ou links são contados como ignorados no relatório.

Detecção de conexões: `new WebSocket(...)`, `new EventSource(...)`,
`io("...")` e `new Server(...)` do socket.io, `WebSocketServer` /
`websocket.Upgrader`, `websockets.connect(...)` (Python) e respostas
`text/event-stream` (servidor SSE). Canais são os nomes literais em
`subscribe`/`on`/`once`/`addEventListener` (lado que escuta) e
`emit`/`publish`/`broadcast`/`event: nome` (lado que emite),
descontados os eventos reservados (`connect`, `disconnect`, `ping`,
`pong`, `error`, …).

## As regras (ANT001–ANT019)

| Código | Severidade | O que acusa |
|---|---|---|
| ANT001 | alta | WebSocket sem TLS (`ws://` fora de localhost) |
| ANT002 | alta | Segredo na query string (`?token=`, `?api_key=`…) |
| ANT003 | média | Cliente WS/socket.io sem reconexão |
| ANT004 | média | Reconexão sem backoff exponencial (intervalo fixo) |
| ANT005 | baixa | Backoff sem jitter |
| ANT006 | média | Backoff sem teto |
| ANT007 | média | Sem heartbeat (ping/pong ou batida SSE) |
| ANT008 | baixa | Heartbeat sem timeout de pong |
| ANT009 | média | Canal órfão (escuta sem emissor / emite sem escuta) |
| ANT010 | média | Cliente sem limpeza (`close`/`disconnect`/`unsubscribe`) |
| ANT011 | alta | Reconexão ilimitada (`-1` / `Infinity`) |
| ANT012 | baixa | Intervalo de heartbeat fora de 5–60 s |
| ANT013 | média | `EventSource` sem tratamento de erro (`onerror`) |
| ANT014 | baixa | `join()` sem `leave()` correspondente |
| ANT017 | média | Heartbeat desativado na configuração (`0`/`false`) |
| ANT019 | média | `EventSource` sem TLS (`http://` fora de localhost) |

A **nota** começa em 100 e desconta **10 por achado alta, 4 por
média e 1 por baixa**, com piso zero: ≥90 A (sinal limpo), ≥75 B
(sinal firme), ≥60 C (chiado leve), ≥45 D (chiado), ≥30 E (chiado
forte), abaixo disso F (fora do ar).

Detalhe importante do ANT009: canal órfão só é **acusado** quando a
varredura enxerga os dois lados (alguém escuta e alguém emite).
Auditar só o cliente ou só o servidor tornaria todo canal "órfão";
nesse caso os órfãos são contados, mas não viram achado.

## Interface web e API

`./bin/ara451 serve` sobe um **rádio de mesa antigo** em
`http://127.0.0.1:4510` — gabinete de madeira em arco, placa de
latão, placa **ON AIR**, mostrador creme com a agulha na nota, VU
meters de sinal e chiado, grade do alto-falante, botões giratórios de
sintonia que filtram o boletim por severidade, roteiro para colar um
arquivo e auditar na hora e mesa de backoff para simular esperas.
Fontes do sistema, sem CDN, sem nada externo.

API JSON (tudo local, `Cache-Control: no-store`):

| Rota | Método | Resposta |
|---|---|---|
| `/` | GET | a interface do rádio (HTML) |
| `/api/saude` | GET | `{ok, servico, versao}` |
| `/api/demo` | GET | relatório da estação de exemplo |
| `/api/backoff?base=1000&teto=30000&tentativas=8` | GET | passos e total da simulação |
| `/api/analisar` | POST | relatório de `{arquivos: [{caminho, conteudo}]}` ou `{codigo, caminho?}` |

Erros seguem o contrato: **400** para JSON/parâmetros inválidos,
**404** para rota desconhecida e **405** para método errado (com
cabeçalho `Allow`). Corpo limitado a 2 MB, no máximo 200 arquivos de
256 KB por análise.

## Privacidade

- **100% local**: CLI e servidor não fazem nenhuma requisição de rede;
  o servidor escuta **somente em 127.0.0.1**.
- O código auditado é lido como texto e **nunca executado**, importado
  ou avaliado.
- Nada é gravado em disco pela ferramenta (o `grafico` só imprime o
  SVG; quem redireciona é você).
- Sem conta, sem telemetria, sem dependências para auditar além do
  próprio Node.

## Limitações honestas

- É **heurística textual determinística, não um parser AST**:
  comentários e strings contam como código (um `// TODO: reconectar`
  pode parecer reconexão), e nomes de canal dinâmicos
  (``emit(`chat:${id}`)``) escapam da detecção de órfãos.
- Sinais são procurados **por arquivo**: reconexão/heartbeat/limpeza
  implementados num módulo vizinho e importados podem não ser vistos,
  gerando falso positivo — confira o achado antes de "corrigir".
- Não conecta em servidor nenhum: não testa se o endpoint responde,
  se o certificado é válido ou se o heartbeat funciona de verdade.
  É auditoria de código e configuração, não monitoramento.
- A nota é um termômetro comparativo (mesmo código, mesma nota), não
  uma certificação: um projeto pode tirar A e ainda cair por motivos
  fora destas regras.

## Estrutura

```
bin/ara451            lançador (sh → node src/main.ts)
src/analise.ts        núcleo: detecção, regras ANT, nota, backoff
src/exemplo.ts        estação de exemplo embutida (determinística)
src/varredura.ts      coleta local com tetos, sem seguir links
src/grafico.ts        SVG determinístico 820×460
src/servidor.ts       rádio web + API JSON em 127.0.0.1:4510
src/main.ts           CLI demo/scan/serve/grafico/help
exemplo/              os 6 arquivos do demo, para scan reproduzir
tests/                24 testes com node --test
tools/gerar_assets.py gera print.png/demo.gif a partir do demo real
assets/               logo.svg, grafico.svg, print.png, demo.gif
```

## Testes

```sh
node --test tests/*.test.ts
```

24 testes cobrem os valores-âncora do exemplo (nota 36, 13 achados,
canais órfãos `alertas`/`precos`, backoff total 121000 ms), regras
isoladas, o contrato da API (200/400/404/405), a varredura (pula
`node_modules` e links, `scan exemplo` reproduz o demo) e o
`assets/grafico.svg` conferido **byte a byte** contra o gerado pelo
código. O CI (`.github/workflows/ci.yml`, Ubuntu 24.04 + Node 22)
roda testes, demo, scan do exemplo e a conferência do gráfico.

## Licença

MIT — veja [LICENSE](LICENSE). Copyright (c) 2026 allyxzs.
