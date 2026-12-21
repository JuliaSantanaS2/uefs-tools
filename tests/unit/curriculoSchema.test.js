import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  curriculoTemArvore,
  extrairMetadadosCurriculo,
  normalizarCurriculo,
} from '../../public/js/features/graduacao/domain/curriculoSchema.js';

describe('curriculoSchema', () => {
  it('detecta suporte a arvore pela flag explicita ou presenca de coordenadas', () => {
    assert.equal(curriculoTemArvore({ tem_arvore: false, componentes: [{ arvore: { x: 0, y: 0 } }] }), false);
    assert.equal(curriculoTemArvore({ tem_arvore: true, componentes: [] }), true);
    assert.equal(curriculoTemArvore({ componentes: [{ id: 'A', arvore: { x: 10, y: 20 } }] }), true);
    assert.equal(curriculoTemArvore({ componentes: [{ id: 'A' }] }), false);
  });

  it('normaliza curriculo sem arvore com pre_requisitos, correquisitos e equivalencias', () => {
    const norm = normalizarCurriculo(
      {
        curso: 'Direito',
        instituicao: 'UEFS',
        ppc: 'PPC 2022',
        fonte: 'Portal UEFS',
        ano: 2022,
        tem_arvore: false,
        componentes: [
          {
            codigo: 'DIR101',
            nome: 'Introdução ao Direito',
            carga_horaria: 60,
            semestre_padrao: 1,
          },
          {
            codigo: 'DIR201',
            nome: 'Direito Civil I',
            carga_horaria: 60,
            semestre_padrao: 2,
            pre_requisitos: ['DIR101'],
            correquisitos: ['DIR202'],
            equivalencias: ['DIR001'],
          },
        ],
      },
      { id: 'direito', nome: 'Direito' }
    );

    assert.equal(norm.tem_arvore, false);
    assert.equal(norm.total_semestres_padrao, 2);
    assert.equal(norm.componentes.length, 2);
    assert.equal(norm.componentes[0].id, 'DIR101');
    assert.deepEqual(norm.componentes[0].prerequisitos, []);
    assert.deepEqual(norm.componentes[1].prerequisitos, ['DIR101']);
    assert.deepEqual(norm.componentes[1].correquisitos, ['DIR202']);
    assert.deepEqual(norm.componentes[1].equivalencias, ['DIR001']);
    assert.equal(norm.componentes[1].arvore, null);
  });

  it('formata metadados do SAGRES sem termos de reconhecimento, horario ou repeticoes', () => {
    const meta = extrairMetadadosCurriculo({
      resolucao: null,
      curriculo: '2019.1',
      ano: '2019',
      fonte: 'SAGRES Acadêmico (emissão 04/06/2022 10:20)',
      prerequisitos_incompletos: true,
    });

    assert.equal(
      meta.linhaRodape,
      'Currículo 2019.1 · Fonte: SAGRES Acadêmico (emissão 04/06/2022). Pré-requisitos e correquisitos podem estar incompletos nessa listagem; dados sujeitos a atualizações curriculares posteriores.'
    );
    assert.doesNotMatch(meta.linhaRodape, /RECONHECIMENTO|DECRETO|10:20|\. ·|· ·/);
  });

  it('mantem resolucao curricular de EComp sem duplicacoes', () => {
    const meta = extrairMetadadosCurriculo({
      resolucao: 'Resolução CONSEPE 073/2023',
      ppc: '',
      ano: '',
      fonte: '',
    });

    assert.ok(meta.resumo.includes('073/2023'));
    assert.doesNotMatch(meta.linhaRodape, /\. ·|· ·/);
  });
});
