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
  validarUrlMaterial,
} from '../../public/js/features/materiais/domain/materiaisSchema.js';

describe('materiaisSchema (Drive + DB + Lote)', () => {
  it('monta caminho do Drive corretamente para material categorizado, livro e sem_categoria', () => {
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

    const livroSemDisc = montarCaminhoDrive({
      curso_slug: 'ecomp',
      categoria: 'livros',
      nomeArquivo: 'Clean Code.pdf',
    });
    assert.equal(livroSemDisc.status_categorizacao, 'categorizado');
    assert.equal(
      livroSemDisc.caminhoCompleto,
      'UEFS-Tools-Materiais/ecomp/livros/Clean-Code.pdf'
    );

    const livroComDisc = montarCaminhoDrive({
      curso_slug: 'ecomp',
      disciplina_codigo: 'EXA806',
      categoria: 'livros',
      nomeArquivo: 'Stewart.pdf',
    });
    assert.equal(livroComDisc.status_categorizacao, 'categorizado');
    assert.equal(
      livroComDisc.caminhoCompleto,
      'UEFS-Tools-Materiais/ecomp/EXA806/livros/Stewart.pdf'
    );

    const semCategoria = montarCaminhoDrive({
      curso_slug: 'ecomp',
      disciplina_codigo: 'EXA806',
      periodo_letivo: '',
      unidade: '',
      categoria: '',
      nomeArquivo: 'lista_rascunho.pdf',
    });
    assert.equal(semCategoria.status_categorizacao, 'sem_categoria');
    assert.equal(
      semCategoria.caminhoCompleto,
      'UEFS-Tools-Materiais/ecomp/_sem-categoria/lista_rascunho.pdf'
    );
  });

  it('calcula transicao sem_categoria -> categorizado, aceita livros sem periodo/unidade e oculta professor', () => {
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
        disciplina_codigo: '',
        periodo_letivo: '',
        categoria: 'livros',
        unidade: '',
      }),
      'categorizado'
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
  });

  it('aplica preenchimento em lote a todos e apenas as marcadas preservando sobrescritas', () => {
    const linhas = [
      criarLinhaLote({ name: 'p1.pdf', size: 1000 }, { curso_slug: 'ecomp' }, 'l1'),
      { ...criarLinhaLote({ name: 'p2.pdf', size: 1000 }, { curso_slug: 'ecomp' }, 'l2'), marcada: false },
      criarLinhaLote({ tipo: 'link', url: 'https://drive.google.com/abc', titulo: 'Livro' }, { curso_slug: 'ecomp' }, 'l3'),
    ];

    const aposTodos = aplicarEmLote(
      linhas,
      { disciplina_codigo: 'EXA806', periodo_letivo: '2025.2', unidade: '1', categoria: 'provas' },
      { apenasMarcadas: false }
    );
    assert.equal(aposTodos[0].disciplina_codigo, 'EXA806');
    assert.equal(aposTodos[2].tipo, 'link');

    aposTodos[2].categoria = 'livros';
    const aposMarcadas = aplicarEmLote(
      aposTodos,
      { unidade: '2' },
      { apenasMarcadas: true }
    );
    assert.equal(aposMarcadas[0].unidade, '2');
    assert.equal(aposMarcadas[1].unidade, '1');
    assert.equal(aposMarcadas[2].categoria, 'livros');
  });

  it('permite apenas PDF em arquivos, valida URLs de links e sanitiza nomes', () => {
    assert.equal(validarArquivoMaterial({ name: 'prova.pdf', size: 5000 }).ok, true);
    assert.equal(validarArquivoMaterial({ name: 'main.c', size: 500 }).ok, false);
    assert.equal(validarArquivoMaterial({ name: 'doc.docx', size: 500 }).ok, false);
    assert.equal(validarArquivoMaterial({ name: 'malware.exe', size: 500 }).ok, false);
    assert.equal(validarArquivoMaterial({ name: 'gigante.pdf', size: 25 * 1024 * 1024 }).ok, false);

    assert.equal(validarUrlMaterial('https://drive.google.com/file/d/123/view').ok, true);
    assert.equal(validarUrlMaterial('javascript:alert(1)').ok, false);
    assert.equal(validarUrlMaterial('nao-e-url').ok, false);

    assert.equal(
      sanitizarNomeArquivo('Prova N°1 / Árvores & Grafos.pdf', { sufixoUnico: '9f2a' }),
      'Prova-N-1-Arvores-Grafos-9f2a.pdf'
    );
  });

  it('valida formato de periodo_letivo AAAA.S', () => {
    assert.equal(validarPeriodoLetivo('2025.2').ok, true);
    assert.equal(validarPeriodoLetivo('2025.3').ok, false);
  });
});
