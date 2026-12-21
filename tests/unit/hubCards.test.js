import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CURSOS_UEFS, CURSO_PADRAO_ID, cursoTemRecurso, obterCursoPorId } from '../../public/js/core/cursos.js';
import { obterAplicacoesDoCurso } from '../../public/js/core/apps.js';

const PUBLIC_DIR = path.resolve('public');

function lerSvg(caminhoRelativo) {
  return fs.readFileSync(path.join(PUBLIC_DIR, caminhoRelativo), 'utf8');
}

describe('Hub cards por tipo de curso', () => {
  it('garante que nenhum curso != EComp exiba texto ou miniatura de EComp', () => {
    for (const curso of CURSOS_UEFS) {
      const apps = obterAplicacoesDoCurso(curso);
      assert.ok(apps.length >= 3, `${curso.id} deve ter ao menos 3 cards`);

      if (curso.id === CURSO_PADRAO_ID) {
        assert.equal(apps.length, 4, 'EComp deve exibir os 4 cards');
        const grad = apps.find((a) => a.id === 'graduacao');
        assert.ok(grad, 'EComp deve ter card graduacao');
        assert.equal(grad.disponivel, true);
        assert.equal(grad.emAtualizacao, false);
        assert.ok(grad.tags.includes('Fluxograma'));
        assert.match(grad.descricao, /Engenharia da Computação/i);
        assert.match(grad.descricao, /073\/2023/);
        assert.match(lerSvg(grad.capa), /073\/2023/);
        continue;
      }

      for (const app of apps) {
        assert.doesNotMatch(
          app.descricao,
          /Engenharia da Computação/i,
          `${curso.id} (${app.id}) não pode mencionar Engenharia da Computação`
        );
        assert.doesNotMatch(
          app.descricao,
          /073\/2023/,
          `${curso.id} (${app.id}) não pode mencionar Resolução 073/2023`
        );
        assert.doesNotMatch(
          app.descricao,
          /árvore de dependências/i,
          `${curso.id} (${app.id}) não pode mencionar árvore de dependências`
        );
        assert.ok(
          app.descricao.includes(curso.nome),
          `${curso.id} (${app.id}) deve conter o nome do próprio curso ("${curso.nome}") na descrição`
        );

        assert.doesNotMatch(
          lerSvg(app.capa),
          /073\/2023|ECOMP/,
          `${curso.id} (${app.id}) capa clara não pode conter selo de ECOMP/073/2023`
        );
        if (app.capaEscura) {
          assert.doesNotMatch(
            lerSvg(app.capaEscura),
            /073\/2023|ECOMP/,
            `${curso.id} (${app.id}) capa escura não pode conter selo de ECOMP/073/2023`
          );
        }
      }

      const grad = apps.find((a) => a.id === 'graduacao');
      assert.ok(grad, `${curso.id} deve ter card graduacao`);

      if (cursoTemRecurso(curso, 'graduacao')) {
        assert.equal(grad.disponivel, true, `${curso.id} atualizado deve estar disponível`);
        assert.equal(grad.emAtualizacao, false, `${curso.id} atualizado não pode estar em atualização`);
        assert.deepEqual(grad.tags, ['Fluxograma'], `${curso.id} atualizado deve ter apenas a tag Fluxograma`);
        assert.ok(!grad.tags.includes('Em breve'), `${curso.id} atualizado não pode ter tag Em breve`);
      } else {
        assert.equal(grad.disponivel, false, `${curso.id} não atualizado deve estar indisponível`);
        assert.equal(grad.emAtualizacao, true, `${curso.id} não atualizado deve exibir Em atualização`);
        assert.ok(grad.tags.includes('Em breve'), `${curso.id} não atualizado deve manter tag Em breve`);
      }
    }
  });

  it('valida casos representativos: EComp, Agronomia, Direito e curso sem curriculo', () => {
    const ecompGrad = obterAplicacoesDoCurso(obterCursoPorId('ecomp')).find((a) => a.id === 'graduacao');
    const agroGrad = obterAplicacoesDoCurso(obterCursoPorId('agronomia')).find((a) => a.id === 'graduacao');
    const dirGrad = obterAplicacoesDoCurso(obterCursoPorId('direito')).find((a) => a.id === 'graduacao');
    const dirMat = obterAplicacoesDoCurso(obterCursoPorId('direito')).find((a) => a.id === 'materiais');

    assert.equal(ecompGrad.emAtualizacao, false);
    assert.deepEqual(ecompGrad.tags, ['Fluxograma']);

    assert.equal(agroGrad.emAtualizacao, false);
    assert.deepEqual(agroGrad.tags, ['Fluxograma']);
    assert.ok(agroGrad.descricao.includes('Agronomia'));

    assert.equal(dirGrad.emAtualizacao, false);
    assert.deepEqual(dirGrad.tags, ['Fluxograma']);
    assert.ok(dirGrad.descricao.includes('Direito'));

    assert.equal(dirMat.emAtualizacao, false);
    assert.equal(dirMat.emManutencao, true);
    assert.deepEqual(dirMat.tags, ['Materiais', 'Colaborativo']);
    assert.ok(dirMat.descricao.includes('Direito'));

    const cursoSemRecurso = {
      id: 'teste-indisponivel',
      nome: 'Curso Teste',
      recursos: { grade: false, graduacao: false, materiais: false, avaliacao: false },
    };
    const gradIndisp = obterAplicacoesDoCurso(cursoSemRecurso).find((a) => a.id === 'graduacao');
    assert.equal(gradIndisp.emAtualizacao, true);
    assert.ok(gradIndisp.tags.includes('Em breve'));
  });
});
