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
      'Monte sua grade de Engenharia de Computação (UEFS 2026.2 e 2027.1), visualize a semana, detecte choques de horário, encontre turmas para horários vagos e exporte em PDF ou Google Agenda.',
    rota: '/grade',
    status: 'ativo',
    capa: 'assets/capa-grade-semestral.svg',
    capaEscura: 'assets/capa-grade-semestral-escuro.svg',
    tags: ['Grade', '2026.2 · 2027.1'],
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
    tags: ['Fluxograma'],
    destaque: 'var(--brand)',
  },
  {
    id: 'materiais',
    titulo: 'Banco de Materiais',
    descricao:
      'Explore provas antigas, listas de exercícios, problemas de MI, gabaritos e livros com busca, filtros e visualização direta. Os arquivos vêm do Google Drive, por isso o primeiro carregamento pode levar alguns segundos — e, se puder, contribua com o acervo também.',
    rota: '/materiais',
    status: 'ativo',
    capa: 'assets/capa-materiais.svg',
    capaEscura: 'assets/capa-materiais-escuro.svg',
    tags: ['Provas', 'Listas', 'Livros'],
    destaque: 'var(--brand)',
  },
  {
    id: 'avaliacao',
    titulo: 'Avaliação de Disciplinas',
    descricao:
      'Preencha os formulários de 2026.2 (Disciplinas Teóricas e PBL/MI) em uma planilha com tags selecionáveis, sincronize suas matérias e professores da grade e envie tudo de uma só vez.',
    rota: '/avaliacao',
    status: 'ativo',
    capa: 'assets/capa-avaliacao.svg',
    capaEscura: 'assets/capa-avaliacao-escuro.svg',
    tags: ['2026.2', 'Teóricas & MI'],
    destaque: 'var(--brand)',
  },
];
