// Órgão que a resposta cita e que não está nem nos textos oficiais enviados nem na pergunta.
//
// Por que existe: em 25/12/2026 uma versão do modelo escreveu "a alíquota fixada pelo SUSEP" (é o Senado) e "Conselho Federal de IBS (CG-IBS)"
// (é o Comitê Gestor). Nenhum número errado, então nada barrava. A lista é fechada de propósito: sigla fora dela não é conferida.
const SIGLAS = /(?<![\p{L}\d-])(SUSEP|STF|STJ|TCU|TST|TSE|TJ|CVM|BACEN|BCB|COPOM|ANVISA|ANATEL|ANEEL|ANP|ANS|ANTT|ANAC|CARF|CONFAZ|INSS|BNDES|SEBRAE|IBGE|FGV|OAB|CFC|CRC|SERPRO|CADE|PGFN|AGU|CGU|INMETRO|PROCON|IBAMA|INCRA)(?![\p{L}\d-])/gu;
const NOMES = [
  /\b(?:banco central|central bank|zentralbank|banque centrale)\b/i,
  /\b(?:supremo tribunal|supreme court|tribunal supremo|oberste[rsn]? gerichtshof|cour supr[eê]me)\b/i,
  /\b(?:tribunal de contas|court of (?:auditors|accounts)|tribunal de cuentas|rechnungshof|cour des comptes)\b/i,
  /\b(?:conselho federal|federal council|consejo federal|bundesrat|conseil f[eé]d[eé]ral)\b/i,
];
// "Nome (CG-IBS)": o nome tem de ser o do Comitê Gestor, em qualquer dos cinco idiomas.
const RE_CGIBS = /([^.;:!?()\n*]{4,90})\*{0,2}\s*\(\*{0,2}CG-?IBS\b/giu;
const RE_COMITE = /comit|committee|komitee|ausschuss/i;

/** Primeiro órgão sem fonte (texto), ou null. `fonte` = textos oficiais + contexto + pergunta. */
export function orgaoSemFonte(resposta, fonte) {
  const r = String(resposta ?? '');
  const f = String(fonte ?? '');
  for (const [, sigla] of r.matchAll(SIGLAS)) if (!new RegExp(`(?<![\\p{L}\\d])${sigla}(?![\\p{L}\\d])`, 'iu').test(f)) return sigla;
  for (const re of NOMES) { const m = r.match(re); if (m && !re.test(f)) return m[0]; }
  for (const m of r.matchAll(RE_CGIBS)) if (!RE_COMITE.test(m[1])) return `${m[1].trim().slice(-60)} (CG-IBS)`;
  return null;
}
