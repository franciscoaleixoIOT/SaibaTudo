#!/usr/bin/env node
// Atualiza SÓ a descrição completa da ficha da Google Play do SaibaTudo Reforma Tributária (5 idiomas), a partir dos
// blocos de apps/reforma-tributaria/docs/PLAY_STORE.md (fonte única). Título, descrição curta e imagens não mudam.
//   node tools/play/atualizar_descricao_reforma.mjs            # só confere (não altera nada)
//   node tools/play/atualizar_descricao_reforma.mjs --enviar   # grava e envia a alteração
// A chave da conta de serviço é lida de secrets/play-service-account.json (raiz, fora do Git) e nunca é impressa.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { androidpublisher, auth } from '@googleapis/androidpublisher';

const RAIZ = resolve(import.meta.dirname, '../../../..');
const KEY = resolve(RAIZ, 'secrets/play-service-account.json');
const PACKAGE = 'net.saibatudo.reformatributaria';
const ENVIAR = process.argv.includes('--enviar');
const IDIOMAS = ['pt-BR', 'en-US', 'es-419', 'de-DE', 'fr-FR'];

const doc = readFileSync(resolve(RAIZ, 'apps/reforma-tributaria/docs/PLAY_STORE.md'), 'utf8');
const blocos = [...doc.matchAll(/```\r?\n([\s\S]*?)\r?\n```/g)].map((m) => m[1].trim());
if (blocos.length < IDIOMAS.length) throw new Error(`esperados ${IDIOMAS.length} blocos de descrição, achei ${blocos.length}`);
IDIOMAS.forEach((lang, i) => {
  const t = blocos[i];
  if (t.length > 4000) throw new Error(`${lang}: descrição com ${t.length} caracteres (limite 4000)`);
  if (!t.includes('https://legis.senado.leg.br/dadosabertos/')) throw new Error(`${lang}: bloco sem o link corrigido do Senado`);
  if (/legis\.senado\.leg\.br(?!\/dadosabertos\/)/.test(t)) throw new Error(`${lang}: ainda há link do Senado sem /dadosabertos/`);
});
if (!existsSync(KEY)) throw new Error('chave da conta de serviço não encontrada em secrets/ (raiz)');

const cliente = androidpublisher({ version: 'v3', auth: new auth.GoogleAuth({ keyFile: KEY, scopes: ['https://www.googleapis.com/auth/androidpublisher'] }) });
const { data: edit } = await cliente.edits.insert({ packageName: PACKAGE });
const editId = edit.id;
let mudou = 0;
try {
  for (const [i, lang] of IDIOMAS.entries()) {
    let atual;
    try { ({ data: atual } = await cliente.edits.listings.get({ packageName: PACKAGE, editId, language: lang })); }
    catch (e) { console.log(`${lang}: ficha não existe na loja (${e.code ?? e.message}) — pulado`); continue; }
    const antes = atual.fullDescription ?? '';
    const quebrado = /legis\.senado\.leg\.br(?!\/dadosabertos\/)/.test(antes);
    const igual = antes.trim() === blocos[i];
    console.log(`${lang}: na loja ${antes.length} caracteres, link do Senado ${quebrado ? 'QUEBRADO' : 'ok'}; novo texto ${blocos[i].length} caracteres${igual ? ' (igual ao da loja)' : ''}`);
    if (igual) continue;
    mudou += 1;
    if (ENVIAR) await cliente.edits.listings.patch({ packageName: PACKAGE, editId, language: lang, requestBody: { fullDescription: blocos[i] } });
  }
  if (!ENVIAR || !mudou) {
    await cliente.edits.delete({ packageName: PACKAGE, editId });
    console.log(ENVIAR ? 'nada a alterar' : `conferência apenas: ${mudou} idioma(s) mudariam; nada foi alterado`);
  } else {
    try {
      await cliente.edits.commit({ packageName: PACKAGE, editId });
      console.log(`ENVIADO: ${mudou} idioma(s) atualizados e enviados para revisão`);
    } catch (e) {
      if (!/changesNotSentForReview/i.test(String(e.message))) throw e;
      await cliente.edits.commit({ packageName: PACKAGE, editId, changesNotSentForReview: true });
      console.log(`GRAVADO: ${mudou} idioma(s) atualizados, mas a Play exige enviar para revisão pelo Console (Visão geral da publicação)`);
    }
  }
} catch (e) {
  try { await cliente.edits.delete({ packageName: PACKAGE, editId }); } catch { /* edição já encerrada */ }
  console.error('ERRO:', e.code ?? '', String(e.message).slice(0, 400));
  process.exit(1);
}
