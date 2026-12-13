# Acervo inicial de músicas em domínio público: fontes e conferência

> **As harmonizações precisam de revisão humana por músico antes de qualquer uso.** Todas foram escritas neste projeto, de memória da
> melodia, com acordes básicos, sem consulta a site de cifras nem a partitura harmonizada. Nenhuma foi tocada nem conferida com
> gravação. A coluna "Harmonia" diz o quanto confiar em cada uma. Quatro arquivos têm só a letra (harmonização pendente).
>
> **Ligação com o app (13/12/2026):** entram na tela Música só as linhas com "sim" na coluna **No app** (25 músicas). O pacote do app
> (`web/src/acordes/js/acervo/dados.js`) é gerado destes arquivos por `node web/tools/gerar_acervo.mjs`: a fonte de verdade é esta
> pasta, e um teste recusa pacote desatualizado, música sem a marca "harmonização própria, a revisar" e acorde sem posição no violão.
> Para tirar ou pôr uma música, mude a coluna e rode o gerador. A regra 2 do `CLAUDE.md` do app só admite obra em domínio público ou
> tradicional com autoria e datas conferidas aqui; o critério abaixo ainda pede revisão jurídica.
>
> Nos `.cho`, o ano depois de "†" é o da morte do autor (o mesmo desta tabela), `{year}` é o ano da obra e `{x_versao}` é o autor
> da versão em português. O app mostra esses dados como estão.

Pesquisa feita em 13/12/2026.

## Critério
- Lei 9.610/98, art. 41: 70 anos contados de 1º de janeiro do ano seguinte à morte do último coautor. Em dezembro de 2026 isso exige
  todos os autores de letra e música mortos até 1955. Quem morreu em 1956 entra em 1º/1/2027; em 1957, em 1º/1/2028.
- Art. 45, II: obras de autor desconhecido (folclore). Art. 43: obra anônima, 70 anos da primeira publicação.
- Havendo coautor morto depois de 1955, ou dúvida de autoria, a música foi descartada.
- Datas de morte: Wikidata (propriedade P570), consultado em 13/12/2026. Letras: Wikisource sempre que existe.
- O domínio público vale para a **obra** (letra e melodia). Arranjos e gravações recentes têm proteção própria e não foram usados.

## Aprovadas com cifra (28)

Confiança DP = confiança de que a obra está em domínio público no Brasil. Harmonia = confiança na cifra escrita.

