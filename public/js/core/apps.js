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
      'Monte sua grade de Engenharia de Computação (UEFS 2026.2), visualize a semana, detecte choques de horário, encontre turmas para horários vagos e exporte em PDF ou Google Agenda.',
    rota: '/grade',
    status: 'ativo',
    capa: 'assets/capa-grade-semestral.svg',
    capaEscura: 'assets/capa-grade-semestral-escuro.svg',
    tags: ['Acadêmico', 'Grade', 'UEFS 2026.2'],
    destaque: 'var(--brand)',
  },
  {
    id: 'graduacao',
    titulo: 'Organizador da Graduação',
    descricao:
      'Visualize a árvore de dependências da Engenharia de Computação (Resolução 073/2023), planeje seus semestres arrastando disciplinas com validação de pré-requisitos e exporte em PDF.',
    rota: '/graduacao',
    status: 'ativo',
    capa: 'assets/capa-graduacao.svg',
    capaEscura: 'assets/capa-graduacao-escuro.svg',
    tags: ['Fluxograma', 'Pré-requisitos', 'UEFS'],
    destaque: 'var(--brand)',
  },
];
