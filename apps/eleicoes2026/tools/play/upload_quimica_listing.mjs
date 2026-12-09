#!/usr/bin/env node
// Envia a ficha completa da Google Play (5 idiomas), detalhes do app, ícone, feature graphic (5 idiomas)
// e 8 capturas de tela por idioma do SaibaTudo Química pela Google Play Developer API v3.
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { androidpublisher, auth } from '@googleapis/androidpublisher';

const RAIZ = resolve('C:/Users/franc/AndroidStudioProjects/SaibaTudo');
const KEY = resolve(RAIZ, 'secrets/play-service-account.json');
const STORE = resolve(RAIZ, 'apps/quimica/store/play');
const DOC = readFileSync(resolve(RAIZ, 'apps/quimica/docs/PLAY_STORE.md'), 'utf8');
const PACKAGE = 'net.saibatudo.quimica';

// Extrai os 5 blocos ``` ... ``` das descrições completas direto do PLAY_STORE.md (fonte única de verdade)
const blocos = [...DOC.matchAll(/```\r?\n([\s\S]*?)\r?\n```/g)].map((m) => m[1].trim());
if (blocos.length < 5) throw new Error(`Esperado >= 5 blocos de descrição em PLAY_STORE.md, encontrado ${blocos.length}`);

const LOCALES = [
  {
    lang: 'pt-BR',
    title: 'SaibaTudo Química',
    shortDescription: 'Elementos, compostos, cálculos e segurança química com fontes abertas.',
    fullDescription: blocos[0],
    feature: 'feature-graphic-1024x500.png',
    shotsDir: 'screenshots',
  },
  {
    lang: 'en-US',
    title: 'SaibaTudo Química',
    shortDescription: 'Elements, compounds, calculations and chemical safety from open sources.',
    fullDescription: blocos[1],
    feature: 'feature-graphic-1024x500-en.png',
    shotsDir: 'screenshots/en',
  },
  {
    lang: 'es-419',
    title: 'SaibaTudo Química',
    shortDescription: 'Elementos, compuestos, cálculos y seguridad química con fuentes abiertas.',
    fullDescription: blocos[2],
    feature: 'feature-graphic-1024x500-es.png',
    shotsDir: 'screenshots/es',
  },
  {
    lang: 'de-DE',
    title: 'SaibaTudo Química',
    shortDescription: 'Elemente, Verbindungen, Rechner und Chemiesicherheit aus offenen Quellen.',
    fullDescription: blocos[3],
    feature: 'feature-graphic-1024x500-de.png',
    shotsDir: 'screenshots/de',
  },
  {
    lang: 'fr-FR',
    title: 'SaibaTudo Química',
    shortDescription: 'Éléments, composés, calculs et sécurité chimique, sources ouvertes.',
    fullDescription: blocos[4],
    feature: 'feature-graphic-1024x500-fr.png',
    shotsDir: 'screenshots/fr',
  },
];

const ORDEM_SHOTS = [
  '02-resposta-massa-molar.png',
  '03-ia-nuvem-opcional.png',
  '06-composto-estrutura.png',
  '05-tabela-periodica.png',
  '04-seguranca-ghs.png',
  '07-calculadora-balanceamento.png',
  '01-inicio.png',
  '08-elemento-ferro.png',
];

const cliente = new auth.GoogleAuth({ keyFile: KEY, scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
const ap = androidpublisher({ version: 'v3', auth: cliente });

let editId;
try {
  ({ data: { id: editId } } = await ap.edits.insert({ packageName: PACKAGE }));
  console.log(`Edit criado: ${editId}`);

  // 1. Detalhes de contato / idioma padrão
  await ap.edits.details.update({
    packageName: PACKAGE,
    editId,
    requestBody: {
      defaultLanguage: 'pt-BR',
      contactEmail: 'saibatudo@saibatudo.net',
      contactWebsite: 'https://saibatudo.net/quimica/',
    },
  });
  console.log('Detalhes de contato atualizados.');

  // 2. Fichas, ícones, feature graphics e capturas nos 5 idiomas
  const iconPath = resolve(STORE, 'icon-512.png');
  for (const loc of LOCALES) {
    await ap.edits.listings.update({
      packageName: PACKAGE,
      editId,
      language: loc.lang,
      requestBody: {
        language: loc.lang,
        title: loc.title,
        shortDescription: loc.shortDescription,
        fullDescription: loc.fullDescription,
      },
    });
    console.log(`  [${loc.lang}] ficha textual OK (${loc.shortDescription.length}/80, ${loc.fullDescription.length}/4000)`);

    // Ícone 512x512
    await ap.edits.images.deleteall({ packageName: PACKAGE, editId, language: loc.lang, imageType: 'icon' }).catch(() => {});
    await ap.edits.images.upload({
      packageName: PACKAGE,
      editId,
      language: loc.lang,
      imageType: 'icon',
      media: { mimeType: 'image/png', body: createReadStream(iconPath) },
    });

    // Gráfico de recursos 1024x500
    const featPath = resolve(STORE, loc.feature);
    await ap.edits.images.deleteall({ packageName: PACKAGE, editId, language: loc.lang, imageType: 'featureGraphic' }).catch(() => {});
    await ap.edits.images.upload({
      packageName: PACKAGE,
      editId,
      language: loc.lang,
      imageType: 'featureGraphic',
      media: { mimeType: 'image/png', body: createReadStream(featPath) },
    });

    // 8 capturas de telefone (na ordem recomendada)
    await ap.edits.images.deleteall({ packageName: PACKAGE, editId, language: loc.lang, imageType: 'phoneScreenshots' }).catch(() => {});
    let count = 0;
    for (const nome of ORDEM_SHOTS) {
      const p = resolve(STORE, loc.shotsDir, nome);
      if (!existsSync(p)) continue;
      await ap.edits.images.upload({
        packageName: PACKAGE,
        editId,
        language: loc.lang,
        imageType: 'phoneScreenshots',
        media: { mimeType: 'image/png', body: createReadStream(p) },
      });
      count++;
    }
    console.log(`  [${loc.lang}] ícone + featureGraphic + ${count} capturas OK`);
  }

  await ap.edits.commit({ packageName: PACKAGE, editId });
  console.log('COMMIT OK! Ficha completa em 5 idiomas + imagens publicadas na Play Console.');
} catch (e) {
  if (editId) await ap.edits.delete({ packageName: PACKAGE, editId }).catch(() => {});
  console.error('ERRO:', e?.errors?.[0]?.message || e?.response?.data?.error?.message || e?.message || e);
  process.exit(1);
}
