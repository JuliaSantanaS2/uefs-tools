import { esc } from '../../../shared/dom.js';
import { icone } from '../../../shared/icons.js';
import { toast } from '../../../shared/toast.js';
import { CURSOS_UEFS, obterCursoAtivo, obterCursoPorId } from '../../../core/cursos.js';
import {
  CATEGORIAS_MATERIAIS,
  MAX_TAMANHO_ARQUIVO_MB_PADRAO,
  UNIDADES_MATERIAIS,
  aplicarEmLote,
  calcularStatusCategorizacao,
  criarLinhaLote,
  validarArquivoMaterial,
  validarPeriodoLetivo,
  validarUrlMaterial,
} from '../domain/materiaisSchema.js';
import { formatarTamanho } from '../domain/classifier.js';
import { enviarMaterialBanco } from '../data/materiaisApi.js';

/**
 * Modal de envio múltiplo para o Banco de Materiais:
 * - Seleção múltipla / Drag & Drop
 * - Barra "Aplicar a todos" / "Aplicar às marcadas"
 * - Tabela com edição individual por linha (título, curso, disciplina, período, unidade, categoria)
 * - Modo rápido "Enviar sem categoria (ajudar depois)"
 */
export function abrirModalContribuir({ disciplinas = [], aoConcluir } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal modal--contribuir-lote';
  dialog.setAttribute('aria-labelledby', 'contrib-titulo');
  document.body.appendChild(dialog);

  const cursoAtivo = obterCursoAtivo();
  let linhas = [];
  const urlsLocais = new Map();
  let enviando = false;
  let erroGeral = '';

  const barra = {
    curso_slug: cursoAtivo?.id || 'ecomp',
    disciplina_codigo: '',
    periodo_letivo: '',
    unidade: '',
    categoria: '',
  };

  const cacheDisciplinasPorCurso = new Map();

  async function carregarDisciplinasCurso(cursoId) {
    if (!cursoId) return [];
    if (cacheDisciplinasPorCurso.has(cursoId)) {
      return cacheDisciplinasPorCurso.get(cursoId);
    }
    const curso = obterCursoPorId(cursoId);
    const url = curso?.curriculo?.url;
    if (!url) {
      cacheDisciplinasPorCurso.set(cursoId, []);
      return [];
    }
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const lista = (json.disciplinas ?? [])
        .map((d) => ({
          codigo: String(d.codigo || '').trim(),
          nome: String(d.nome || '').trim(),
        }))
        .filter((d) => d.codigo);
      cacheDisciplinasPorCurso.set(cursoId, lista);
      return lista;
    } catch {
      cacheDisciplinasPorCurso.set(cursoId, []);
      return [];
    }
  }

  async function garantirDisciplinasCursos(cursoIds) {
    const pendentes = [...new Set(cursoIds.filter(Boolean))].filter(
      (id) => !cacheDisciplinasPorCurso.has(id)
    );
    if (!pendentes.length) return;
    await Promise.all(pendentes.map((id) => carregarDisciplinasCurso(id)));
    render();
  }

  function opcoesDatalistCursoHtml(cursoId) {
    const lista = cacheDisciplinasPorCurso.get(cursoId);
    if (Array.isArray(lista) && lista.length) {
      return lista
        .map((d) => `<option value="${esc(d.codigo)}">${esc(d.codigo)} — ${esc(d.nome)}</option>`)
        .join('');
    }
    return disciplinas.map((d) => `<option value="${esc(d)}"></option>`).join('');
  }

  function limparUrls() {
    for (const u of urlsLocais.values()) URL.revokeObjectURL(u);
    urlsLocais.clear();
  }

  function adicionarArquivos(fileList) {
    const arquivos = Array.from(fileList ?? []);
    if (!arquivos.length) return;
    erroGeral = '';
    const erros = [];

    for (const arq of arquivos) {
      const valid = validarArquivoMaterial(arq, { maxTamanhoMb: MAX_TAMANHO_ARQUIVO_MB_PADRAO });
      if (!valid.ok) {
        erros.push(valid.motivo);
        continue;
      }
      const id = `l-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const linha = criarLinhaLote(arq, { curso_slug: barra.curso_slug }, id);
      urlsLocais.set(id, URL.createObjectURL(arq));
      linhas.push(linha);
    }

    if (erros.length) {
      erroGeral = erros.slice(0, 3).join(' ');
    }
    render();
  }

  function adicionarLink(urlBruta, tituloBruto = '') {
    const valid = validarUrlMaterial(urlBruta);
    if (!valid.ok) {
      erroGeral = valid.motivo;
      render();
      return false;
    }
    erroGeral = '';
    const id = `l-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const linha = criarLinhaLote(
      { tipo: 'link', url: valid.url, titulo: tituloBruto || valid.url },
      { curso_slug: barra.curso_slug },
      id
    );
    linhas.push(linha);
    render();
    return true;
  }

  function lerBarraDoDom() {
    barra.curso_slug = dialog.querySelector('#lote-curso')?.value || barra.curso_slug;
    barra.disciplina_codigo = dialog.querySelector('#lote-disc')?.value ?? barra.disciplina_codigo;
    barra.periodo_letivo = dialog.querySelector('#lote-periodo')?.value ?? barra.periodo_letivo;
    barra.unidade = dialog.querySelector('#lote-unidade')?.value ?? barra.unidade;
    barra.categoria = dialog.querySelector('#lote-categoria')?.value ?? barra.categoria;
  }

  function opcoesCursoHtml(selecionado) {
    return CURSOS_UEFS.map(
      (c) => `<option value="${esc(c.id)}" ${c.id === selecionado ? 'selected' : ''}>${esc(c.nome)}</option>`
    ).join('');
  }

  function opcoesUnidadeHtml(selecionado) {
    return `
      <option value="">Unidade…</option>
      ${UNIDADES_MATERIAIS.map(
        (u) =>
          `<option value="${esc(u.id)}" ${u.id === selecionado ? 'selected' : ''}>${esc(u.id === 'geral' ? 'Geral' : u.id)}</option>`
      ).join('')}`;
  }

  function opcoesCategoriaHtml(selecionado) {
    return `
      <option value="">Categoria…</option>
      ${CATEGORIAS_MATERIAIS.map(
        (c) => `<option value="${esc(c.id)}" ${c.id === selecionado ? 'selected' : ''}>${esc(c.nome)}</option>`
      ).join('')}`;
  }

  function render() {
    const temLinhas = linhas.length > 0;
    const qtdMarcadas = linhas.filter((l) => l.marcada).length;
    const qtdPendentes = linhas.filter((l) => l.statusEnvio !== 'concluido').length;

    dialog.innerHTML = `
      <div class="modal__header">
        <div>
          <h2 class="modal__title" id="contrib-titulo">${icone('upload', 'icone-titulo')} Enviar materiais para o acervo</h2>
          <p class="modal__subtitle">Envie um ou vários arquivos de uma vez. Você pode categorizar em lote, ajustar cada linha ou enviar sem categoria para a comunidade ajudar depois.</p>
        </div>
        <button type="button" class="btn btn--icon btn--ghost" data-acao="fechar" aria-label="Fechar" ${enviando ? 'disabled' : ''}>${icone('x')}</button>
      </div>

      <div class="modal__body contrib-lote-body">
        ${erroGeral ? `<p class="contrib-erro" role="alert">${icone('alerta')} <span>${esc(erroGeral)}</span></p>` : ''}

        <div class="contrib-dropzone" id="contrib-dropzone">
          <input type="file" id="contrib-files" accept=".pdf,application/pdf" multiple hidden />
          <p class="contrib-dropzone__texto">
            ${icone('upload')}
            <span>Arraste arquivos PDF aqui ou <button type="button" class="link-btn" data-acao="escolher-arquivos" ${enviando ? 'disabled' : ''}>selecione do computador</button></span>
          </p>
          <small>Apenas arquivos PDF (até ${MAX_TAMANHO_ARQUIVO_MB_PADRAO} MB por arquivo) ou adicione um link abaixo</small>
        </div>

        <div class="contrib-link-add">
          <input type="url" id="contrib-link-url" class="input input--sm" placeholder="Cole um link (https://drive.google.com/..., GitHub, vídeo…)" ${enviando ? 'disabled' : ''} />
          <input type="text" id="contrib-link-titulo" class="input input--sm" placeholder="Título do link (opcional)" ${enviando ? 'disabled' : ''} />
          <button type="button" class="btn btn--sm" data-acao="adicionar-link" ${enviando ? 'disabled' : ''}>
            ${icone('mais')} Adicionar link
          </button>
        </div>

        ${
          temLinhas
            ? `
          <section class="contrib-lote-barra" aria-label="Aplicar metadados em lote">
            <div class="contrib-lote-barra__campos">
              <select id="lote-curso" class="select select--sm" aria-label="Curso para lote">${opcoesCursoHtml(barra.curso_slug)}</select>
              <input type="text" id="lote-disc" class="input input--sm" list="contrib-disc-${esc(barra.curso_slug)}" placeholder="Pesquisar disciplina…" value="${esc(barra.disciplina_codigo)}" maxlength="16" />
              <input type="text" id="lote-periodo" class="input input--sm" placeholder="Período (2025.2)" value="${esc(barra.periodo_letivo)}" maxlength="6" />
              <select id="lote-unidade" class="select select--sm" aria-label="Unidade para lote">${opcoesUnidadeHtml(barra.unidade)}</select>
              <select id="lote-categoria" class="select select--sm" aria-label="Categoria para lote">${opcoesCategoriaHtml(barra.categoria)}</select>
            </div>
            <div class="contrib-lote-barra__acoes">
              <button type="button" class="btn btn--sm" data-acao="aplicar-todos" ${enviando ? 'disabled' : ''}>Aplicar a todos</button>
              <button type="button" class="btn btn--sm" data-acao="aplicar-marcadas" ${enviando || qtdMarcadas === 0 ? 'disabled' : ''}>Aplicar às marcadas (${qtdMarcadas})</button>
            </div>
          </section>

          <div class="contrib-tabela-wrap">
            <table class="contrib-tabela">
              <thead>
                <tr>
                  <th><input type="checkbox" id="lote-check-all" ${qtdMarcadas === linhas.length ? 'checked' : ''} aria-label="Marcar todas" /></th>
                  <th>Arquivo / Título</th>
                  <th>Curso</th>
                  <th>Disciplina</th>
                  <th>Período</th>
                  <th>Unidade</th>
                  <th>Categoria</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${linhas
                  .map((l) => {
                    const urlPreview =
                      l.resultado?.urlVisualizacao ||
                      (l.tipo === 'link' ? l.url : urlsLocais.get(l.id)) ||
                      '';
                    const infoTam =
                      l.tipo === 'link' ? 'Link externo' : formatarTamanho(l.arquivo?.size);
                    const statusCat = calcularStatusCategorizacao(l);
                    const badgeStatus =
                      l.statusEnvio === 'enviando'
                        ? '<span class="badge badge--uefs">Enviando…</span>'
                        : l.statusEnvio === 'concluido'
                          ? `<span class="badge badge--success">${icone('check')} Enviado</span>`
                          : l.statusEnvio === 'erro'
                            ? `<span class="badge badge--danger" title="${esc(l.erro)}">Erro</span>`
                            : statusCat === 'categorizado'
                              ? '<span class="badge">Pronto</span>'
                              : '<span class="badge badge--gold">Sem categoria</span>';

                    return `
                      <tr data-linha-id="${esc(l.id)}" class="is-${esc(l.statusEnvio)}">
                        <td><input type="checkbox" class="lote-check" ${l.marcada ? 'checked' : ''} ${enviando || l.statusEnvio === 'concluido' ? 'disabled' : ''} aria-label="Selecionar ${esc(l.titulo)}" /></td>
                        <td class="contrib-tabela__arq">
                          <input type="text" class="input input--sm" data-campo="titulo" value="${esc(l.titulo)}" ${enviando || l.statusEnvio === 'concluido' ? 'disabled' : ''} />
                          <div class="contrib-tabela__meta">
                            <span>${esc(infoTam)}</span>
                            ${
                              urlPreview
                                ? `<a href="${esc(urlPreview)}" target="_blank" rel="noopener noreferrer">Prévia ${icone('externo')}</a>`
                                : ''
                            }
                          </div>
                          ${l.erro ? `<small class="contrib-tabela__erro">${esc(l.erro)}</small>` : ''}
                        </td>
                        <td><select class="select select--sm" data-campo="curso_slug" ${enviando || l.statusEnvio === 'concluido' ? 'disabled' : ''}>${opcoesCursoHtml(l.curso_slug)}</select></td>
                        <td><input type="text" class="input input--sm" data-campo="disciplina_codigo" list="contrib-disc-${esc(l.curso_slug)}" placeholder="Pesquisar disciplina…" value="${esc(l.disciplina_codigo)}" maxlength="16" ${enviando || l.statusEnvio === 'concluido' ? 'disabled' : ''} /></td>
                        <td><input type="text" class="input input--sm" data-campo="periodo_letivo" placeholder="2025.2" value="${esc(l.periodo_letivo)}" maxlength="6" ${enviando || l.statusEnvio === 'concluido' ? 'disabled' : ''} /></td>
                        <td><select class="select select--sm" data-campo="unidade" ${enviando || l.statusEnvio === 'concluido' ? 'disabled' : ''}>${opcoesUnidadeHtml(l.unidade)}</select></td>
                        <td><select class="select select--sm" data-campo="categoria" ${enviando || l.statusEnvio === 'concluido' ? 'disabled' : ''}>${opcoesCategoriaHtml(l.categoria)}</select></td>
                        <td>${badgeStatus}</td>
                        <td>
                          <button type="button" class="btn btn--icon btn--sm btn--ghost" data-acao="remover-linha" title="Remover da fila" ${enviando || l.statusEnvio === 'concluido' ? 'disabled' : ''}>${icone('lixeira')}</button>
                        </td>
                      </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
          `
            : ''
        }

        ${[...new Set([barra.curso_slug, ...linhas.map((l) => l.curso_slug)])]
          .filter(Boolean)
          .map(
            (cursoId) => `
              <datalist id="contrib-disc-${esc(cursoId)}">
                ${opcoesDatalistCursoHtml(cursoId)}
              </datalist>`
          )
          .join('')}
      </div>

      <div class="modal__footer contrib-lote-footer">
        <button type="button" class="btn btn--ghost" data-acao="fechar" ${enviando ? 'disabled' : ''}>Fechar</button>
        ${
          temLinhas && qtdPendentes > 0
            ? `
          <div class="contrib-lote-footer__dir">
            <button type="button" class="btn" data-acao="enviar-sem-categoria" ${enviando ? 'disabled' : ''}>
              Enviar sem categoria (ajudar depois)
            </button>
            <button type="button" class="btn btn--primary" data-acao="enviar-lote" ${enviando ? 'disabled' : ''}>
              ${icone('upload')} Enviar (${qtdPendentes})
            </button>
          </div>`
            : ''
        }
      </div>
    `;
  }

  async function executarEnvio({ forcarSemCategoria = false } = {}) {
    if (enviando) return;
    erroGeral = '';

    const pendentes = linhas.filter((l) => l.statusEnvio !== 'concluido');
    if (!pendentes.length) return;

    if (!forcarSemCategoria) {
      for (const l of pendentes) {
        if (l.periodo_letivo && !validarPeriodoLetivo(l.periodo_letivo).ok) {
          erroGeral = `Corrija o período letivo de "${l.titulo}" (formato AAAA.1 ou AAAA.2).`;
          render();
          return;
        }
      }
    }

    enviando = true;
    let sucessos = 0;
    let falhas = 0;

    for (const linha of pendentes) {
      linha.statusEnvio = 'enviando';
      linha.erro = '';
      render();

      const payload = forcarSemCategoria
        ? {
            ...linha,
            disciplina_codigo: '',
            periodo_letivo: '',
            unidade: '',
            categoria: '',
          }
        : linha;

      try {
        const criado = await enviarMaterialBanco(payload);
        linha.statusEnvio = 'concluido';
        linha.resultado = criado;
        sucessos++;
      } catch (err) {
        linha.statusEnvio = 'erro';
        linha.erro = err.message || 'Falha no envio.';
        falhas++;
      }
      render();
    }

    enviando = false;
    render();

    if (sucessos > 0) {
      aoConcluir?.();
    }
    if (falhas === 0 && sucessos > 0) {
      toast(`${sucessos} arquivo(s) enviado(s) com sucesso!`, 'success');
    } else if (falhas > 0) {
      toast(`${sucessos} enviado(s), ${falhas} com erro.`, 'warning', 4500);
    }
  }

  dialog.addEventListener('change', (e) => {
    if (e.target.id === 'contrib-files') {
      adicionarArquivos(e.target.files);
      return;
    }
    if (e.target.id === 'lote-curso') {
      lerBarraDoDom();
      garantirDisciplinasCursos([barra.curso_slug]);
      render();
      return;
    }
    if (e.target.id === 'lote-check-all') {
      const marcar = e.target.checked;
      linhas = linhas.map((l) => (l.statusEnvio === 'concluido' ? l : { ...l, marcada: marcar }));
      render();
      return;
    }
    const tr = e.target.closest('tr[data-linha-id]');
    if (!tr) return;
    const linha = linhas.find((l) => l.id === tr.dataset.linhaId);
    if (!linha) return;

    if (e.target.classList.contains('lote-check')) {
      linha.marcada = e.target.checked;
      render();
      return;
    }
    const campo = e.target.dataset.campo;
    if (campo) {
      linha[campo] = e.target.value;
      if (campo === 'curso_slug') {
        garantirDisciplinasCursos([linha.curso_slug]);
      }
      if (campo !== 'titulo') render();
    }
  });

  dialog.addEventListener('input', (e) => {
    const tr = e.target.closest('tr[data-linha-id]');
    if (!tr) return;
    const linha = linhas.find((l) => l.id === tr.dataset.linhaId);
    const campo = e.target.dataset.campo;
    if (linha && campo) {
      linha[campo] = e.target.value;
    }
  });

  dialog.addEventListener('click', (e) => {
    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (e.target === dialog && !enviando) {
      dialog.close();
      return;
    }
    if (acao === 'fechar' && !enviando) {
      dialog.close();
    } else if (acao === 'escolher-arquivos') {
      dialog.querySelector('#contrib-files')?.click();
    } else if (acao === 'adicionar-link') {
      const urlEl = dialog.querySelector('#contrib-link-url');
      const titEl = dialog.querySelector('#contrib-link-titulo');
      if (adicionarLink(urlEl?.value, titEl?.value)) {
        if (urlEl) urlEl.value = '';
        if (titEl) titEl.value = '';
      }
    } else if (acao === 'aplicar-todos') {
      lerBarraDoDom();
      linhas = aplicarEmLote(linhas, barra, { apenasMarcadas: false });
      render();
    } else if (acao === 'aplicar-marcadas') {
      lerBarraDoDom();
      linhas = aplicarEmLote(linhas, barra, { apenasMarcadas: true });
      render();
    } else if (acao === 'remover-linha') {
      const tr = e.target.closest('tr[data-linha-id]');
      if (tr) {
        const id = tr.dataset.linhaId;
        if (urlsLocais.has(id)) {
          URL.revokeObjectURL(urlsLocais.get(id));
          urlsLocais.delete(id);
        }
        linhas = linhas.filter((l) => l.id !== id);
        render();
      }
    } else if (acao === 'enviar-lote') {
      executarEnvio({ forcarSemCategoria: false });
    } else if (acao === 'enviar-sem-categoria') {
      executarEnvio({ forcarSemCategoria: true });
    }
  });

  dialog.addEventListener('dragover', (e) => {
    if (e.target.closest('#contrib-dropzone')) {
      e.preventDefault();
      dialog.querySelector('#contrib-dropzone')?.classList.add('is-over');
    }
  });

  dialog.addEventListener('dragleave', (e) => {
    if (e.target.closest('#contrib-dropzone')) {
      dialog.querySelector('#contrib-dropzone')?.classList.remove('is-over');
    }
  });

  dialog.addEventListener('drop', (e) => {
    if (e.target.closest('#contrib-dropzone')) {
      e.preventDefault();
      dialog.querySelector('#contrib-dropzone')?.classList.remove('is-over');
      adicionarArquivos(e.dataTransfer?.files);
    }
  });

  dialog.addEventListener('close', () => {
    limparUrls();
    dialog.remove();
  });

  render();
  garantirDisciplinasCursos([barra.curso_slug]);
  dialog.showModal();
  return () => dialog.open && !enviando && dialog.close();
}
