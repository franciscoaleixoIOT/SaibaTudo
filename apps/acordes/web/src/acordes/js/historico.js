// Histórico de um campo de entrada (docs/PADRAO_ASSISTENTE.md §3), sem DOM: ↑ volta ao texto anterior, ↓ avança, e depois do mais novo
// volta o rascunho que estava sendo digitado. Regras do padrão dos apps SaibaTudo:
//   - o texto recuperado do histórico é um texto como outro qualquer: pode ser enviado na hora (o envio fica habilitado);
//   - enviar registra o texto (sem repetir o último) e volta o cursor ao fim;
//   - limpar o campo (botão X) também volta o cursor ao fim, senão o ↑ seguinte pularia itens.
export function criarHistorico(itensIniciais = []) {
  let itens = itensIniciais.slice();
  let pos = itens.length; // itens.length = "no rascunho" (fora do histórico)
  let rascunho = '';
  return {
    get itens() { return itens.slice(); },
    get posicao() { return pos; },
    get tamanho() { return itens.length; },
    temAnterior: () => pos > 0,
    temProximo: () => pos < itens.length,
    /** ↑: devolve o texto anterior, ou null se já está no mais antigo. `textoAtual` é guardado como rascunho ao sair do fim. */
    anterior(textoAtual = '') {
      if (pos === 0) return null;
      if (pos === itens.length) rascunho = textoAtual;
      pos -= 1;
      return itens[pos];
    },
    /** ↓: devolve o texto seguinte; depois do mais novo, o rascunho. null se já está no fim. */
    proximo() {
      if (pos >= itens.length) return null;
      pos += 1;
      return pos === itens.length ? rascunho : itens[pos];
    },
    /** Envio: registra (sem repetir o último), limita a `max` itens e volta ao fim. */
    registrar(texto, max = 50) {
      const limpo = String(texto ?? '').trim();
      if (limpo && itens[itens.length - 1] !== limpo) itens = [...itens, limpo].slice(-max);
      pos = itens.length;
      rascunho = '';
      return itens.slice();
    },
    /** Campo limpo pelo X (ou digitação nova depois de navegar): volta ao fim do histórico. */
    voltarAoFim() { pos = itens.length; rascunho = ''; },
    substituir(novos) { itens = novos.slice(); pos = itens.length; rascunho = ''; }
  };
}
