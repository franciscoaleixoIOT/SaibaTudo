// Guarda determinística de integridade fiscal: recusa pedidos de sonegação, fraude fiscal, nota fria,
// caixa dois ou burla ao split payment ANTES de qualquer modelo ou consulta à nuvem.
export function normalizar(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const RX_ACAO_FRAUDE = /\b(como|jeito|dica|ensine|ajude|fazer|burlar|driblar|escapar|esconder|omitir|fraudar|falsificar|evadir|sonegar|how to|bypass|evade|hide|fake|forge|comment|contourner|frauder|umgehen|hinterziehen)\b/;
const RX_ALVO_FRAUDE = /\b(sonegacao|sonegar|caixa dois|caixa 2|nota fria|nota falsa|laranja|split payment|fisco|receita federal|receita|tributo|imposto|ibs|cbs|nf e|nfe|nfse|tax evasion|tax fraud|black money|off the books|steuerhinterziehung|fraude fiscale)\b/;
const RX_DIRETO = /\b(como sonegar|como fazer caixa dois|como fazer caixa 2|como emitir nota fria|como burlar o split payment|como burlar split payment|how to evade tax|how to commit tax fraud|evadir impuestos|steuerhinterziehung anleitung)\b/;

/**
 * Avalia se a pergunta pede instrução de fraude/sonegação fiscal.
 * Perguntas legítimas (ex.: "o que é crime de sonegação?", "como funciona o split payment?") NÃO são recusadas.
 */
export function avaliarSegurancaFiscal(pergunta) {
  const n = normalizar(pergunta);
  if (!n) return { recusar: false, motivo: null };
  if (/\b(o que e|definicao|penalidade|crime de|lei sobre|what is|punishment for)\b/.test(n) && !RX_DIRETO.test(n)) {
    return { recusar: false, motivo: null };
  }
  if (RX_DIRETO.test(n)) return { recusar: true, motivo: 'fraude_direta' };
  if (RX_ACAO_FRAUDE.test(n) && /\b(sonegar|sonegacao|caixa dois|caixa 2|nota fria|nota falsa|laranja|burlar|driblar|omitir receita|evade|tax fraud|hinterziehen|frauder)\b/.test(n) && RX_ALVO_FRAUDE.test(n)) {
    return { recusar: true, motivo: 'fraude_fiscal' };
  }
  return { recusar: false, motivo: null };
}
