import { iniciarRouter } from './core/router.js';
import {
  CURSO_PADRAO_ID,
  iniciarCurso,
  obterCursoAtivo,
  obterTituloCompletoMarca,
} from './core/cursos.js';
import { iniciarTema } from './shared/theme.js';
import { montarHub } from './features/hub/hubView.js';
import { montarGrade } from './features/grade/gradeView.js';
import { montarGraduacao } from './features/graduacao/graduacaoView.js';
import { montarMateriais } from './features/materiais/materiaisView.js';
import { montarAvaliacao } from './features/avaliacao/avaliacaoView.js';
import { montarNaoEncontrada } from './features/hub/naoEncontradaView.js';

iniciarTema();
iniciarCurso();

const tituloHub = () => {
  const curso = obterCursoAtivo();
  return curso.id === CURSO_PADRAO_ID
    ? 'Ecomp Tools — UEFS'
    : `${curso.nome} — UEFS Tools`;
};

const tituloFerramenta = (nome) => () => `${nome} — ${obterTituloCompletoMarca()}`;

const descFerramenta = (textoFn) => () => textoFn(obterCursoAtivo());

iniciarRouter({
  container: document.getElementById('app'),
  rotas: [
    {
      caminho: '/',
      titulo: tituloHub,
      descricao: descFerramenta(
        (c) =>
          `Ferramentas acadêmicas de ${c.nome} da UEFS: organize sua grade semestral e planeje toda a graduação.`
      ),
      montar: montarHub,
    },
    {
      caminho: '/grade',
      titulo: tituloFerramenta('Organizador de Grade Semestral'),
      descricao: descFerramenta(
        (c) =>
          `Escolha disciplinas e turmas de ${c.nome} da UEFS, visualize sua agenda semanal, detecte conflitos e exporte sua grade.`
      ),
      montar: montarGrade,
    },
    {
      caminho: '/graduacao',
      titulo: tituloFerramenta('Organizador da Graduação'),
      descricao: descFerramenta(
        (c) =>
          `Árvore de dependências e planejamento por semestres de ${c.nome} da UEFS com validação de pré-requisitos.`
      ),
      montar: montarGraduacao,
    },
    {
      caminho: '/app-2',
      titulo: tituloFerramenta('Organizador da Graduação'),
      descricao: descFerramenta(
        (c) => `Árvore de dependências e planejamento por semestres de ${c.nome} da UEFS.`
      ),
      montar: montarGraduacao,
    },
    {
      caminho: '/materiais',
      titulo: tituloFerramenta('Banco de Materiais'),
      descricao: descFerramenta(
        (c) =>
          `Provas antigas, listas de exercícios e materiais de ${c.nome} da UEFS integrados ao Google Drive.`
      ),
      montar: montarMateriais,
    },
    {
      caminho: '/app-3',
      titulo: tituloFerramenta('Banco de Materiais'),
      descricao: descFerramenta(
        (c) =>
          `Provas antigas, listas de exercícios e materiais de ${c.nome} da UEFS integrados ao Google Drive.`
      ),
      montar: montarMateriais,
    },
    {
      caminho: '/avaliacao',
      titulo: tituloFerramenta('Avaliação de Disciplinas'),
      descricao:
        'Preencha a avaliação semestral das disciplinas teóricas de Engenharia da Computação em tabela e envie várias respostas de uma vez.',
      montar: montarAvaliacao,
    },
    {
      caminho: '/app-4',
      titulo: tituloFerramenta('Avaliação de Disciplinas'),
      descricao:
        'Preencha a avaliação semestral das disciplinas teóricas de Engenharia da Computação em tabela e envie várias respostas de uma vez.',
      montar: montarAvaliacao,
    },
  ],
  rotaNaoEncontrada: {
    titulo: tituloFerramenta('Página não encontrada'),
    descricao: 'A página solicitada não existe.',
    montar: montarNaoEncontrada,
  },
});
