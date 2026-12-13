#!/usr/bin/env node
// Gera o pacote de músicas em domínio público do app (web/src/acordes/js/acervo/dados.js) a partir de apps/acordes/acervo/.
//
//   node web/tools/gerar_acervo.mjs           regrava o pacote
//   node web/tools/gerar_acervo.mjs --check   só confere (sai com erro se estiver desatualizado)
//
// A fonte de verdade é a pasta acervo/: entram só os arquivos .cho que têm "sim" na coluna "No app" de acervo/FONTES.md, que é
// onde ficam a autoria, as datas e as provas de cada obra. Nada aqui busca na rede: o que o gerador lê são arquivos do repositório.
// O pacote é versionado junto com o código (o build da Vercel não precisa da pasta acervo/) e um teste confere que está em dia.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
export const PASTA_DO_ACERVO = resolve(aqui, '..', '..', 'acervo');
export const ARQUIVO_DO_PACOTE = resolve(aqui, '..', 'src', 'acordes', 'js', 'acervo', 'dados.js');
/** Marca que todo arquivo do acervo com cifra carrega: sem ela a música não entra. */
export const MARCA_DA_HARMONIA = 'harmonização própria, a revisar';
/** Sites de onde a letra pode ter sido conferida (o app só mostra o link; não chama nenhum). */
export const FONTES_DE_LETRA = Object.freeze({ 'pt.wikisource.org': 'Wikisource', 'en.wikisource.org': 'Wikisource', 'es.wikipedia.org': 'Wikipedia' });

const lerTexto = (arq) => readFileSync(arq, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n');

/** Linhas das tabelas de FONTES.md: [{ arquivo, noApp, motivo }], pela última coluna ("sim" ou "não: motivo"). */
export function selecaoDoAcervo(fontes = lerTexto(join(PASTA_DO_ACERVO, 'FONTES.md'))) {
  const saida = [];
  for (const linha of fontes.split('\n')) {
    const m = /^\| `([a-z0-9-]+\.cho)` \|.*\| (sim|não)(?:: ([^|]+?))? \|$/.exec(linha.trim());
    if (m) saida.push({ arquivo: m[1], noApp: m[2] === 'sim', motivo: m[3] ?? '' });
  }
  return saida;
}

const tradicional = (s) => !s || /^tradicional\b/i.test(s) || /autor(ia)? desconhecid/i.test(s);
const DIRETIVA = /^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i;

/** Lê um .cho do acervo: metadados do cabeçalho e o texto ChordPro só com a letra, os acordes e as marcas de refrão. */
export function lerCho(texto, arquivo) {
  const meta = { comentarios: [] };
  const corpo = [];
  let noCorpo = false;
  for (const linha of texto.split('\n')) {
    const d = DIRETIVA.exec(linha.trim());
    if (d) {
      const nome = d[1].toLowerCase();
      const valor = d[2] ?? '';
      if (['title', 'composer', 'lyricist', 'key', 'year', 'x_versao'].includes(nome)) { meta[nome] = valor; continue; }
      if (nome === 'comment' && !noCorpo) { meta.comentarios.push(valor); continue; }
    } else if (linha.trim()) noCorpo = true;
    if (noCorpo) corpo.push(linha.replace(/\s+$/, ''));
  }
  while (corpo.length && !corpo[corpo.length - 1]) corpo.pop();
  const falta = (o) => { throw new Error(`${arquivo}: ${o}`); };
  if (!meta.title) falta('sem {title}');
  if (!meta.key) falta('sem {key}');
  if (!meta.comentarios.includes(MARCA_DA_HARMONIA)) falta(`sem a marca "${MARCA_DA_HARMONIA}"`);
  if (!meta.comentarios.some((c) => c.startsWith('domínio público:'))) falta('sem o comentário "domínio público: ..."');
  if (!corpo.some((l) => /\[[A-G][^\]\s]*\]/.test(l))) falta('sem cifra');
  const endereco = meta.comentarios.map((c) => /^letra: (https:\/\/\S+)/.exec(c)?.[1]).find(Boolean);
  if (!endereco) falta('sem o comentário "letra: https://..." com a fonte da letra');
  const nomeDaFonte = FONTES_DE_LETRA[new URL(endereco).hostname];
  if (!nomeDaFonte) falta(`fonte de letra fora da lista: ${endereco}`);
  const musica = tradicional(meta.composer) ? null : meta.composer;
  const letra = tradicional(meta.lyricist) ? null : meta.lyricist;
  const versao = meta.x_versao || null;
  return {
    id: arquivo.replace(/\.cho$/, ''), titulo: meta.title, ano: meta.year ? Number(meta.year) : null, musica, letra, versao, tom: meta.key,
    origem: musica || letra || versao ? 'dominioPublico' : 'tradicional', fonte: { nome: nomeDaFonte, url: endereco }, texto: corpo.join('\n')
  };
}

/** As músicas que entram no app, em ordem alfabética de título. */
export function montarAcervo() {
  const fontes = selecaoDoAcervo();
  if (!fontes.length) throw new Error('acervo/FONTES.md: nenhuma linha com a coluna "No app"');
  return fontes.filter((f) => f.noApp).map((f) => lerCho(lerTexto(join(PASTA_DO_ACERVO, f.arquivo)), f.arquivo))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt', { sensitivity: 'base' }));
}

export function textoDoPacote(musicas = montarAcervo()) {
  return `// GERADO por web/tools/gerar_acervo.mjs a partir de apps/acordes/acervo/ (não edite: mude lá e rode o gerador).
// Músicas em domínio público ou tradicionais, com autoria e datas conferidas em acervo/FONTES.md. A cifra de cada uma foi escrita no
// projeto e ainda pede revisão de um músico. A tela Música carrega este arquivo só quando precisa (import dinâmico).
export const ACERVO = ${JSON.stringify(musicas, null, 1)};
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const novo = textoDoPacote();
  const atual = existsSync(ARQUIVO_DO_PACOTE) ? lerTexto(ARQUIVO_DO_PACOTE) : null;
  if (atual === novo) console.log('✔ pacote do acervo em dia');
  else if (process.argv.includes('--check')) { console.error(`✖ ${ARQUIVO_DO_PACOTE} está diferente de acervo/: rode node web/tools/gerar_acervo.mjs`); process.exit(1); } else {
    writeFileSync(ARQUIVO_DO_PACOTE, novo);
    console.log(`✔ ${ARQUIVO_DO_PACOTE} (${montarAcervo().length} músicas, ${(Buffer.byteLength(novo) / 1024).toFixed(1)} KB)`);
  }
}
