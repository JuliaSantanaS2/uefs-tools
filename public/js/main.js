import { iniciarRouter } from './core/router.js';
import { iniciarTema } from './shared/theme.js';
import { montarHub } from './features/hub/hubView.js';
import { montarGrade } from './features/grade/gradeView.js';
import { montarGraduacao } from './features/graduacao/graduacaoView.js';
import { montarMateriais } from './features/materiais/materiaisView.js';
import { montarAvaliacao } from './features/avaliacao/avaliacaoView.js';
import { montarNaoEncontrada } from './features/hub/naoEncontradaView.js';

iniciarTema();

iniciarRouter({
  container: document.getElementById('app'),
  rotas: [
    {
      caminho: '/',
      titulo: 'Ecomp Tools — UEFS',
      descricao:
        'Ferramentas acadêmicas de Engenharia de Computação da UEFS: organize sua grade semestral e planeje toda a graduação.',
      montar: montarHub,
    },
    {
      caminho: '/grade',
      titulo: 'Organizador de Grade Semestral — Ecomp Tools',
      descricao:
        'Escolha disciplinas e turmas de Engenharia de Computação da UEFS, visualize sua agenda semanal, detecte conflitos e exporte sua grade.',
      montar: montarGrade,
    },
    {
      caminho: '/graduacao',
      titulo: 'Organizador da Graduação — Ecomp Tools',
      descricao:
        'Árvore de dependências e planejamento por semestres da Engenharia de Computação da UEFS (Resolução 073/2023) com validação de pré-requisitos.',
      montar: montarGraduacao,
    },
    {
      caminho: '/app-2',
      titulo: 'Organizador da Graduação — Ecomp Tools',
      descricao:
        'Árvore de dependências e planejamento por semestres da Engenharia de Computação da UEFS (Resolução 073/2023).',
      montar: montarGraduacao,
    },
    {
      caminho: '/materiais',
      titulo: 'Banco de Materiais — Ecomp Tools',
      descricao:
        'Provas antigas, listas de exercícios, problemas de MI e materiais de Engenharia de Computação da UEFS integrados ao Google Drive.',
      montar: montarMateriais,
    },
    {
      caminho: '/app-3',
      titulo: 'Banco de Materiais — Ecomp Tools',
      descricao:
        'Provas antigas, listas de exercícios, problemas de MI e materiais de Engenharia de Computação da UEFS integrados ao Google Drive.',
      montar: montarMateriais,
    },
    {
      caminho: '/avaliacao',
      titulo: 'Avaliação de Disciplinas — Ecomp Tools',
      descricao:
        'Preencha a avaliação semestral das disciplinas teóricas de Engenharia de Computação em tabela e envie várias respostas de uma vez.',
      montar: montarAvaliacao,
    },
    {
      caminho: '/app-4',
      titulo: 'Avaliação de Disciplinas — Ecomp Tools',
      descricao:
        'Preencha a avaliação semestral das disciplinas teóricas de Engenharia de Computação em tabela e envie várias respostas de uma vez.',
      montar: montarAvaliacao,
    },
  ],
  rotaNaoEncontrada: {
    titulo: 'Página não encontrada — Ecomp Tools',
    descricao: 'A página solicitada não existe.',
    montar: montarNaoEncontrada,
  },
});
