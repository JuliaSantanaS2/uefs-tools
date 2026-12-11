import { iniciarRouter } from './router.js';
import { iniciarTema } from './utils/theme.js';
import { montarHub } from './views/hub.js';
import { montarGrade } from './views/grade.js';
import { montarEmBreve } from './views/emBreve.js';
import { montarNaoEncontrada } from './views/naoEncontrada.js';

iniciarTema();

iniciarRouter({
  container: document.getElementById('app'),
  rotas: [
    {
      caminho: '/',
      titulo: 'Ecomp Tools — UEFS',
      descricao:
        'Ferramentas acadêmicas de Engenharia de Computação da UEFS: organize sua grade semestral e acesse utilitários em um só lugar.',
      montar: montarHub,
    },
    {
      caminho: '/grade',
      titulo: 'Organizador de Grade Semestral — Ecomp Tools',
      descricao:
        'Escolha disciplinas e turmas de Engenharia de Computação da UEFS, visualize sua agenda semanal, detecte conflitos e receba sugestões.',
      montar: montarGrade,
    },
    {
      caminho: '/app-2',
      titulo: 'Aplicação 2 (Em breve) — Ecomp Tools',
      descricao: 'Novo utilitário acadêmico da ECOMP · UEFS em planejamento.',
      montar: montarEmBreve,
    },
  ],
  rotaNaoEncontrada: {
    titulo: 'Página não encontrada — Ecomp Tools',
    descricao: 'A página solicitada não existe.',
    montar: montarNaoEncontrada,
  },
});
