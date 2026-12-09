#!/usr/bin/env node
// Publica ficha completa (detalhes, textos localizados, ícone 512px, feature graphics 1024x500, capturas de tela)
// e, quando disponível e ainda não enviado, faz upload do .aab assinado para a trilha alpha (draft/completed)
// pela Google Play Developer API v3.
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { androidpublisher, auth } from '@googleapis/androidpublisher';

const ROOT = resolve('C:/Users/franc/AndroidStudioProjects/SaibaTudo');
const ACHA_ROOT = resolve('C:/Users/franc/AndroidStudioProjects/SaibaTudoAchaVagaIA');
const KEY = resolve(ROOT, 'secrets/play-service-account.json');

function lerBlocos(mdPath) {
  const txt = readFileSync(mdPath, 'utf8');
  return [...txt.matchAll(/```\r?\n([\s\S]*?)\r?\n```/g)].map((m) => m[1].trim());
}

const rtBlocos = lerBlocos(join(ROOT, 'apps/reforma-tributaria/docs/PLAY_STORE.md'));
const acBlocos = lerBlocos(join(ACHA_ROOT, 'docs/PLAY_STORE.md'));
const llBlocos = lerBlocos(join(ROOT, 'apps/llms/docs/PLAY_STORE.md'));

const CONFIGS = {
  reforma: {
    packageName: 'net.saibatudo.reformatributaria',
    defaultLanguage: 'pt-BR',
    contactEmail: 'saibatudo@saibatudo.net',
    contactWebsite: 'https://saibatudo.net/reforma-tributaria/',
    aab: join(ROOT, 'apps/reforma-tributaria/android/app/build/outputs/bundle/release/app-release.aab'),
    releaseName: '1.0.0',
    releaseNotes: [
      { language: 'pt-BR', text: 'Versão 1.0.0: simulador IBS/CBS/IS (2026-2033) com Cashback CadÚnico, Simples Híbrido, créditos B2B, tabelas oficiais RFB MIT (CST, cClassTrib, 15 Anexos, NCM, NBS, IS), 5 idiomas e IA verificada.' },
      { language: 'en-US', text: 'Version 1.0.0: deterministic 2026-2033 IBS/CBS/IS simulator, official Receita Federal MIT tables (CST, cClassTrib, 15 LC 214 Annexes, NCM, NBS, IS), 5 languages, offline cache, and verified AI.' },
      { language: 'es-419', text: 'Versión 1.0.0: simulador IBS/CBS/IS (2026-2033), tablas oficiales RFB MIT (CST, cClassTrib, 15 Anexos, NCM, NBS, IS), 5 idiomas y modo sin conexión.' },
      { language: 'de-DE', text: 'Version 1.0.0: IBS/CBS/IS-Simulator (2026-2033), amtliche RFB-Tabellen (CST, cClassTrib, 15 Anhänge, NCM, NBS, IS), 5 Sprachen und Offline-Modus.' },
      { language: 'fr-FR', text: 'Version 1.0.0 : simulateur IBS/CBS/IS (2026-2033), tables officielles RFB MIT (CST, cClassTrib, 15 Annexes, NCM, NBS, IS), 5 langues et mode hors ligne.' },
    ],
    storeDir: join(ROOT, 'apps/reforma-tributaria/store/play'),
    locales: [
      { lang: 'pt-BR', title: 'SaibaTudo Reforma Tributária', shortDescription: 'Simulador IBS/CBS/IS (2026–2033) e tabelas oficiais NCM/cClassTrib da Reforma.', fullDescription: rtBlocos[0], feature: 'feature-graphic-1024x500.png' },
      { lang: 'en-US', title: 'SaibaTudo Reforma Tributária', shortDescription: 'Brazil Tax Reform simulator (IBS/CBS/IS 2026–2033) & official NCM/cClassTrib.', fullDescription: rtBlocos[1], feature: 'feature-graphic-1024x500-en.png' },
      { lang: 'es-419', title: 'SaibaTudo Reforma Tributária', shortDescription: 'Simulador IBS/CBS/IS (2026–2033) y tablas oficiales de la Reforma en Brasil.', fullDescription: rtBlocos[2], feature: 'feature-graphic-1024x500-es.png' },
      { lang: 'de-DE', title: 'SaibaTudo Reforma Tributária', shortDescription: 'IBS/CBS/IS-Rechner (2026–2033) & amtliche Tabellen der Steuerreform Brasilien.', fullDescription: rtBlocos[3], feature: 'feature-graphic-1024x500-de.png' },
      { lang: 'fr-FR', title: 'SaibaTudo Reforma Tributária', shortDescription: 'Simulateur IBS/CBS/IS (2026–2033) et tables officielles Réforme fiscale Brésil.', fullDescription: rtBlocos[4], feature: 'feature-graphic-1024x500-fr.png' },
    ],
  },
  achavagaai: {
    packageName: 'com.achavagaia',
    defaultLanguage: 'pt-BR',
    contactEmail: 'contato@achavagaai.com',
    contactWebsite: 'https://achavagaai.com',
    aab: join(ACHA_ROOT, 'app/build/outputs/bundle/release/app-release.aab'),
    releaseName: '0.3.0',
    releaseNotes: [
      { language: 'pt-BR', text: 'Versão 0.3.0: editor e importador local de currículo (.docx, .zip e JSON), exportação em PDF, análise offline de aderência ATS e biblioteca local de prompts mascarados. Sem internet, sem cadastro e sem anúncios.' },
    ],
    storeDir: join(ACHA_ROOT, 'store/play'),
    locales: [
      { lang: 'pt-BR', title: 'AchaVagaAI', shortDescription: 'Currículo ATS 100% offline, importação .docx/ZIP, PDF e prompts privados.', fullDescription: acBlocos[0], feature: 'feature-graphic-1024x500.png' },
    ],
  },
  llms: {
    packageName: 'net.saibatudo.llms',
    defaultLanguage: 'pt-BR',
    contactEmail: 'saibatudo@saibatudo.net',
    contactWebsite: 'https://saibatudo.net/llms/',
    aab: join(ROOT, 'apps/llms/android/app/build/outputs/bundle/release/app-release.aab'),
    releaseName: '1.0.0',
    releaseNotes: [
      { language: 'pt-BR', text: 'Versão 1.0.0: explorador 3D interativo com 100 mil vetores GloVe 6B, aritmética vetorial, 6 lições originais sobre LLMs, 6 idiomas, tema claro/escuro e uso offline.' },
      { language: 'en-US', text: 'Version 1.0.0: interactive 3D explorer with 100k Stanford GloVe 6B word vectors, vector arithmetic, 6 original LLM lessons, 6 languages, light/dark theme, and offline support.' },
      { language: 'es-419', text: 'Versión 1.0.0: explorador 3D interactivo con 100 000 vectores GloVe 6B, aritmética vectorial, 6 lecciones originales sobre LLMs, 6 idiomas y uso sin conexión.' },
      { language: 'de-DE', text: 'Version 1.0.0: interaktiver 3D-Explorer mit 100.000 GloVe-6B-Vektoren, Vektorarithmetik, 6 LLM-Lektionen, 6 Sprachen und Offline-Modus.' },
      { language: 'fr-FR', text: 'Version 1.0.0 : explorateur 3D interactif avec 100 000 vecteurs GloVe 6B, arithmétique vectorielle, 6 leçons LLM originales, 6 langues et mode hors ligne.' },
      { language: 'zh-CN', text: '1.0.0 首发版：10 万斯坦福 GloVe 6B 词向量三维交互图、向量运算、6 节原创 LLM 课程、6 种语言、浅色/深色主题与离线使用。' },
    ],
    storeDir: join(ROOT, 'apps/llms/store/play'),
    locales: [
      { lang: 'pt-BR', title: 'SaibaTudo LLMs', shortDescription: 'Entenda modelos de linguagem em 3D: 100 mil vetores GloVe, lições e offline.', fullDescription: llBlocos[0], feature: 'feature-graphic-1024x500.png' },
      { lang: 'en-US', title: 'SaibaTudo LLMs', shortDescription: 'Explore how LLMs work in 3D: 100k GloVe vectors, lessons & offline mode.', fullDescription: llBlocos[1], feature: 'feature-graphic-1024x500-en.png' },
      { lang: 'es-419', title: 'SaibaTudo LLMs', shortDescription: 'Entiende cómo funcionan los LLMs en 3D: 100 mil vectores GloVe y lecciones.', fullDescription: llBlocos[2], feature: 'feature-graphic-1024x500-es.png' },
      { lang: 'de-DE', title: 'SaibaTudo LLMs', shortDescription: 'Sprachmodelle in 3D verstehen: 100.000 GloVe-Vektoren, Lektionen & offline.', fullDescription: llBlocos[3], feature: 'feature-graphic-1024x500-de.png' },
      { lang: 'fr-FR', title: 'SaibaTudo LLMs', shortDescription: 'Comprendre les LLM en 3D : 100 000 vecteurs GloVe, leçons et hors ligne.', fullDescription: llBlocos[4], feature: 'feature-graphic-1024x500-fr.png' },
      { lang: 'zh-CN', title: 'SaibaTudo LLMs', shortDescription: '用三维交互图理解大语言模型：10万 GloVe 词向量、六节课程与离线使用。', fullDescription: llBlocos[5], feature: 'feature-graphic-1024x500-zh.png' },
    ],
  },
};

