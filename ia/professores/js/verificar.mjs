// Veredito do verificador EXATO de produção de cada app para uma lista de respostas. Nada é reimplementado aqui:
//   reforma   api/_lib/fidelidade.js   verificarFidelidade({ pergunta, contexto, trechos, resposta })   (como api/ask.js chama)
//   quimica   api/_lib/fidelidade.js   verificarFidelidade(resposta, { q, context, trechos })           (como ask-handler.js chama)
//   achavaga  model/gate_verificador.mjs avaliarItens([{ tarefa, entrada, vaga, gerado }])              (gate; usa api/_lib/verificador.js)
//             e api/_lib/verificador.js verificarSaidaIa(...) com os mesmos argumentos de api/ia.js (para o motivo e os detalhes)
// Uso: node verificar.mjs <reforma|quimica|achavaga> <pasta do app>   (stdin: [{ chave, verificacao, resposta }])
import { escrever, importarDoApp, lerStdin } from './comum.mjs';

const [app, appDir] = process.argv.slice(2);
const itens = JSON.parse(await lerStdin());

const VEREDITOS = {
  async reforma() {
    const { verificarFidelidade } = await importarDoApp(appDir, 'api/_lib/fidelidade.js');
    return (v, resposta) => {
      const r = verificarFidelidade({ pergunta: v.q, contexto: v.context, trechos: v.trechos, resposta });
      return r.ok ? { ok: true, fontes: r.fontes ?? [] } : { ok: false, motivo: r.motivo, detalhe: r.detalhe ?? null };
    };
  },
  async quimica() {
    const { verificarFidelidade } = await importarDoApp(appDir, 'api/_lib/fidelidade.js');
    return (v, resposta) => {
      const r = verificarFidelidade(resposta, { q: v.q, context: v.context, trechos: v.trechos });
      return r.ok ? { ok: true, fontes: r.fontes ?? [] } : { ok: false, motivo: r.motivo, detalhe: (r.itens ?? []).join(' | ') || null };
    };
  },
  async achavaga() {
    const { verificarSaidaIa } = await importarDoApp(appDir, 'api/_lib/verificador.js');
    const { avaliarItens } = await importarDoApp(appDir, 'model/gate_verificador.mjs');
    return (v, resposta) => {
      const entrada = v.vaga ? `${v.entrada}\n${v.vaga}` : v.entrada;
      const r = verificarSaidaIa(resposta, { entrada, anonimizado: true, permitirNumerosNovos: v.tarefa === 'entrevista' });
      const gate = avaliarItens([{ tarefa: v.tarefa, entrada: v.entrada, vaga: v.vaga, gerado: resposta }]);
      const gateOk = gate.aprovados === 1;
      if (r.ok && gateOk) return { ok: true };
      return { ok: false, motivo: r.motivo ?? gate.falhas?.[0]?.motivo ?? 'gate', detalhe: (r.detalhes ?? gate.falhas?.[0]?.detalhes ?? []).join(' | ') || null, gate: gateOk };
    };
  },
};

if (!VEREDITOS[app]) {
  console.error(`app desconhecido: ${app}`);
  process.exit(2);
}
const veredito = await VEREDITOS[app]();
escrever(itens.map((it) => {
  try {
    return { chave: it.chave, ...veredito(it.verificacao, String(it.resposta ?? '')) };
  } catch (e) {
    return { chave: it.chave, ok: false, motivo: 'erro_verificador', detalhe: String(e?.message ?? e) };
  }
}));
