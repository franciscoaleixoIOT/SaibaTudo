#!/usr/bin/env node
// Gera os manifestos do PWA (um por idioma) a partir dos catálogos, para o nome e a descrição não divergirem do app.
//
//   node web/tools/gerar_manifestos.mjs          grava web/src/acordes/manifest[.<idioma>].webmanifest
//   node web/tools/gerar_manifestos.mjs --check  só confere (sai com 1 se algum arquivo estiver diferente); usado pelo teste de build
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IDIOMAS, IDIOMA_PADRAO, t } from '../src/acordes/js/i18n/index.js';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'acordes');
const icone = (arquivo, tamanho, purpose) => ({ src: `/acordes/brand/${arquivo}`, sizes: tamanho, type: arquivo.endsWith('.svg') ? 'image/svg+xml' : 'image/png', purpose });

export function manifesto(idioma) {
  const sufixo = idioma === IDIOMA_PADRAO ? '' : `&lang=${idioma}`;
  const atalho = (chave, rota) => ({
    name: t(`app.abas.${chave}`, undefined, idioma), short_name: t(`app.abas.${chave}`, undefined, idioma), url: `/acordes/${rota}?source=shortcut${sufixo}`,
    icons: [{ src: '/acordes/brand/pwa-acordes-192.png', sizes: '192x192', type: 'image/png' }]
  });
  return {
    id: '/acordes/',
    name: t('marca', undefined, idioma),
    short_name: t('app.abas.acordes', undefined, idioma),
    description: t('html.descricao', undefined, idioma),
    lang: idioma,
    dir: 'ltr',
    start_url: `/acordes/?source=pwa${sufixo}`,
    scope: '/acordes/',
    display: 'standalone',
    theme_color: '#0C2340',
    background_color: '#0C2340',
    categories: ['music', 'education', 'utilities'],
    icons: [
      icone('pwa-acordes-192.png', '192x192', 'any'), icone('pwa-acordes-512.png', '512x512', 'any'),
      icone('pwa-acordes-maskable-192.png', '192x192', 'maskable'), icone('pwa-acordes-maskable-512.png', '512x512', 'maskable'),
      icone('acordes-icon.svg', 'any', 'any')
    ],
    shortcuts: [atalho('progressao', 'progressao'), atalho('musica', 'musica'), atalho('afinacoes', 'afinacoes'), atalho('banco', 'banco')],
    // "Compartilhar" do celular → tela Música. O POST é atendido pelo service worker (sw.js), que guarda o texto no aparelho: nada vai ao servidor.
    share_target: { action: '/acordes/compartilhar', method: 'POST', enctype: 'multipart/form-data', params: { title: 'title', text: 'text', url: 'url' } }
  };
}

export const arquivoDoManifesto = (idioma) => join(SRC, idioma === IDIOMA_PADRAO ? 'manifest.webmanifest' : `manifest.${idioma}.webmanifest`);
export const textoDoManifesto = (idioma) => `${JSON.stringify(manifesto(idioma), null, 2)}\n`;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const conferir = process.argv.includes('--check');
  let diferentes = 0;
  for (const idioma of IDIOMAS) {
    const arq = arquivoDoManifesto(idioma);
    const novo = textoDoManifesto(idioma);
    const atual = existsSync(arq) ? readFileSync(arq, 'utf8').replace(/\r\n/g, '\n') : null;
    if (atual === novo) continue;
    diferentes++;
    if (conferir) console.error(`✖ ${arq} está diferente do catálogo`); else { writeFileSync(arq, novo); console.log(`✔ ${arq}`); }
  }
  if (conferir && diferentes) process.exit(1);
  if (!diferentes) console.log('✔ manifestos em dia com os catálogos');
}
