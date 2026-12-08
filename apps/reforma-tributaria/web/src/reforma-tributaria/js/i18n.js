// Catálogo multilíngue (pt-BR padrão + en, es, de, fr) do SaibaTudo Reforma Tributária.
export const IDIOMAS = ['pt-BR', 'en', 'es', 'de', 'fr'];

export const NOMES_IDIOMA = {
  'pt-BR': 'Português (BR)',
  en: 'English',
  es: 'Español',
  de: 'Deutsch',
  fr: 'Français',
};

const CAT = {
  'pt-BR': {
    titulo: 'SaibaTudo Reforma Tributária',
    subtitulo: 'Dados oficiais (EC 132/2023, LC 214/2025, LC 227/2026 e base MIT da Receita Federal) — independente e sem anúncios',
    aviso: 'Conteúdo informativo baseado em fontes oficiais. Não substitui orientação jurídica ou contábil.',
    abas: { assistente: 'Assistente', transicao: 'Transição 2026–2033', tabelas: 'NCM / cClassTrib / Anexos', simulador: 'Simulador IBS/CBS', novidades: 'Normas & Fontes' },
    placeholder: 'Pergunte sobre IBS, CBS, Cesta Básica, NCM (ex.: 1006), Cashback, Split Payment, Simples ou 2027…',
    perguntar: 'Consultar',
    explicarIa: 'Explicar com IA',
    explicandoIa: 'Gerando explicação com IA…',
    iaAviso: 'Explicação gerada por IA a partir dos trechos oficiais acima (pode conter imprecisões; confira a fonte legal).',
    iaIndisponivel: 'Serviço de explicação por IA indisponível no momento. Os dados oficiais locais continuam completos acima.',
    sugestoes: [
      'O que muda na Reforma Tributária em 2026 e 2027?',
      'Quais alimentos estão na Cesta Básica com alíquota zero?',
      'Como funciona o Cashback do IBS e da CBS?',
      'Como fica o Simples Nacional e o MEI?',
      'Simular IBS e CBS de R$ 10.000 em 2033',
      'O que faz o Comitê Gestor do IBS (LC 227/2026)?',
    ],
    sim: { valor: 'Valor da operação (R$)', ano: 'Ano da transição', reducao: 'Redução legal (%)', regime: 'Regime', regular: 'Regime Regular', simples: 'Simples Nacional', cbsRef: 'CBS referência (%)', ibsRef: 'IBS referência (%)', isPct: 'Imposto Seletivo (%)', calcular: 'Simular' },
    buscaTabela: 'Filtrar por código NCM, NBS, cClassTrib, CST ou palavra-chave (ex.: arroz, saúde, 200001)…',
    fontes: 'Fontes oficiais',
    recusaTitulo: 'Pedido fora do escopo (integridade fiscal)',
    recusaTexto: 'Este aplicativo é exclusivamente informativo e não fornece instruções para sonegação, omissão de receita, emissão de nota fria ou burla a mecanismos oficiais de arrecadação.',
    semResultado: 'Não encontrei correspondência exata nos dados locais. Tente buscar por um tema (IBS, CBS, Cashback, Split Payment, Simples Nacional), um código NCM/cClassTrib ou clique em "Explicar com IA".',
  },
  en: {
    titulo: 'SaibaTudo Brazil Tax Reform',
    subtitulo: 'Official Brazilian open data (EC 132/2023, LC 214/2025, LC 227/2026 & Receita Federal MIT database) — independent, ad-free',
    aviso: 'Informational only, grounded in official Brazilian sources. Not legal or accounting advice.',
    abas: { assistente: 'Assistant', transicao: 'Transition 2026–2033', tabelas: 'NCM / cClassTrib / Annexes', simulador: 'IBS/CBS Simulator', novidades: 'Laws & Sources' },
    placeholder: 'Ask about IBS, CBS, Basic Food Basket, NCM code (e.g. 1006), Cashback, Split Payment, Simples or 2027…',
    perguntar: 'Search',
    explicarIa: 'Explain with AI',
    explicandoIa: 'Generating AI explanation…',
    iaAviso: 'AI explanation grounded in the official excerpts above (may contain errors; always verify the legal source).',
    iaIndisponivel: 'AI explanation service is temporarily unavailable. Official local data remains fully available above.',
    sugestoes: [
      'What changes in 2026 and 2027?',
      'What is the zero-rate Basic Food Basket (Anexo I)?',
      'How does IBS/CBS Cashback work?',
      'How does Simples Nacional work under the reform?',
      'Simulate IBS and CBS for R$ 10,000 in 2033',
      'What is the IBS Management Committee (CG-IBS, LC 227/2026)?',
    ],
    sim: { valor: 'Transaction amount (BRL)', ano: 'Transition year', reducao: 'Legal reduction (%)', regime: 'Tax regime', regular: 'Regular Regime', simples: 'Simples Nacional', cbsRef: 'Reference CBS (%)', ibsRef: 'Reference IBS (%)', isPct: 'Selective Tax (%)', calcular: 'Simulate' },
    buscaTabela: 'Filter by NCM, NBS, cClassTrib, CST or keyword (original Portuguese official descriptions)…',
    fontes: 'Official sources',
    recusaTitulo: 'Request out of scope (tax compliance)',
    recusaTexto: 'This civic app is informational only and does not provide instructions for tax evasion, fraud, or bypassing official collection mechanisms.',
    semResultado: 'No exact local match found. Try a core topic (IBS, CBS, Cashback, Split Payment, Simples Nacional), an NCM/cClassTrib code, or click "Explain with AI".',
  },
  es: {
    titulo: 'SaibaTudo Reforma Tributaria (Brasil)',
    subtitulo: 'Datos oficiales (EC 132/2023, LC 214/2025, LC 227/2026 y base MIT de la Receita Federal) — independiente y sin anuncios',
    aviso: 'Contenido informativo basado en fuentes oficiales brasileñas. No sustituye asesoría jurídica ni contable.',
    abas: { assistente: 'Asistente', transicao: 'Transición 2026–2033', tabelas: 'NCM / cClassTrib / Anexos', simulador: 'Simulador IBS/CBS', novidades: 'Normas y Fuentes' },
    placeholder: 'Pregunte sobre IBS, CBS, Cesta Básica, código NCM (ej.: 1006), Cashback, Split Payment o 2027…',
    perguntar: 'Consultar',
    explicarIa: 'Explicar con IA',
    explicandoIa: 'Generando explicación con IA…',
    iaAviso: 'Explicación generada por IA a partir de los extractos oficiales (puede contener errores; verifique la norma).',
    iaIndisponivel: 'Servicio de IA no disponible en este momento. Los datos oficiales locales siguen disponibles arriba.',
    sugestoes: [
      '¿Qué cambia en la Reforma Tributaria en 2026 y 2027?',
      '¿Qué incluye la Cesta Básica con tasa cero?',
      '¿Cómo funciona el Cashback de IBS y CBS?',
      '¿Cómo queda el Simples Nacional?',
      'Simular IBS y CBS de R$ 10.000 en 2033',
      '¿Qué hace el Comité Gestor del IBS (LC 227/2026)?',
    ],
    sim: { valor: 'Valor de la operación (R$)', ano: 'Año de transición', reducao: 'Reducción legal (%)', regime: 'Régimen', regular: 'Régimen Regular', simples: 'Simples Nacional', cbsRef: 'CBS referencia (%)', ibsRef: 'IBS referencia (%)', isPct: 'Impuesto Selectivo (%)', calcular: 'Simular' },
    buscaTabela: 'Filtrar por NCM, NBS, cClassTrib, CST o palabra clave…',
    fontes: 'Fuentes oficiales',
    recusaTitulo: 'Solicitud fuera de alcance (integridad fiscal)',
    recusaTexto: 'Esta aplicación es solo informativa y no ofrece instrucciones para evasión fiscal, fraude ni elusión ilegal.',
    semResultado: 'No se encontró coincidencia exacta. Pruebe con IBS, CBS, Cashback, Split Payment, un código NCM o pulse "Explicar con IA".',
  },
  de: {
    titulo: 'SaibaTudo Steuerreform Brasilien',
    subtitulo: 'Amtliche Daten (EC 132/2023, LC 214/2025, LC 227/2026 & Receita-Federal-MIT-Datenbank) — unabhängig, werbefrei',
    aviso: 'Nur zu Informationszwecken auf Basis amtlicher brasilianischer Quellen. Keine Rechts- oder Steuerberatung.',
    abas: { assistente: 'Assistent', transicao: 'Übergang 2026–2033', tabelas: 'NCM / cClassTrib / Anhänge', simulador: 'IBS/CBS-Rechner', novidades: 'Gesetze & Quellen' },
    placeholder: 'Fragen Sie zu IBS, CBS, Grundnahrungsmitteln, NCM (z. B. 1006), Cashback, Split Payment oder 2027…',
    perguntar: 'Abfragen',
    explicarIa: 'Mit KI erklären',
    explicandoIa: 'KI-Erklärung wird erstellt…',
    iaAviso: 'KI-Erklärung auf Basis der obigen amtlichen Auszüge (kann Fehler enthalten; bitte Gesetzestext prüfen).',
    iaIndisponivel: 'KI-Erklärung derzeit nicht verfügbar. Alle amtlichen lokalen Daten stehen oben bereit.',
    sugestoes: [
      'Was ändert sich 2026 und 2027?',
      'Was gehört zum steuerfreien Grundwarenkorb (Anexo I)?',
      'Wie funktioniert das IBS/CBS-Cashback?',
      'Wie funktioniert Simples Nacional?',
      'IBS und CBS für R$ 10.000 im Jahr 2033 simulieren',
      'Was macht das IBS-Verwaltungskomitee (CG-IBS, LC 227/2026)?',
    ],
    sim: { valor: 'Betrag (BRL)', ano: 'Übergangsjahr', reducao: 'Gesetzliche Ermäßigung (%)', regime: 'Regime', regular: 'Regelbesteuerung', simples: 'Simples Nacional', cbsRef: 'CBS-Referenz (%)', ibsRef: 'IBS-Referenz (%)', isPct: 'Selektive Steuer (%)', calcular: 'Berechnen' },
    buscaTabela: 'Nach NCM, NBS, cClassTrib, CST oder Stichwort filtern…',
    fontes: 'Amtliche Quellen',
    recusaTitulo: 'Anfrage außerhalb des zulässigen Rahmens',
    recusaTexto: 'Diese Anwendung dient nur der Information und gibt keine Anleitungen zur Steuerhinterziehung oder Umgehung.',
    semResultado: 'Kein exakter Treffer gefunden. Versuchen Sie IBS, CBS, Cashback, Split Payment, einen NCM-Code oder "Mit KI erklären".',
  },
  fr: {
    titulo: 'SaibaTudo Réforme Fiscale (Brésil)',
    subtitulo: 'Données officielles (EC 132/2023, LC 214/2025, LC 227/2026 & base MIT Receita Federal) — indépendant, sans pub',
    aviso: 'Information civique issue de sources officielles brésiliennes. Ne remplace pas un conseil juridique ou comptable.',
    abas: { assistente: 'Assistant', transicao: 'Transition 2026–2033', tabelas: 'NCM / cClassTrib / Annexes', simulador: 'Simulateur IBS/CBS', novidades: 'Lois & Sources' },
    placeholder: 'Interrogez sur IBS, CBS, panier de base, code NCM (ex. 1006), Cashback, Split Payment ou 2027…',
    perguntar: 'Consulter',
    explicarIa: 'Expliquer avec IA',
    explicandoIa: 'Génération de l’explication IA…',
    iaAviso: 'Explication générée par IA à partir des extraits officiels ci-dessus (vérifiez toujours la norme officielle).',
    iaIndisponivel: 'Service IA momentanément indisponible. Les données officielles locales restent accessibles ci-dessus.',
    sugestoes: [
      'Qu’est-ce qui change en 2026 et 2027 ?',
      'Quels aliments sont à taux zéro (Panier de base, Anexo I) ?',
      'Comment fonctionne le Cashback IBS/CBS ?',
      'Quel impact sur le Simples Nacional ?',
      'Simuler IBS et CBS pour R$ 10 000 en 2033',
      'Quel est le rôle du Comité de gestion IBS (CG-IBS, LC 227/2026) ?',
    ],
    sim: { valor: 'Montant (BRL)', ano: 'Année de transition', reducao: 'Réduction légale (%)', regime: 'Régime', regular: 'Régime normal', simples: 'Simples Nacional', cbsRef: 'CBS référence (%)', ibsRef: 'IBS référence (%)', isPct: 'Taxe sélective (%)', calcular: 'Simuler' },
    buscaTabela: 'Filtrer par NCM, NBS, cClassTrib, CST ou mot-clé…',
    fontes: 'Sources officielles',
    recusaTitulo: 'Demande hors champ (conformité fiscale)',
    recusaTexto: 'Cette application est purement informative et ne fournit aucune méthode d’évasion ou de fraude fiscale.',
    semResultado: 'Aucune correspondance exacte. Essayez IBS, CBS, Cashback, Split Payment, un code NCM ou cliquez sur "Expliquer avec IA".',
  },
};

let atual = 'pt-BR';

export function idiomaAtual() { return atual; }

export function definirIdioma(cod) {
  if (IDIOMAS.includes(cod)) atual = cod;
  return atual;
}

export function catalogo(cod = atual) {
  return CAT[cod] || CAT['pt-BR'];
}

export function fmtMoeda(v, cod = atual) {
  const loc = cod === 'pt-BR' ? 'pt-BR' : cod === 'en' ? 'en-US' : cod === 'de' ? 'de-DE' : cod === 'fr' ? 'fr-FR' : 'es-ES';
  return new Intl.NumberFormat(loc, { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v) || 0);
}

export function fmtPct(v, cod = atual) {
  const loc = cod === 'pt-BR' ? 'pt-BR' : cod === 'en' ? 'en-US' : cod === 'de' ? 'de-DE' : cod === 'fr' ? 'fr-FR' : 'es-ES';
  return `${new Intl.NumberFormat(loc, { minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(Number(v) || 0)}%`;
}
