# SaibaTudo Reforma Tributária — guia para agentes de código

App web/PWA (e futuro Android) cívico, **independente, sem anúncios e multilíngue (`pt-BR` padrão + `en`, `es`, `de`, `fr`)** sobre a **Reforma Tributária do Consumo no Brasil** (EC 132/2023, LC 214/2025, LC 227/2026 / CG-IBS, CBS, IBS, Imposto Seletivo, Cashback, Split Payment, Simples Nacional e DF-e).

## Regras que não se negociam
1. **Só fontes oficiais e abertas.** Base oficial MIT da Receita Federal (`github.com/ReceitaFederal/calculadora-rtc-*`, Portaria COTEC 342/2026), legislação oficial (EC 132/2023, LC 214/2025, LC 227/2026 — domínio público), APIs oficiais do Senado Federal, Câmara dos Deputados e IBGE. Portais pagos/privados nunca são raspados ou copiados.
2. **Os dados e o motor determinístico respondem; a IA explica.** Alíquotas, tabelas `CST`/`cClassTrib`/`NCM`/`NBS`, anexos da LC 214/2025, cronograma 2026–2033 e simulações vêm do pacote assinado ECDSA (`data/reforma-tributaria/`). O `/reforma-tributaria/api/ask` gera explicações ancoradas nos trechos oficiais e o verificador do servidor (`api/_lib/fidelidade.js`) rejeita (`422`) qualquer resposta que invente artigo, alíquota, ano ou fonte.
3. **Não é consultoria jurídica/contábil + recusa de fraude fiscal.** Pedidos de sonegação, nota fria, omissão de receita ou burla ao split payment são recusados por regras locais (`seguranca.js`) antes de tocar qualquer modelo.
4. **Fases anuais da transição (2026–2033).** O cronograma usa a data atual (`hoje`) + `regras.json` para informar corretamente o que está vigente no ano corrente.
5. **Privacidade (LGPD).** Sem rastreadores, sem anúncios; perguntas com CPF/CNPJ/dados fiscais privados nunca entram em logs ou captura de melhoria. Segredos nunca no Git.
