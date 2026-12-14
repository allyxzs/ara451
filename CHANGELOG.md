# Changelog — ARA 451 Antena

## 1.0.0 — 2026-12-14

Primeira transmissão.

- Auditoria estática local de WebSockets, SSE e socket.io a partir de
  código e configurações da própria máquina: reconexão, backoff
  exponencial, jitter, teto, heartbeat/ping-pong, canais órfãos,
  token na URL, `ws://`/`http://` sem TLS, `join` sem `leave`,
  conexão sem limpeza e tentativas ilimitadas (regras ANT001–ANT019).
- Nota de sinal 0–100 com faixa A–F e simulador de backoff
  (base × 2^tentativa com teto).
- CLI `bin/ara451` com `demo`, `scan`, `serve`, `grafico` e `help`,
  saída em texto ou `--json`, códigos de saída 0/1/2.
- Interface web em `127.0.0.1:4510`: rádio de mesa antigo com
  mostrador, VU meters, placa ON AIR, boletim filtrável, auditoria de
  código colado e mesa de backoff. API JSON com 200/400/404/405.
- Exemplo embutido determinístico (6 arquivos, 102 linhas) e pasta
  `exemplo/` idêntica para o `scan` reproduzir o demo.
- TypeScript com tipos erasáveis no Node 22+, zero dependências,
  sem etapa de build. Testes próprios com `node --test`.