const alvo = process.argv[2];
if (!alvo || !CONFIGS[alvo]) {
  console.error(`Uso: node upload_app_play.mjs <reforma|achavagaai|llms>`);
  process.exit(1);
}
const cfg = CONFIGS[alvo];
const skipBundle = process.argv.includes('--no-bundle');

const cliente = new auth.GoogleAuth({ keyFile: KEY, scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
const ap = androidpublisher({ version: 'v3', auth: cliente });

async function comRetry(fn, desc = 'op') {
  for (let i = 1; i <= 3; i++) {
    try {
      return await fn();
    } catch (e) {
      const msg = e?.response?.data?.error?.message || e?.message || String(e);
      if (i === 3 || (e?.code >= 400 && e?.code < 500 && !/ECONNRESET|ETIMEDOUT/i.test(msg))) throw e;
      console.log(`  [retry ${i}/3] ${desc}: ${msg.slice(0, 90)}`);
      await new Promise((r) => setTimeout(r, i * 2500));
    }
  }
}

let editId;
try {
  ({ data: { id: editId } } = await ap.edits.insert({ packageName: cfg.packageName }));
  console.log(`[${cfg.packageName}] Edit criado: ${editId}`);

  // 1. Detalhes de contato / idioma padrão
  await ap.edits.details.update({
    packageName: cfg.packageName,
    editId,
    requestBody: {
      defaultLanguage: cfg.defaultLanguage,
      contactEmail: cfg.contactEmail,
      contactWebsite: cfg.contactWebsite,
    },
  });
  console.log(`  Detalhes atualizados (${cfg.contactEmail} · ${cfg.contactWebsite})`);

  // 2. Textos, ícones, feature graphics e capturas por idioma
  const iconPath = join(cfg.storeDir, 'icon-512.png');
  const shotsDir = join(cfg.storeDir, 'screenshots');
  const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((f) => f.endsWith('.png')).sort() : [];

  for (const loc of cfg.locales) {
    await comRetry(() => ap.edits.listings.update({
      packageName: cfg.packageName,
      editId,
      language: loc.lang,
      requestBody: {
        title: loc.title,
        shortDescription: loc.shortDescription,
        fullDescription: loc.fullDescription,
      },
    }), `listing ${loc.lang}`);
    if (existsSync(iconPath)) {
      await comRetry(() => ap.edits.images.upload({
        packageName: cfg.packageName,
        editId,
        language: loc.lang,
        imageType: 'icon',
        media: { mimeType: 'image/png', body: createReadStream(iconPath) },
      }), `icon ${loc.lang}`);
    }
    const featPath = join(cfg.storeDir, loc.feature);
    if (existsSync(featPath)) {
      await comRetry(() => ap.edits.images.upload({
        packageName: cfg.packageName,
        editId,
        language: loc.lang,
        imageType: 'featureGraphic',
        media: { mimeType: 'image/png', body: createReadStream(featPath) },
      }), `feature ${loc.lang}`);
    }
    if (shots.length) {
      await ap.edits.images.deleteall({ packageName: cfg.packageName, editId, language: loc.lang, imageType: 'phoneScreenshots' }).catch(() => {});
      for (const s of shots.slice(0, 8)) {
        await comRetry(() => ap.edits.images.upload({
          packageName: cfg.packageName,
          editId,
          language: loc.lang,
          imageType: 'phoneScreenshots',
          media: { mimeType: 'image/png', body: createReadStream(join(shotsDir, s)) },
        }), `shot ${loc.lang}/${s}`);
      }
    }
    console.log(`  Locale ${loc.lang}: ficha + ícone + feature + ${shots.length} capturas OK`);
  }

  // 3. Bundle .aab assinado → trilha alpha (tenta completed, cai para draft em app novo)
  let bundleInfo = 'sem bundle';
  if (!skipBundle && existsSync(cfg.aab)) {
    console.log(`  Enviando AAB ${cfg.aab} (${(statSync(cfg.aab).size / 1e6).toFixed(2)} MB)...`);
    try {
      const { data: bundle } = await comRetry(() => ap.edits.bundles.upload({
        packageName: cfg.packageName,
        editId,
        media: { mimeType: 'application/octet-stream', body: createReadStream(cfg.aab) },
      }), 'bundle upload');
      bundleInfo = `versionCode=${bundle.versionCode}`;
      console.log(`  AAB aceito: versionCode ${bundle.versionCode}`);

      const setTrack = (st) => comRetry(() => ap.edits.tracks.update({
        packageName: cfg.packageName,
        editId,
        track: 'alpha',
        requestBody: {
          track: 'alpha',
          releases: [{ name: cfg.releaseName, versionCodes: [String(bundle.versionCode)], status: st, releaseNotes: cfg.releaseNotes }],
        },
      }), `track ${st}`);

      await setTrack('completed');
      try {
        await comRetry(() => ap.edits.commit({ packageName: cfg.packageName, editId }), 'commit completed');
        console.log(`COMMIT OK! [${cfg.packageName}] (${bundleInfo}) [alpha: completed]`);
        process.exit(0);
      } catch (cErr) {
        const cMsg = cErr?.response?.data?.error?.message || cErr?.message || String(cErr);
        if (/draft app|status draft/i.test(cMsg)) {
          console.log(`  App em rascunho no Console — mudando trilha alpha para status=draft e confirmando...`);
          await setTrack('draft');
          await comRetry(() => ap.edits.commit({ packageName: cfg.packageName, editId }), 'commit draft');
          console.log(`COMMIT OK! [${cfg.packageName}] (${bundleInfo}) [alpha: draft]`);
          process.exit(0);
        }
        throw cErr;
      }
    } catch (bErr) {
      const bMsg = bErr?.response?.data?.error?.message || bErr?.message || String(bErr);
      console.log(`  AVISO bundle (${cfg.packageName}): ${bMsg} — mantendo commit da ficha/artes!`);
      bundleInfo = `bundle_pendente (${bMsg.slice(0, 80)})`;
    }
  }

  await comRetry(() => ap.edits.commit({ packageName: cfg.packageName, editId }), 'commit');
  console.log(`COMMIT OK! [${cfg.packageName}] (${bundleInfo})`);
} catch (e) {
  console.error(`ERRO [${cfg.packageName}]:`, e?.response?.data?.error?.message || e?.message || e);
  if (editId) await ap.edits.delete({ packageName: cfg.packageName, editId }).catch(() => {});
  process.exit(1);
}
