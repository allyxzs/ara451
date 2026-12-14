# Makefile do ARA 451 Antena — auditor local de WebSockets/SSE em TypeScript.
# Node 22+ com type stripping nativo: sem build, sem dependências.

.PHONY: build test demo grafico serve clean

build:
	./bin/ara451 --version

test:
	node --test tests/*.test.ts

demo:
	./bin/ara451 demo

grafico:
	./bin/ara451 grafico > assets/grafico.svg

serve:
	./bin/ara451 serve

clean:
	rm -rf node_modules dist
