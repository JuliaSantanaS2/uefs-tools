import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXIBIR_PROFESSOR,
  aplicarEmLote,
  calcularStatusCategorizacao,
  criarLinhaLote,
  montarCaminhoDrive,
  projetarMaterialPublico,
  sanitizarNomeArquivo,
  validarArquivoMaterial,
  validarPeriodoLetivo,
} from '../../public/js/features/materiais/domain/materiaisSchema.js';

describe('materiaisSchema (Drive + DB + Lote)', () => {
  it('monta caminho do Drive corretamente para material categorizado, geral e sem_categoria', () => {
    const categorizado = montarCaminhoDrive(
      {
        curso_slug: 'ecomp',
        disciplina_codigo: 'EXA 806',
        periodo_letivo: '2025.2',
        unidade: '1',
        categoria: 'provas',
        nomeArquivo: 'Prova 1 Cálculo.pdf',
      },
      { sufixoUnico: 'ab12' }
    );
    assert.equal(categorizado.status_categorizacao, 'categorizado');
    assert.equal(
      categorizado.caminhoCompleto,
      'UEFS-Tools-Materiais/ecomp/EXA806/2025.2/unidade-1/provas/Prova-1-Calculo-ab12.pdf'
    );

    const unidadeGeral = montarCaminhoDrive({
      curso_slug: 'agronomia',
      disciplina_codigo: 'BIO150',
      periodo_letivo: '2026.1',
      unidade: 'geral',
      categoria: 'codigo',
      nomeArquivo: 'script.py',
    });
    assert.equal(
      unidadeGeral.caminhoCompleto,
      'UEFS-Tools-Materiais/agronomia/BIO150/2026.1/geral/codigo/script.py'
    );

    const semCategoria = montarCaminhoDrive({
      curso_slug: 'ecomp',
      disciplina_codigo: 'EXA806',
      periodo_letivo: '',
      unidade: '',
      categoria: '',
      nomeArquivo: 'foto_quadro.jpg',
    });
    assert.equal(semCategoria.status_categorizacao, 'sem_categoria');
    assert.equal(
      semCategoria.caminhoCompleto,
      'UEFS-Tools-Materiais/ecomp/_sem-categoria/foto_quadro.jpg'
    );
  });

  it('calcula transicao sem_categoria -> categorizado e oculta professor quando flag e false', () => {
    assert.equal(EXIBIR_PROFESSOR, false);
    assert.equal(
      calcularStatusCategorizacao({
        disciplina_codigo: 'EXA806',
        periodo_letivo: '2025.2',
        categoria: 'provas',
        unidade: '',
      }),
      'sem_categoria'
    );
    assert.equal(
      calcularStatusCategorizacao({
        disciplina_codigo: 'EXA806',
        periodo_letivo: '2025.2',
        categoria: 'provas',
        unidade: '2',
      }),
      'categorizado'
    );

    const publico = projetarMaterialPublico({
      id: '1',
      titulo: 'Prova 1',
      professor: 'Fulano de Tal',
    });
    assert.equal('professor' in publico, false);

    const comProf = projetarMaterialPublico(
      { id: '1', titulo: 'Prova 1', professor: 'Fulano' },
      { exibirProfessor: true }
    );
    assert.equal(comProf.professor, 'Fulano');
  });

  it('aplica preenchimento em lote a todos e apenas as marcadas preservando sobrescritas', () => {
    const linhas = [
      criarLinhaLote({ name: 'p1.pdf', size: 1000 }, { curso_slug: 'ecomp' }, 'l1'),
      { ...criarLinhaLote({ name: 'p2.pdf', size: 1000 }, { curso_slug: 'ecomp' }, 'l2'), marcada: false },
      criarLinhaLote({ name: 'lista.pdf', size: 1000 }, { curso_slug: 'ecomp' }, 'l3'),
    ];

    const aposTodos = aplicarEmLote(
      linhas,
      { disciplina_codigo: 'EXA806', periodo_letivo: '2025.2', unidade: '1', categoria: 'provas' },
      { apenasMarcadas: false }
    );
    assert.equal(aposTodos[0].disciplina_codigo, 'EXA806');
    assert.equal(aposTodos[1].unidade, '1');

    // Ajusta linha 3 individualmente e aplica unidade 2 apenas nas marcadas
    aposTodos[2].categoria = 'listas';
    const aposMarcadas = aplicarEmLote(
      aposTodos,
      { unidade: '2' },
      { apenasMarcadas: true }
    );
    assert.equal(aposMarcadas[0].unidade, '2');
    assert.equal(aposMarcadas[1].unidade, '1'); // nao marcada preservada
    assert.equal(aposMarcadas[2].unidade, '2');
    assert.equal(aposMarcadas[2].categoria, 'listas'); // categoria preservada
  });

  it('valida extensoes permitidas, bloqueia executaveis e sanitiza nomes', () => {
    assert.equal(validarArquivoMaterial({ name: 'prova.pdf', size: 5000 }).ok, true);
    assert.equal(validarArquivoMaterial({ name: 'main.c', size: 500 }).ok, true);
    assert.equal(validarArquivoMaterial({ name: 'notebook.ipynb', size: 500 }).ok, true);
    assert.equal(validarArquivoMaterial({ name: 'malware.exe', size: 500 }).ok, false);
    assert.equal(validarArquivoMaterial({ name: 'script.ps1', size: 500 }).ok, false);
    assert.equal(validarArquivoMaterial({ name: 'gigante.pdf', size: 25 * 1024 * 1024 }).ok, false);

    assert.equal(
      sanitizarNomeArquivo('Prova N°1 / Árvores & Grafos.pdf', { sufixoUnico: '9f2a' }),
      'Prova-N-1-Arvores-Grafos-9f2a.pdf'
    );
  });

  it('valida formato de periodo_letivo AAAA.S', () => {
    assert.equal(validarPeriodoLetivo('2025.2').ok, true);
    assert.equal(validarPeriodoLetivo('2026.1').ok, true);
    assert.equal(validarPeriodoLetivo('2025.3').ok, false);
    assert.equal(validarPeriodoLetivo('25.2').ok, false);
    assert.equal(validarPeriodoLetivo('').ok, false);
  });
});
