import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  construirGrafo,
  obterPrerequisitosPendentes,
  validarMovimentacao,
} from '../../public/js/shared/curriculoGraph.js';

const SEMESTRES = [
  { id: '1', numeroPadrao: 1, rotulo: '1º SEM', rotuloLongo: '1º semestre', tipo: 'regular', padrao: true },
  { id: '2', numeroPadrao: 2, rotulo: '2º SEM', rotuloLongo: '2º semestre', tipo: 'regular', padrao: true },
  { id: '3', numeroPadrao: 3, rotulo: '3º SEM', rotuloLongo: '3º semestre', tipo: 'regular', padrao: true },
];

describe('Disciplinas pendentes com dependentes alocados', () => {
  it('permite mover pre-requisito para pendentes mantendo dependentes alocados e sinalizando o codigo pendente', () => {
    const componentes = [
      { id: 'EXA418', codigo: 'EXA418', nome: 'Química Aplicada', carga_horaria: 60, prerequisitos: [] },
      { id: 'EXA412', codigo: 'EXA412', nome: 'Química Analítica', carga_horaria: 75, prerequisitos: ['EXA418'] },
      { id: 'BIO455', codigo: 'BIO455', nome: 'Bioquímica Básica I', carga_horaria: 75, prerequisitos: ['EXA412'] },
    ];
    const grafo = construirGrafo(componentes);
    const alocacoes = { EXA418: '1', EXA412: '2', BIO455: '3' };

    // 1. Mover EXA418 para pendentes (null) deve ser permitido mesmo com EXA412 alocada
    const resPendente = validarMovimentacao({
      id: 'EXA418',
      destino: null,
      componentes,
      alocacoes,
      personalizacoes: {},
      semestres: SEMESTRES,
      grafo,
    });
    assert.equal(resPendente.ok, true);

    // 2. Dependentes permanecem alocados e EXA412 recebe alerta indicando EXA418
    const alocacoesApos = { ...alocacoes, EXA418: null };
    assert.equal(alocacoesApos.EXA412, '2');
    assert.equal(alocacoesApos.BIO455, '3');

    const alertasExa412 = obterPrerequisitosPendentes({
      id: 'EXA412',
      alocacoes: alocacoesApos,
      statusMap: {},
      grafo,
    });
    assert.deepEqual(
      alertasExa412.map((p) => p.codigo),
      ['EXA418']
    );

    // 3. Devolver EXA418 para o 1º semestre remove o alerta automaticamente
    const resDevolver = validarMovimentacao({
      id: 'EXA418',
      destino: '1',
      componentes,
      alocacoes: alocacoesApos,
      personalizacoes: {},
      semestres: SEMESTRES,
      grafo,
    });
    assert.equal(resDevolver.ok, true);

    const alocacoesRestauradas = { ...alocacoesApos, EXA418: '1' };
    assert.deepEqual(
      obterPrerequisitosPendentes({
        id: 'EXA412',
        alocacoes: alocacoesRestauradas,
        statusMap: {},
        grafo,
      }),
      []
    );
  });

  it('funciona sem erro em cursos sem pre-requisitos cadastrados', () => {
    const componentes = [
      { id: 'DIR101', codigo: 'DIR101', nome: 'Introdução ao Direito', carga_horaria: 60, prerequisitos: [] },
      { id: 'DIR201', codigo: 'DIR201', nome: 'Direito Civil I', carga_horaria: 60, prerequisitos: [] },
    ];
    const grafo = construirGrafo(componentes);
    const alocacoes = { DIR101: '1', DIR201: '2' };

    assert.equal(
      validarMovimentacao({
        id: 'DIR101',
        destino: null,
        componentes,
        alocacoes,
        personalizacoes: {},
        semestres: SEMESTRES,
        grafo,
      }).ok,
      true
    );

    assert.deepEqual(
      obterPrerequisitosPendentes({
        id: 'DIR201',
        alocacoes: { DIR101: null, DIR201: '2' },
        statusMap: {},
        grafo,
      }),
      []
    );
  });
});
