// Perfis de consulta do assistente (chips "Sou consumidor", "Sou MEI"…): mudam as sugestões da tela e os padrões do simulador.
// Fica fora de app.js para que os testes e o relatório de lacunas percorram as mesmas sugestões que a tela mostra.
export const PERFIS = [
  { id: 'geral', rotulo: 'Todos', regime: 'regular', cadUnico: false, modoPadrao: 'detalhado', sugestoes: null },
  { id: 'consumidor', rotulo: 'Sou consumidor', regime: 'regular', cadUnico: true, modoPadrao: 'simples', sugestoes: ['Como funciona o Cashback do IBS e da CBS?', 'Quais alimentos estão na Cesta Básica com alíquota zero?', 'O que muda em 2026 e 2027?', 'Qual o imposto da laranja na reforma tributária?'] },
  { id: 'mei', rotulo: 'Sou MEI', regime: 'simples', cadUnico: false, modoPadrao: 'simples', sugestoes: ['Como fica o MEI e o Simples Nacional?', 'Como funciona o Split Payment?', 'O que é NFS-e Nacional e cClassTrib?', 'O que muda em 2026 e 2027?'] },
  { id: 'simples', rotulo: 'Simples Nacional', regime: 'simples_hibrido', cadUnico: false, modoPadrao: 'detalhado', sugestoes: ['Como fica o Simples Nacional e o regime híbrido?', 'Simular R$ 10 mil em 2027 no Simples Híbrido', 'Como funciona o Split Payment?', 'Como aproveitar saldos credores de ICMS e PIS/Cofins?'] },
  { id: 'empresa', rotulo: 'Presumido / Real', regime: 'regular', cadUnico: false, modoPadrao: 'detalhado', sugestoes: ['Simular R$ 100 mil em 2033 com redução 60%', 'Como aproveitar saldos credores de ICMS?', 'Consultar NCM 1006', 'O que é o Imposto Seletivo?'] },
  { id: 'contador', rotulo: 'Contador', regime: 'regular', cadUnico: false, modoPadrao: 'tecnico', sugestoes: ['cClassTrib 200001', 'Consultar NBS 1.0101.11.00', 'O que faz o Comitê Gestor do IBS (LC 227/2026)?', 'Como fica o ITCMD na reforma tributária?', 'Quais as Notas Técnicas de NF-e e NFS-e?'] },
];
