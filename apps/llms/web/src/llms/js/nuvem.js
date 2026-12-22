// IA na nuvem (opcional, OPT-IN): só EXPLICA conceitos e o que o gráfico mostra; nunca fornece números (os números do gráfico vão no contexto,
// calculados aqui). Consentimento: por pergunta (toque em "Perguntar à IA na nuvem") ou contínuo (modo automático em Configurações, desligado
// por padrão). O corpo leva pergunta, idioma, um resumo do gráfico (≤ 1500 caracteres, números com ponto) e até 3 trechos das seções; nunca o
// histórico. O servidor (api/ask.js) valida, limita, chama o Space e verifica a resposta; o cliente mostra o texto rotulado com o modelo.
import { trechosPara } from './conteudo/index.js';
import { projetar } from './projecao.js';

export const ENDPOINT_NUVEM = '/llms/api/ask';
export const TIMEOUT_NUVEM_MS = 40_000;
export const ENDPOINT_SAUDE = '/llms/api/health?ia=1';
/** Quanto esperar a IA acordar: pergunta a cada 8 s, por até 3 minutos. */
export const ACORDAR = Object.freeze({ cadaMs: 8000, ateMs: 180_000 });
export const MAX_CONTEXTO = 1500;
export const MODOS_LLMS = Object.freeze(['intuitivo', 'passo_a_passo', 'matematico']);
const MAX_TRECHOS = 3;

const n2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
const n3 = (v) => (Math.round(v * 1000) / 1000).toFixed(3);

/** Resumo do estado do explorador para o modelo: palavras, modo e eixos, coordenadas, vizinhos/analogia/direção. Números com ponto. */
export function contextoDoEstado(estado, vetores, idioma) {
  const linhas = [`idioma: ${idioma}`];
  const palavras = estado?.palavras ?? [];
  if (!palavras.length) {
    linhas.push('grafico: vazio (nenhuma palavra escolhida)');
  } else {
    const nomes = palavras.map((i) => vetores.palavra(i));
    linhas.push(`palavras (${nomes.length}): ${nomes.join(', ')}`);
    const M = vetores.matriz(palavras);
    const proj = projetar(M, estado.modo);
    linhas.push(`modo: ${proj.modo}; eixos: ${proj.eixos.map((e) => (e.indice != null ? e.rotulo : `${e.rotulo} (${n2(e.explicada)}% var)`)).join(', ')}`);
    linhas.push('coordenadas: ' + proj.pontos.map((p, k) => `${nomes[k]} (${n2(p.x)}, ${n2(p.y)}, ${n2(p.z)})`).join('; '));
    if (estado.destaque != null && palavras.includes(estado.destaque)) {
      const viz = vetores.vizinhos(vetores.vetor(estado.destaque), 10, [estado.destaque]);
      linhas.push(`vizinhos de ${vetores.palavra(estado.destaque)}: ${viz.map((v) => `${v.palavra} (${n3(v.cos)})`).join(', ')}`);
    }
  }
  if (estado?.analogia) {
    const { a, b, c } = estado.analogia;
    const r = vetores.analogia(a, b, c, 5);
    linhas.push(`analogia: ${vetores.palavra(a)} - ${vetores.palavra(b)} + ${vetores.palavra(c)} ~ ${r.resultados.map((x) => `${x.palavra} (${n3(x.cos)})`).join(', ')}`);
  }
  if (estado?.direcao) {
    const { w1, w2, lista } = estado.direcao;
    const r = vetores.produtoEscalar(vetores.direcao(w1, w2), lista.length ? lista : palavras);
    linhas.push(`direcao ${vetores.palavra(w1)} - ${vetores.palavra(w2)}; produto escalar: ${r.map((x) => `${x.palavra} ${n2(x.valor)}`).join(', ')}`);
  }
  let texto = linhas.join('\n');
  if (texto.length > MAX_CONTEXTO) texto = texto.slice(0, MAX_CONTEXTO - 1) + '…';
  return texto;
}

const SECAO_DO_CONCEITO = { embedding: 'embeddings', vetor: 'embeddings', dimensao: 'embeddings', cosseno: 'embeddings', token: 'tokens', atencao: 'atencao', transformer: 'atencao', mlp: 'camadas', parametro: 'camadas', softmax: 'softmax', temperatura: 'softmax', proximoToken: 'modelo' };

