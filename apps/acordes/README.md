# SaibaTudo Acordes

Diagramas de acordes para qualquer instrumento de cordas, em qualquer afinação: violão, ukulele, cavaquinho, bandolim, viola caipira,
baixo, banjo ou o que você afinar. Digite a afinação e a cifra e veja as posições, da mais confortável para a menos. O app também
diz que acorde é uma digitação, propõe afinações abertas sem passar da tensão das cordas e guarda os seus acordes mais usados.

As contas são feitas no aparelho: sem cadastro, sem anúncios, sem rastreamento. Só o Professor IA (opcional, por botão) envia afinação,
acordes e graus a `/acordes/api/explicar`; letra e áudio nunca saem do aparelho. Cinco idiomas (português, inglês, espanhol,
alemão e francês). Funciona offline depois da primeira visita.

**Estado:** no ar em saibatudo.net/acordes/ e em teste fechado na Play Store. Veja [`docs/PENDENCIAS.md`](docs/PENDENCIAS.md).

```bash
node --test "web/test/*.test.mjs"   # testes
node web/build.mjs                  # gera web/dist
node web/serve.mjs                  # http://localhost:4173/acordes/
```

- Como funciona (modelo de conforto, conta de tensão, notação): [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Decisões e histórico: [`docs/PROJECT_MEMORY.md`](docs/PROJECT_MEMORY.md)
- Guia para agentes de código: [`CLAUDE.md`](CLAUDE.md)

Código sob licença MIT (`LICENSE`). Fonte Poppins sob SIL Open Font License 1.1 (`brand/fonts/`).