| Arquivo | Título | Autores (morte) | Prova | Letra | Confiança DP | Harmonia | No app |
|---|---|---|---|---|---|---|---|
| `o-abre-alas.cho` | Ó Abre Alas (1899) | Chiquinha Gonzaga (†28/2/1935), letra e música | [Wikidata Q465902](https://www.wikidata.org/wiki/Q465902); [Wikipédia](https://pt.wikipedia.org/wiki/Ó_Abre_Alas) | [Wikisource](https://pt.wikisource.org/wiki/Abre_alas) | alta | média (tom menor de memória) | sim |
| `luar-do-sertao.cho` | Luar do Sertão (1914) | letra: Catulo da Paixão Cearense (†10/5/1946); música: João Pernambuco (†16/10/1947). Autoria da melodia disputada entre os dois; ambos mortos antes de 1955 | [Q16337108](https://www.wikidata.org/wiki/Q16337108); [Q651189](https://www.wikidata.org/wiki/Q651189); [Wikipédia](https://pt.wikipedia.org/wiki/Luar_do_Sertão) | refrão citado na Wikipédia; 1ª estrofe de memória, **a conferir** com a [partitura do Musica Brasilis](https://musicabrasilis.org.br/media/cpc_luar_do_sertao.pdf) (PDF de imagem, não consegui ler) | alta | alta | não: a 1ª estrofe foi escrita de memória e falta conferir com a partitura |
| `hino-da-independencia.cho` | Hino da Independência (1822) | música: D. Pedro I (†24/9/1834); letra: Evaristo da Veiga (†12/5/1837) | [Q939](https://www.wikidata.org/wiki/Q939); [Q1790976](https://www.wikidata.org/wiki/Q1790976); [Wikipédia](https://pt.wikipedia.org/wiki/Hino_da_Independência_do_Brasil) | [Wikisource](https://pt.wikisource.org/wiki/Hino_da_Independência_do_Brasil) (versão compacta) | alta | média-baixa | sim |
| `hino-a-bandeira.cho` | Hino à Bandeira Nacional (1906) | música: Francisco Braga (†14/3/1945); letra: Olavo Bilac (†28/12/1918) | [Q322812](https://www.wikidata.org/wiki/Q322812); [Q982354](https://www.wikidata.org/wiki/Q982354) | [Wikisource](https://pt.wikisource.org/wiki/Hino_à_Bandeira_Nacional) | alta | média-baixa | sim |
| `fita-amarela.cho` | Fita Amarela (1932) | Noel Rosa (†4/5/1937), sem parceiro na lista de obras da Wikipédia. Há relato antigo de que o refrão viria de batucada anterior; não achei fonte que confirme nem coautor registrado | [Q281078](https://www.wikidata.org/wiki/Q281078); [Wikipédia, lista de composições](https://pt.wikipedia.org/wiki/Noel_Rosa) | [Wikisource](https://pt.wikisource.org/wiki/Fita_Amarela) | média-alta | média-alta | não: há relato não esclarecido de que o refrão vem de batucada anterior (dúvida de autoria) |
| `ultimo-desejo.cho` | Último Desejo (1937) | Noel Rosa (†1937), sem parceiro | idem | [Wikisource](https://pt.wikisource.org/wiki/Último_Desejo) | alta | média | sim |
| `palpite-infeliz.cho` | Palpite Infeliz (1935) | Noel Rosa (†1937), sem parceiro (não confundir com "Palpite", de 1931, com Eduardo Souto) | idem; [Wikipédia](https://pt.wikipedia.org/wiki/Palpite_Infeliz) | [Wikisource](https://pt.wikisource.org/wiki/Palpite_Infeliz) | alta | média | sim |
| `noite-feliz.cho` | Noite Feliz (Stille Nacht, 1818) | música: Franz Xaver Gruber (†7/6/1863); letra: Joseph Mohr (†4/12/1848); versão em português: Frei Pedro Sinzig (†8/12/1952), c. 1912 | [Q513185](https://www.wikidata.org/wiki/Q513185); [Q698084](https://www.wikidata.org/wiki/Q698084); [Q1666425](https://www.wikidata.org/wiki/Q1666425); [Wikipédia](https://pt.wikipedia.org/wiki/Noite_Feliz) | [Wikisource](https://pt.wikisource.org/wiki/Noite_Feliz) (só a 1ª versão; a página não nomeia o tradutor, a atribuição a Sinzig vem da Wikipédia) | média-alta | alta | sim |
| `ciranda-cirandinha.cho` | Ciranda, Cirandinha | tradicional | [Wikipédia](https://pt.wikipedia.org/wiki/Ciranda,_Cirandinha) ("letra inicial em domínio público") | [Wikisource](https://pt.wikisource.org/wiki/Ciranda_cirandinha) | alta | alta | sim |
| `atirei-o-pau-no-gato.cho` | Atirei o Pau no Gato | tradicional | [Wikisource, categoria Cantigas de roda](https://pt.wikisource.org/wiki/Categoria:Cantigas_de_roda) | [Wikisource](https://pt.wikisource.org/wiki/Atirei_o_pau_no_gato) | alta | alta | sim |
| `peixe-vivo.cho` | Peixe Vivo | tradicional | idem | [Wikisource](https://pt.wikisource.org/wiki/Peixe_vivo) | alta | alta | sim |
| `se-esta-rua-fosse-minha.cho` | Se Esta Rua Fosse Minha | tradicional | idem | [Wikisource](https://pt.wikisource.org/wiki/Se_esta_rua_fosse_minha) | alta | alta | sim |
| `o-cravo-e-a-rosa.cho` | O Cravo e a Rosa | tradicional | idem | [Wikisource](https://pt.wikisource.org/wiki/O_Cravo_e_a_Rosa) | alta | alta | sim |
| `marcha-soldado.cho` | Marcha Soldado | tradicional | idem | [Wikisource](https://pt.wikisource.org/wiki/Marcha_soldado) | alta | alta | sim |
| `terezinha-de-jesus.cho` | Terezinha de Jesus | tradicional | idem | [Wikisource](https://pt.wikisource.org/wiki/Terezinha_de_Jesus) | alta | média-alta | sim |
| `escravos-de-jo.cho` | Escravos de Jó | tradicional | [Wikipédia](https://pt.wikipedia.org/wiki/Escravos_de_Jó) | [Wikisource](https://pt.wikisource.org/wiki/Escravos_de_Jó) | alta | alta | sim |
| `sapo-cururu.cho` | Sapo Cururu | tradicional, coletada por Sílvio Romero (†18/6/1914) em "Cantos populares do Brasil" (1883) | [Q3307822](https://www.wikidata.org/wiki/Q3307822) | [Wikisource](https://pt.wikisource.org/wiki/O_Sapo_Cururu) | alta | média-alta (o texto de Romero difere do que se canta hoje) | sim |
| `pirulito-que-bate-bate.cho` | Pirulito Que Bate, Bate | tradicional | categoria Cantigas de roda | [Wikisource](https://pt.wikisource.org/wiki/Pirulito_Que_Bate_Bate) | alta | alta | sim |
| `capelinha-de-melao.cho` | Capelinha de Melão | tradicional (há gravações com adaptação de João de Barro, †2006: o texto usado é só o da quadra tradicional) | idem | [Wikisource](https://pt.wikisource.org/wiki/Capelinha_de_Melão) | média-alta | alta | não: há adaptação de João de Barro (†2006) em circulação; falta prova de que a quadra usada é só a tradicional |
| `samba-lele.cho` | Samba Lelê | tradicional | idem | [Wikisource](https://pt.wikisource.org/wiki/Samba_Lelê) | alta | alta | sim |
| `boi-da-cara-preta.cho` | Boi da Cara Preta | tradicional (acalanto) | idem | [Wikisource](https://pt.wikisource.org/wiki/Boi_da_cara_preta) | alta | alta | sim |
| `fui-no-tororo.cho` | Fui no Tororó | tradicional | idem | [Wikisource](https://pt.wikisource.org/wiki/Fui_no_tororó) | alta | média-alta | sim |
| `pai-francisco.cho` | Pai Francisco | tradicional | idem | [Wikisource](https://pt.wikisource.org/wiki/Pai_Francisco) | alta | média | sim |
| `a-barata-diz-que-tem.cho` | A Barata Diz que Tem | tradicional | idem | [Wikisource](https://pt.wikisource.org/wiki/A_Barata_diz_que_tem) | alta | alta | sim |
| `amazing-grace.cho` | Amazing Grace (1779) | letra: John Newton (†21/12/1807); melodia tradicional "New Britain" | [Q357301](https://www.wikidata.org/wiki/Q357301) | [Wikisource, Olney Hymns (1840), hino 41](https://en.wikisource.org/wiki/Olney_Hymns_(1840)/Book_1/Hymn_41) | alta | alta | sim |
| `auld-lang-syne.cho` | Auld Lang Syne (1788) | letra: Robert Burns (†21/7/1796); melodia tradicional escocesa | [Q81960](https://www.wikidata.org/wiki/Q81960) | [Wikisource, Poetical Works of Robert Burns](https://en.wikisource.org/wiki/The_Poetical_Works_of_Robert_Burns/Auld_Lang_Syne) | alta | alta | sim |
| `greensleeves.cho` | Greensleeves | tradicional inglesa, texto impresso em 1584 | [Wikisource](https://en.wikisource.org/wiki/Greensleeves) | [Wikisource, A Handful of Pleasant Delights](https://en.wikisource.org/wiki/A_Handful_of_Pleasant_Delights/A_new_Courtly_Sonet,_of_the_Lady_Greensleeues) (u/v e i/j modernizados) | alta | alta | sim |
| `la-cucaracha.cho` | La Cucaracha | tradicional ("canción folclórica tradicional", sem autor) | [Wikipedia ES](https://es.wikipedia.org/wiki/La_cucaracha) | idem, seção "Letra" (só o estribilho) | alta | alta | sim |

## Aprovadas só com a letra, harmonização pendente (4)

Estão em domínio público, mas não escrevi cifra: a melodia é longa ou modula, e de memória o risco de erro era alto demais.

| Arquivo | Título | Autores (morte) | Prova | Letra | Confiança DP | No app |
|---|---|---|---|---|---|---|
| `hino-nacional-brasileiro.cho` | Hino Nacional Brasileiro | música: Francisco Manuel da Silva (†18/12/1865); letra: Osório Duque-Estrada (†5/2/1927) | [Q504512](https://www.wikidata.org/wiki/Q504512); [Q1797260](https://www.wikidata.org/wiki/Q1797260) | [Wikisource](https://pt.wikisource.org/wiki/Hino_Nacional_Brasileiro) (pontuação e ortografia atual ajustadas) | alta | não: sem cifra |
| `hino-da-proclamacao-da-republica.cho` | Hino da Proclamação da República (1890) | música: Leopoldo Miguez (†1902); letra: Medeiros e Albuquerque (†9/6/1934) | [Q457734](https://www.wikidata.org/wiki/Q457734); [Q3893154](https://www.wikidata.org/wiki/Q3893154) | [Wikisource](https://pt.wikisource.org/wiki/Hino_da_Proclamação_da_República) | alta | não: sem cifra |
| `lua-branca.cho` | Lua Branca | música: Chiquinha Gonzaga (†1935), da burleta "Forrobodó" (1912); letra de autor desconhecido, impressa em 1929 (a peça tem libreto de outros autores, que não conferi; o texto usado é só o da canção de 1929) | [Q465902](https://www.wikidata.org/wiki/Q465902); [Choro Music](https://www.choromusic.com/catalogo/compositores/chiquinha-gonzaga/meaning-behind-the-song-titles.html); [Toda Matéria](https://www.todamateria.com.br/chiquinha-gonzaga/) | [Wikisource](https://pt.wikisource.org/wiki/Lua_branca) | média (autoria da letra apoiada em fontes secundárias, lidas só pelo resumo da busca) | não: sem cifra (e autoria da letra apoiada só em fonte secundária) |
| `tres-apitos.cho` | Três Apitos (1933) | Noel Rosa (†1937), sem parceiro | [Q281078](https://www.wikidata.org/wiki/Q281078); [Wikipédia](https://pt.wikipedia.org/wiki/Noel_Rosa) | [Wikisource](https://pt.wikisource.org/wiki/Três_Apitos) | alta | não: sem cifra |

Hino Nacional: a Lei 5.700/71 regula a execução (canto em Fá maior, em uníssono; arranjo vocal só o de Alberto Nepomuceno). Uma
cifra simplificada para estudo não é execução oficial, mas vale avisar na tela.

## Descartadas

| Título | Autores (morte) | Motivo | Prova |
|---|---|---|---|
| Cai, Cai, Balão | há uma marcha de 1933 de Assis Valente (†1958) com esse título e esse mote | a quadra de roda é tida como tradicional, mas não achei registro datado anterior a 1933; a de Assis Valente só entra em 1º/1/2029 | [Wikipédia](https://pt.wikipedia.org/wiki/Cai,_Cai,_Balão); [Q9633343](https://www.wikidata.org/wiki/Q9633343) |
| Mulher Rendeira | atribuída a Lampião (†1938); registrada no ECAD em nome de Zé do Norte (†2/10/1979) | protegida até 2049 pelo registro | [Wikipédia](https://pt.wikipedia.org/wiki/Mulher_Rendeira); [Q10395479](https://www.wikidata.org/wiki/Q10395479) |
| Tico-Tico no Fubá | música: Zequinha de Abreu (†22/1/1935); letras: Eurico Barreiros (data não encontrada) e Aloysio de Oliveira (†1995) | a melodia está em domínio público; as letras, não (ou não verificadas) | [Wikipédia](https://pt.wikipedia.org/wiki/Tico-Tico_no_Fubá); [Q9607703](https://www.wikidata.org/wiki/Q9607703) |
| Parabéns pra Você (letra brasileira) | Bertha Celeste Homem de Mello (†16/8/1999) | protegida até 2069 | [Q9655620](https://www.wikidata.org/wiki/Q9655620) |
| Cielito Lindo | Quirino Mendoza y Cortés (†9/11/1957) | entra em domínio público no Brasil só em 1º/1/2028 | [Q6095384](https://www.wikidata.org/wiki/Q6095384); [Wikipedia ES](https://es.wikipedia.org/wiki/Cielito_lindo) |
| Guantanamera | Joseíto Fernández (†11/10/1979); versos de José Martí (†1895) | música protegida até 2049 | [Q3079985](https://www.wikidata.org/wiki/Q3079985) |
| Scarborough Fair | tradicional | o texto livre achado (Cecil Sharp, 1916; Sharp †1924) pertence a outra melodia; a melodia hoje conhecida vem de coleta e arranjos do século XX, que não consegui verificar | [Wikisource](https://en.wikisource.org/wiki/One_Hundred_English_Folksongs/Scarborough_Fair) |
| Conversa de Botequim; Feitiço da Vila; Feitio de Oração | Noel Rosa e Vadico (†1962, data do pedido; a consulta ao Wikidata não achou o registro) | coautor morto depois de 1955 | [Wikipédia](https://pt.wikipedia.org/wiki/Noel_Rosa) |
| O Orvalho Vem Caindo | Noel Rosa e Kid Pepe (†15/9/1961) | coautor morto depois de 1955 | [Q10314312](https://www.wikidata.org/wiki/Q10314312) |
| Gosto que me Enrosco | Sinhô (†4/8/1930); autoria disputada por Heitor dos Prazeres (†1966) | dúvida de autoria | [Q7129006](https://www.wikidata.org/wiki/Q7129006); [Q16930117](https://www.wikidata.org/wiki/Q16930117) |
| A Sertaneja | música de Chiquinha Gonzaga; peça de Viriato Corrêa (†10/4/1967) | autoria da letra não verificada, provável autor morto depois de 1955 | [Q10391755](https://www.wikidata.org/wiki/Q10391755) |
| Noite Feliz, versão "Noite de paz, noite de amor" | tradutor não identificado | autoria da versão desconhecida para mim, não é folclore | [Wikisource](https://pt.wikisource.org/wiki/Noite_Feliz) |

## Em domínio público pelos autores, mas sem letra em fonte livre (ficaram de fora)

| Título | Autores (morte) | O que falta |
|---|---|---|
| Com que Roupa? (1929) | Noel Rosa (†1937), sem parceiro na lista da Wikipédia | letra não está no Wikisource |
| Jura (1928) | Sinhô (†1930) | letra não encontrada em fonte livre; autoria solo não conferida em fonte própria |
| Flor Amorosa | Joaquim Callado (†1880, não conferido) e Catulo da Paixão Cearense (†1946) | letra não encontrada; data de Callado não conferida |
| Ontem ao Luar | Pedro de Alcântara (†1929, não conferido) e Catulo (†1946) | idem |
| Casinha Pequenina | modinha anônima | letra não encontrada em fonte livre; autoria não conferida |
| Luar do Sertão, estrofes 2 em diante | Catulo (†1946) | só o refrão e a 1ª estrofe entraram |

## O que não foi verificado
- Nenhuma cantiga tem prova documental datada de sua antiguidade: a classificação "tradicional" vem do Wikisource (categoria Cantigas
  de roda, páginas sem autor) e da Wikipédia. Só Sapo Cururu tem coletor e livro (Sílvio Romero, 1883).
- Dicionário Cravo Albin, IMS e Biblioteca Nacional não foram consultados; as datas vêm do Wikidata e as autorias, da Wikipédia.
- As licenças {{PD-old-60-BR}} do Wikisource citam a regra antiga de 60 anos; a conta de 70 anos foi refeita aqui.
- Os textos do Wikisource das cantigas têm erros de digitação; os corrigidos estão anotados em cada arquivo.
- Eurico Barreiros, Luiz Peixoto, Carlos Bettencourt, Vadico, Callado e Pedro de Alcântara: datas não confirmadas nesta pesquisa.