// Pistas do dia a dia: quem pergunta "por que a IA inventa coisa?" não escreve "modelo de linguagem". Sem elas a pergunta ia com a seção de
// embeddings, e o assistente ficava sem de onde tirar a resposta. Sem acento e em minúsculas; casam no começo da palavra (em chinês, em
// qualquer ponto). Só escolhem os trechos enviados: a interpretação da pergunta (nlu.js) não muda.
const PISTAS_DE_SECAO = {
  'pt-BR': {
    embeddings: 'preconceit|vies|estereotip|coisas? (?:errad|ruim|ruins)[a-z]* dos textos',
    tokens: 'letras?|soletr|silaba|ortografi|quant[oa]s [a-z] |ingles e mais barato|portugues gasta',
    modelo: 'invent|alucin|ment[ei]|chatbot|proxima palavra|autocomplet|lembra|memoria|pensa|raciocin|conversando|conversa',
    atencao: 'dois sentidos|duplo sentido|ambigu|como el[ae] sabe se|sentido da palavra|contexto da frase',
    camadas: 'consert|corrig|arquivo d[eo]|aprende|foi treinad|neuroni|bilhoes',
    softmax: 'probabilidade|criativ|aleatori|sorte'
  },
  en: {
    embeddings: 'bias|prejudice|stereotyp|bad stuff|from the texts',
    tokens: 'letters?|spell|syllable|how many [a-z] |count the',
    modelo: 'make stuff up|makes? things up|made up|hallucinat|lie|lying|chatbot|next word|autocomplete|remember|memory|think|talking about',
    atencao: 'two meanings|double meaning|ambigu|how does it know if|meaning of the word|context of the sentence',
    camadas: 'fix|correct its|correct the|model file|learn|was it trained|neuron|billions',
    softmax: 'probabilit|creativ|random'
  },
  es: {
    embeddings: 'prejuicio|sesgo|estereotip|cosas malas|de los textos',
    tokens: 'letras?|deletre|silaba|ortografi|cuant[oa]s [a-z] |mas barato',
    modelo: 'invent|alucin|mient|chatbot|proxima palabra|siguiente palabra|autocomplet|acuerda|recuerda|memoria|piensa|razona|hablando',
    atencao: 'dos sentidos|doble sentido|ambigu|como sabe si|sentido de la palabra|contexto de la frase',
    camadas: 'arregl|corrig|archivo de|aprende|fue entrenad|neurona|billones|miles de millones',
    softmax: 'probabilidad|creativ|aleatori|azar'
  },
  de: {
    embeddings: 'vorurteil|verzerr|stereotyp|schlechtes|aus den texten',
    tokens: 'buchstab|silbe|rechtschreib|wie viele [a-z] |billiger',
    modelo: 'erfind|halluzin|lug|chatbot|nachste wort|autocomplete|autovervollstandig|merkt sich|erinner|gedachtnis|denkt|geredet|gesprochen',
    atencao: 'zwei bedeutungen|doppeldeutig|mehrdeutig|woher weiß sie, ob|woher weiss sie, ob|woher weiß es, ob|bedeutung des wort',
    camadas: 'reparier|korrig|datei|lernt|trainiert|neuron|milliarden',
    softmax: 'wahrscheinlich|kreativ|zufall'
  },
  fr: {
    embeddings: 'prejuge|biais|stereotyp|mauvaises choses|dans les textes',
    tokens: 'lettres?|epel|syllabe|orthograph|combien de [a-z] |moins cher',
    modelo: 'invent|hallucin|mentent|ment |mensonge|chatbot|mot suivant|prochain mot|autocomplet|souvien|memoire|reflechi|pense|parlait|parlions',
    atencao: 'deux sens|double sens|ambigu|comment elle sait si|comment il sait si|sens du mot|contexte de la phrase',
    camadas: 'repar|corrig|fichier|apprend|entraine|neuron|milliards',
    softmax: 'probabilit|creati|hasard|aleatoire'
  },
  zh: {
    embeddings: '偏见|刻板|不好的东西',
    tokens: '字母|拼写|音节|几个字',
    modelo: '编东西|编造|胡说|幻觉|说谎|撒谎|聊天机器人|下一个词|自动补全|记得|记忆|思考|在聊',
    atencao: '不同意思|两个意思|多义|歧义|它怎么知道.*还是|句子的语境',
    camadas: '修好|改掉|纠正|模型文件|学会|训练出|神经元|亿',
    softmax: '概率|创意|随机'
  }
};
const RX_PISTAS = Object.fromEntries(Object.entries(PISTAS_DE_SECAO).map(([idioma, secoes]) => [idioma,
  Object.entries(secoes).map(([id, rx]) => [id, new RegExp(idioma === 'zh' ? rx : `(?<![\\p{L}\\p{N}])(?:${rx})`, 'u')])]));

