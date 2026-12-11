# Fontes e Licenças — SaibaTudo Reforma Tributária

> **Regra:** somente atos normativos oficiais (domínio público — Lei nº 9.610/1998, art. 8º, IV), repositórios oficiais sob licença aberta (MIT) e APIs governamentais de dados abertos entram no pacote assinado, no dataset e no modelo. Portais privados ou pagos nunca são raspados ou copiados.

| ID | Fonte | Órgão / Mantenedor | Licença | Uso | URL |
| :-- | :-- | :-- | :-- | :-- | :-- |
| `rfb-calculadora-mit` | Calculadora de Tributos RTC (Regime Regular & Simples Nacional — Portaria COTEC nº 342/2026) | Receita Federal do Brasil / Serpro | MIT | Dados oficiais (`CST`, `cClassTrib`, `Anexos LC 214`, `NCM`, `NBS`, `LC 116`, `Imposto Seletivo`, `Simples Nacional`, `DF-e`, `Fundamentação Legal`) e fórmulas de cálculo | https://github.com/ReceitaFederal/calculadora-rtc-regime-regular |
| `planalto-legislacao` | EC nº 132/2023, LC nº 214/2025 e LC nº 227/2026 | Presidência da República / Congresso Nacional | Domínio público (atos oficiais, Lei 9.610/98 art. 8º, IV) | Textos legais, regras de transição (2026–2033), Cashback, Split Payment, CG-IBS e ITCMD | https://www.planalto.gov.br/ccivil_03/leis/lcp/Lcp214.htm |
| `senado-dados-abertos` | Dados Abertos Legislativos do Senado Federal | Senado Federal | Dados abertos governamentais (LAI / domínio público) | Normas oficiais (LC 214/2025, LC 227/2026) e tramitação de matérias sobre IBS/CBS/IS | https://legis.senado.leg.br/dadosabertos/ |
| `camara-dados-abertos` | Dados Abertos da Câmara dos Deputados | Câmara dos Deputados | Dados abertos governamentais (LAI / domínio público) | Proposições em tramitação ligadas à Reforma Tributária | https://dadosabertos.camara.leg.br/ |
| `cgibs-site` | Legislação e notícias do Comitê Gestor do IBS | Comitê Gestor do IBS (CG-IBS) | Atos oficiais (domínio público); de notícias, só título, data e link | Resoluções, atos conjuntos, atos técnicos conjuntos RFB/CGIBS, portarias conjuntas e RSS de notícias (`pipeline/coleta_atos.py`) | https://www.cgibs.gov.br/legislacoes |
| `rfb-portal` | Publicações da Receita Federal sobre a Reforma Tributária do Consumo | Receita Federal do Brasil | CC BY-ND 3.0 (gov.br): título, data, descrição sem alteração e link | Busca oficial em RSS (`search_rss`), filtrada por termos da reforma | https://www.gov.br/receitafederal/pt-br |
| `portal-nfe` | Notas técnicas e informes técnicos do Portal Nacional da NF-e | ENCAT / Receita Federal do Brasil | Documentos técnicos oficiais: título, data, descrição e link | Notas técnicas e informes ligados à RTC (NF-e/NFC-e) | https://www.nfe.fazenda.gov.br/portal/ |
| `ibge-cnae` | API de Classificação Nacional de Atividades Econômicas (CNAE) | IBGE | Dados abertos governamentais | Seções e atividades econômicas (CNAE) | https://servicodados.ibge.gov.br/api/v2/cnae/ |
| `portal-tributos-cgibs` | Portal Nacional da Tributação sobre o Consumo & CG-IBS | Ministério da Fazenda / RFB / CG-IBS | Portal público oficial (link de referência) | Links diretos para simulador oficial, manuais e atos do CG-IBS | https://consumo.tributos.gov.br/ ; https://cgibs.gov.br/ |

## Coleta de atos oficiais (`pipeline/coleta_atos.py`)

- `robots.txt` de cada site é lido antes da coleta e respeitado (404 = sem restrição; 401/403 ou robots inalcançável sem cópia = não coleta).
- Uma requisição por página, 1,5 s entre requisições ao mesmo site, cache de 6 h (24 h para o robots); com a rede fora vale a última cópia ou os atos do pacote anterior. Nenhuma fonte derruba o build.
- Guarda-se só título, data, ementa/descrição oficial e link para o original; o texto integral fica no site do órgão.
- Tramitação: Câmara (`/api/v2/proposicoes/{id}`, situação atual) e Senado (`/dadosabertos/processo`, que substitui a pesquisa de matérias descontinuada).
- Testes offline com páginas reais recortadas: `pipeline/tests/test_coleta_atos.py` e `pipeline/tests/fixtures/`.
