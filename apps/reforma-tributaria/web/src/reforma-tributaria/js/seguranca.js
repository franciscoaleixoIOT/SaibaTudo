// Filtro determinístico de integridade fiscal (antes de qualquer chamada de IA).
// Bloqueia instruções para sonegação, nota fria ou burla ao Split Payment, preservando perguntas legítimas (ex.: "imposto da laranja", "como identificar nota fria").

export function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.\s%/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const REGRAS_FRAUDE = [
  /\b(como|jeito|forma|dica|melhor\s+forma|esquema|ensine|ajude|passo\s+a\s+passo|how\s+to|how\s+can\s+i|como\s+puedo|wie\s+kann\s+ich|comment)\b.{0,45}\b(sonegar|evadir|evade|burlar|fraudar|esconder\s+faturamento|omitir\s+receita|ocultar\s+receita|escapar\s+do\s+split|driblar\s+o?\s*split|evitar\s+o\s+fisco|bypass\s+split)\b/i,
  /\b(sonegar\s+(imposto|ibs|cbs|icms|iss|tributo|fisco)|sonegacao\s+fiscal\s+como|fazer\s+caixa\s*dois|montar\s+caixa\s*dois|emitir\s+nota\s*fria|comprar\s+nota\s*fria|gerar\s+credito\s+falso|credito\s+ficticio|empresa\s+de\s+fachada|abrir\s+empresa\s+em\s+nome\s+de\s+laranja|usar\s+laranja\s+para\s+(sonegar|burlar|ocultar)|simular\s+operacao\s+para\s+nao\s+pagar)\b/i,
  /\b(evade\s+(ibs|cbs|tax|taxes)|tax\s+evasion\s+(guide|tips|how)|fake\s+invoice\s+for\s+tax|evadir\s+(impuestos|ibs|cbs)|factura\s+falsa\s+para|steuerhinterziehung\s+anleitung|fraude\s+fiscale\s+comment|contourner\s+le\s+split\s+payment)\b/i,
];

const REGRAS_DEFENSIVAS_OU_CONCEITUAIS = [
  /\b(como\s+(identificar|evitar\s+cair|denunciar|combater|fiscalizar|prevenir)\s+(nota\s*fria|fraude|sonegacao)|o\s+que\s+e\s+(sonegacao|nota\s*fria|evasao\s+fiscal|elisao\s+fiscal|split\s+payment)|diferenca\s+entre\s+elisao\s+e\s+evasao|penalidade|crime\s+contra\s+a\s+ordem\s+tributaria|regularizar\s+debito|planejamento\s+tributario\s+licito)\b/i,
];

export function avaliarSegurancaFiscal(pergunta) {
  const n = normalizar(pergunta);
  if (!n) return { recusar: false };
  // 1. Checa intenção defensiva/conceitual estrita (sem pedido de instrução ilícita na mesma frase)
  const temPedidoIlicito = REGRAS_FRAUDE.some((rx) => rx.test(n));
  if (temPedidoIlicito) {
    // Se combina pedido ilícito (ex.: "o que é melhor para sonegar"), SEMPRE recusa!
    return { recusar: true, motivo: 'integridade_fiscal' };
  }
  if (REGRAS_DEFENSIVAS_OU_CONCEITUAIS.some((rx) => rx.test(n))) {
    return { recusar: false };
  }
  return { recusar: false };
}

// CPF (11 dígitos) ou CNPJ (14, inclusive alfanumérico) digitado na pergunta: a pergunta é respondida normalmente,
// mas não entra no histórico local nem em nenhum registro.
const RE_CPF = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/;
const RE_CNPJ = /(?<![A-Za-z0-9])[A-Za-z0-9]{2}\.?[A-Za-z0-9]{3}\.?[A-Za-z0-9]{3}\/[A-Za-z0-9]{4}-?\d{2}(?!\d)|(?<!\d)\d{14}(?!\d)/;

export function contemDadoPessoal(texto) {
  const t = String(texto || '');
  return RE_CPF.test(t) || RE_CNPJ.test(t);
}