/** Até 3 trechos das seções no idioma: a do conceito interpretado, as citadas por termo e as sugeridas por pistas do dia a dia; padrão embeddings. */
export function trechosDaPergunta(parsed, idioma, lex = null) {
  const ids = [];
  const add = (id) => { if (id && !ids.includes(id) && ids.length < MAX_TRECHOS) ids.push(id); };
  if (parsed?.conceito) add(SECAO_DO_CONCEITO[parsed.conceito]);
  if (lex && parsed?.original) {
    const norm = String(parsed.original).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    for (const [conceito, termos] of Object.entries(lex.conceitos)) if (termos.some((t) => norm.includes(t))) add(SECAO_DO_CONCEITO[conceito]);
  }
  if (parsed?.original) {
    const norm = String(parsed.original).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    for (const [id, rx] of RX_PISTAS[idioma] ?? []) if (rx.test(norm)) add(id);
  }
  if (!ids.length) add('embeddings');
  return trechosPara(idioma, ids);
}

/** Motivo de falha a partir do status e do corpo da API. */
export function motivoDe(status, corpo) {
  const erro = corpo?.error;
  if (status === 422 && erro === 'rejected') return 'rejeitada';
  if (status === 422 && erro === 'dadopessoal') return 'dadopessoal';
  if (status === 503 && erro === 'disabled') return 'desligada';
  if (status === 503 && erro === 'budget') return 'cota';
  if (status === 429) return 'cota';
  if (status === 504 || erro === 'timeout') return 'timeout';
  return 'rede';
}

export class NuvemExplica {
  /** @param {{ fetch?: typeof fetch, installId: () => string, timeoutMs?: number, endpoint?: string }} o */
  constructor({ fetch = (...a) => globalThis.fetch(...a), installId, timeoutMs = TIMEOUT_NUVEM_MS, endpoint = ENDPOINT_NUVEM }) {
    this.fetch = fetch;
    this.installId = installId;
    this.timeoutMs = timeoutMs;
    this.endpoint = endpoint;
  }

  /**
   * @param {{ q: string, idioma: string, contexto: string, trechos: {id, texto}[], modo?: string, sinal?: AbortSignal }} o
   * @returns {Promise<{ ok: true, answer: string, model: string, modo: string } | { ok: false, motivo: 'desligada'|'cota'|'timeout'|'rejeitada'|'dadopessoal'|'rede' }>}
   */
  /** A IA dorme quando ninguém a usa. Pergunta ao nosso servidor (nada da pessoa vai junto) até ela responder.
   *  @returns {Promise<{ pronta: boolean, dormia: boolean }>} `aoEsperar` roda uma vez, quando ela diz que está ligando. */
  async esperarPronta({ cadaMs = ACORDAR.cadaMs, ateMs = ACORDAR.ateMs, dormir = (ms) => new Promise((ok) => setTimeout(ok, ms)), now = () => Date.now(), continuar = () => true, aoEsperar = () => {} } = {}) {
    const fim = now() + ateMs;
    let dormia = false;
    while (continuar()) {
      try {
        const r = await this.fetch(ENDPOINT_SAUDE, { headers: { Accept: 'application/json' } });
        const ia = (await r.json())?.ia;
        if (ia === 'pronta') return { pronta: true, dormia };
        if (ia !== 'ligando') return { pronta: false, dormia }; // desligada, ou servidor sem este recurso: não há o que esperar
      } catch { return { pronta: false, dormia }; }
      if (!dormia) { dormia = true; aoEsperar(); }
      if (now() + cadaMs > fim) break;
      await dormir(cadaMs);
    }
    return { pronta: false, dormia };
  }

  async perguntar({ q, idioma, contexto, trechos, modo = 'intuitivo', sinal = null }) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    sinal?.addEventListener?.('abort', () => ctl.abort());
    const modoFinal = MODOS_LLMS.includes(modo) ? modo : 'intuitivo';
    try {
      const corpo = {
        q: String(q).slice(0, 400),
        lang: idioma,
        ...(modoFinal !== 'intuitivo' ? { modo: modoFinal } : {}),
        context: String(contexto ?? '').slice(0, MAX_CONTEXTO),
        trechos: (trechos ?? []).slice(0, MAX_TRECHOS),
        v: 1,
        client: 'web',
        iid: this.installId(),
      };
      const r = await this.fetch(this.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(corpo), signal: ctl.signal });
      let json = null;
      try { json = await r.json(); } catch { json = null; }
      if (r.status === 200 && json?.ok === true && typeof json.answer === 'string' && json.answer.trim()) {
        return {
          ok: true,
          answer: json.answer.trim(),
          model: typeof json.model === 'string' && json.model.trim() ? json.model.trim() : '',
          ...(modoFinal !== 'intuitivo' ? { modo: modoFinal } : {}),
        };
      }
      return { ok: false, motivo: motivoDe(r.status, json) };
    } catch (e) {
      return { ok: false, motivo: e?.name === 'AbortError' ? 'timeout' : 'rede' };
    } finally {
      clearTimeout(timer);
    }
  }
}
