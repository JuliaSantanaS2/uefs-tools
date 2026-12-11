/**
 * Registro central das aplicações do Ecomp Tools.
 * Para adicionar uma nova aplicação: crie a pasta em js/features/<app>,
 * inclua um item aqui e registre a rota em js/main.js.
 */
export const APLICACOES = [
  {
    id: 'grade-semestral',
    titulo: 'Organizador de Grade Semestral',
    descricao:
      'Monte sua grade de Engenharia de Computação (UEFS 2026.2), visualize a semana, detecte choques de horário e encontre turmas para os horários vagos.',
    rota: '/grade',
    status: 'ativo',
    capa: 'assets/capa-grade-semestral.svg',
    capaEscura: 'assets/capa-grade-semestral-escuro.svg',
    tags: ['Acadêmico', 'Grade', 'UEFS 2026.2'],
    destaque: 'var(--brand)',
  },
  {
    id: 'aplicacao-2',
    titulo: 'Aplicação 2',
    descricao: 'Uma nova ferramenta acadêmica para estudantes da ECOMP está em desenvolvimento.',
    rota: '/app-2',
    status: 'em-breve',
    capa: 'assets/capa-em-breve.svg',
    capaEscura: 'assets/capa-em-breve-escuro.svg',
    tags: ['Em breve'],
    destaque: 'var(--brand)',
  },
];
