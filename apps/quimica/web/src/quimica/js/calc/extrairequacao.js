import { dividirEspecies } from './balancear.js';
import { tentarFormula } from './formula.js';

export const RX_SETA = /\s*(?:<=>|<->|⇌|⇄|-->|->|→|⟶|⇒|=>|==|=)\s*/;
export const RX_SETA_DUPLA = /<=>|<->|⇌|⇄|↔/;

function ehEspecie(tok) {
  const t = tok.replace(/[.,;:!?]+$/, '');
  if (!t) return false;
  if (t === '+' || /^\d+$/.test(t)) return true;
  const partes = dividirEspecies(t);
  if (partes.length === 0) return false;
  return partes.every((p) => {
    const corpo = p.replace(/^\d+\s*/, '');
    return /^e(?:\^?[-−]|⁻)$/.test(corpo) || (!!corpo && /^[A-Z(\[]/.test(corpo) && tentarFormula(corpo) != null);
  });
}

/** Extrai uma equação explícita de uma frase. */
export function extrairEquacao(texto) {
  const original = String(texto ?? '');
  const m = RX_SETA.exec(original);
  if (!m) return null;
  const esq = original.slice(0, m.index).trim().split(/\s+/).filter(Boolean);
  const dir = original.slice(m.index + m[0].length).trim().split(/\s+/).filter(Boolean);
  const L = [];
  for (let i = esq.length - 1; i >= 0; i--) { if (ehEspecie(esq[i])) L.unshift(esq[i]); else break; }
  const R = [];
  for (let i = 0; i < dir.length; i++) { if (ehEspecie(dir[i])) R.push(dir[i].replace(/[.,;:!?]+$/, '')); else break; }
  while (L.length && L[L.length - 1] === '+') L.pop();
  while (R.length && R[R.length - 1] === '+') R.pop();
  if (!L.length || !R.length || L.every((t) => /^\d+$|^\+$/.test(t)) || R.every((t) => /^\d+$|^\+$/.test(t))) return null;
  return `${L.join(' ')} -> ${R.join(' ')}`;
}
