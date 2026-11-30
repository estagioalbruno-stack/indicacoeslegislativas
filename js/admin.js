/**
 * admin.js — página "Administração": importação com prévia/resumo, histórico,
 * inconsistências, exportação e limpeza da base local.
 * (A lógica de importação está em import.js; aqui fica somente a interface.)
 */
(function () {
  const { $, $$, esc, fmtNum, fmtDate, fmtDateTimeNow } = U;

  const Admin = {
    plano: null,

    init() {
      $('#page-admin').innerHTML = `
        <header class="page-head"><div><h1>Administração</h1><p class="lede">Importe o CSV exportado do Trello (Amazing Fields), confira o resumo das alterações e confirme.</p></div></header>

        <div class="notice">
          <strong>Versão estática.</strong>
          O que você importa fica salvo <u>neste navegador</u> (IndexedDB). Para que <u>outros computadores</u> vejam os mesmos dados, use a seção <b>Publicar para outros computadores</b> abaixo.
          Não há login: esta área não oferece controle de acesso. Para uso compartilhado e seguro, será necessária a futura versão com servidor e banco de dados.
          <span id="adm-storage"></span>
        </div>

        <section class="stat-row" id="adm-stats"></section>

        <section class="card">
          <h2 class="card-title">1. Importar arquivo CSV</h2>
          <div class="drop" id="drop" tabindex="0" role="button" aria-label="Selecionar arquivo CSV">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>
            <p><strong>Arraste o arquivo CSV aqui</strong> ou clique para selecionar</p>
            <p class="muted">Use a exportação padrão do Amazing Fields — sem editar a planilha antes.</p>
            <input type="file" id="file" accept=".csv,text/csv,.txt" hidden>
          </div>
          <div id="imp-area"></div>
        </section>

        <section class="card">
          <h2 class="card-title">2. Publicar para outros computadores</h2>
          <div id="adm-pub-status"></div>
          <p class="muted">Gera um arquivo com a base atual para você enviar ao repositório do GitHub. Depois disso, o site carrega esses dados sozinho em qualquer computador ou celular.</p>
          <label class="ck"><input type="checkbox" id="pub-sem-membros" checked> Remover a coluna “Members” (usuários do Trello) do arquivo publicado</label>
          <div class="btn-row"><button class="btn btn-primary" id="pub-gerar" type="button">Gerar arquivo para publicar</button></div>
          <ol class="pub-passos">
            <li>Clique em <b>Gerar arquivo para publicar</b> (baixa o <code>indicacoes.json</code>).</li>
            <li>No GitHub, abra o repositório e entre na pasta <code>data</code>, depois clique em <b>Add file → Upload files</b>.</li>
            <li>Arraste o <code>indicacoes.json</code> (nome exato; ao atualizar, ele substitui o anterior) e clique em <b>Commit changes</b>.</li>
            <li>Em 1 a 2 minutos o site publicado passa a mostrar os novos dados em todos os computadores (use Ctrl+F5 se não atualizar).</li>
          </ol>
          <p class="muted small">Atenção: em repositório público, o arquivo também é público. Ele contém as indicações (título, ementa, endereço, bairro, números e datas).</p>
        </section>

        <section class="card">
          <h2 class="card-title">Histórico de importações</h2>
          <div id="adm-hist"></div>
        </section>

        <section class="card">
          <h2 class="card-title">Inconsistências nos dados</h2>
          <p class="muted">Verificações automáticas sobre a base atual. São avisos — nada é alterado.</p>
          <div id="adm-inc"></div>
        </section>

        <section class="card">
          <h2 class="card-title">Exportar e limpar</h2>
          <div class="btn-row">
            <button class="btn btn-primary" id="adm-export" type="button">Exportar base em CSV</button>
            <button class="btn btn-danger" id="adm-clear" type="button">Limpar base local…</button>
          </div>
          <p class="muted">A exportação preserva os cabeçalhos e os valores originais do CSV importado. Faça uma exportação antes de limpar a base.</p>
        </section>`;

      const drop = $('#drop'), file = $('#file');
      drop.addEventListener('click', () => file.click());
      drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
      ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
      drop.addEventListener('drop', e => { if (e.dataTransfer.files[0]) this.processar(e.dataTransfer.files[0]); });
      file.addEventListener('change', () => { if (file.files[0]) this.processar(file.files[0]); file.value = ''; });
      $('#adm-export').addEventListener('click', () => {
        if (!Repo.registros.length) return U.toast('A base está vazia — nada para exportar.', 'warn');
        Importer.exportarCSV();
      });
      $('#adm-clear').addEventListener('click', () => this.confirmarLimpeza());
      $('#pub-gerar').addEventListener('click', async () => {
        if (!Repo.registros.length) return U.toast('A base está vazia — nada para publicar.', 'warn');
        const r = await Publicada.gerar({ semColaboradores: $('#pub-sem-membros').checked });
        U.download('indicacoes.json', r.texto, 'application/json;charset=utf-8');
        U.toast(`Arquivo gerado com ${fmtNum(r.total)} indicações. Envie-o para a pasta data/ do repositório.`, 'ok');
        this.atualizar();
      });
    },

    /** Atualiza cartões de status, histórico e inconsistências. */
    async atualizar() {
      if (!$('#adm-stats')) return;
      $('#adm-storage').textContent = ' Armazenamento atual: ' + Repo.adapter.name + '.';
      $('#adm-stats').innerHTML = `
        <div class="stat"><span>Registros na base</span><b>${fmtNum(Repo.registros.length)}</b></div>
        <div class="stat"><span>Última atualização</span><b class="sm">${Repo.ultimaAtualizacao ? fmtDateTimeNow(Repo.ultimaAtualizacao) : 'Nunca importado'}</b></div>
        <div class="stat"><span>Colunas preservadas</span><b>${Repo.headers.length || '—'}</b></div>`;

      const pi = Publicada.info;
      $('#adm-pub-status').innerHTML = pi
        ? `<div class="alert alert-ok">Base publicada encontrada no site: <b>${fmtNum(pi.total)}</b> indicações, gerada em ${fmtDateTimeNow(pi.geradoEm)}${pi.semColaboradores ? ' (sem a coluna Members)' : ''}.</div>`
        : `<div class="alert alert-warn">Nenhuma base publicada encontrada neste site (<code>data/indicacoes.json</code>). Os dados ficam apenas neste navegador até você publicar o arquivo.</div>`;

      const logs = await Repo.historico();
      $('#adm-hist').innerHTML = logs.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Data</th><th>Arquivo</th><th class="r">Linhas</th><th class="r">Novos</th><th class="r">Atualizados</th><th class="r">Ignorados</th><th class="r">Erros</th><th class="r">Total na base</th></tr></thead><tbody>
        ${logs.map(l => `<tr><td class="nowrap">${fmtDateTimeNow(l.data)}</td><td>${esc(l.arquivo)}</td><td class="r">${fmtNum(l.totalLinhas)}</td><td class="r">${fmtNum(l.novos)}</td><td class="r">${fmtNum(l.atualizados)}</td><td class="r">${fmtNum(l.ignorados)}</td><td class="r">${fmtNum(l.erros)}</td><td class="r">${fmtNum(l.totalAposImportar)}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="muted">Nenhuma importação realizada ainda.</p>';

      const inc = Repo.registros.length ? Importer.inconsistencias() : [];
      $('#adm-inc').innerHTML = !Repo.registros.length ? '<p class="muted">Importe dados para ver as verificações.</p>' :
        inc.map(g => `
          <details class="inc ${g.lista.length ? 'has' : 'ok'}">
            <summary><span class="inc-n">${fmtNum(g.lista.length)}</span><span><b>${esc(g.titulo)}</b><small>${esc(g.desc)}</small></span></summary>
            ${g.lista.length ? `<ul class="inc-list">${g.lista.slice(0, 60).map(r => `<li><a href="#" data-id="${esc(r.id)}">${esc(r.controle || r.numeroTitulo || '—')} · ${esc(r.titulo)}</a>${g.id.endsWith('-dup') ? ` <small class="muted">(${esc(g.id === 'siscam-dup' ? r.siscam : r.protocolo)})</small>` : ''}</li>`).join('')}</ul>${g.lista.length > 60 ? `<p class="muted">Mostrando 60 de ${fmtNum(g.lista.length)}.</p>` : ''}` : ''}
          </details>`).join('');
      $$('#adm-inc a[data-id]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); Search.abrirDetalhe(a.dataset.id, []); }));
    },

    /** Lê e analisa o arquivo; mostra o resumo antes de gravar. */
    async processar(file) {
      const area = $('#imp-area');
      area.innerHTML = '<p class="muted">Lendo e analisando o arquivo…</p>';
      try {
        const lido = await Importer.lerArquivo(file);
        await new Promise(r => setTimeout(r, 30)); // deixa a mensagem aparecer
        this.plano = Importer.analisar(lido.texto, lido);
        this.mostrarPlano();
      } catch (e) {
        console.error(e);
        area.innerHTML = `<div class="alert alert-err"><strong>Não foi possível ler o arquivo.</strong> ${esc(e.message)}</div>`;
      }
    },

    mostrarPlano() {
      const p = this.plano, area = $('#imp-area');
      if (p.fatal) { area.innerHTML = `<div class="alert alert-err"><strong>Arquivo não reconhecido.</strong> ${esc(p.fatal)}</div>`; return; }

      const pode = p.novos.length + p.atualizados.length > 0;
      const base = Repo.registros.length;
      const tab = (id, rot, n) => `<button type="button" class="tab" data-tab="${id}">${rot} <span>${fmtNum(n)}</span></button>`;

      area.innerHTML = `
        <div class="imp-head">
          <div><b>${esc(p.arquivo)}</b><span class="muted"> · ${(p.tamanho / 1024).toFixed(0)} KB · ${esc(p.encoding)} · separador: ${esc(p.delimitador)} · ${fmtNum(p.totalLinhas)} linhas de dados · ${p.headers.length} colunas</span></div>
        </div>
        ${p.avisos.map(a => `<div class="alert alert-warn">${esc(a)}</div>`).join('')}
        <div class="summary">
          <div class="sum sum-new"><b>${fmtNum(p.novos.length)}</b><span>novos</span></div>
          <div class="sum sum-upd"><b>${fmtNum(p.atualizados.length)}</b><span>atualizados</span></div>
          <div class="sum sum-same"><b>${fmtNum(p.inalterados.length)}</b><span>sem alteração</span></div>
          <div class="sum sum-ign"><b>${fmtNum(p.ignorados.length)}</b><span>ignorados (fora do escopo/repetidos)</span></div>
          <div class="sum sum-err"><b>${fmtNum(p.erros.length)}</b><span>com erro</span></div>
        </div>
        <p class="after">${base ? `A base tem hoje <b>${fmtNum(base)}</b> registros e passará a ter <b>${fmtNum(p.totalRegistrosAposImportar)}</b>.` : `A base está vazia; após a importação terá <b>${fmtNum(p.totalRegistrosAposImportar)}</b> registros.`}
          ${p.ausentesNoArquivo ? ` Há <b>${fmtNum(p.ausentesNoArquivo)}</b> registros na base que não estão neste arquivo; eles serão <b>mantidos</b>.` : ''}</p>
        <div class="tabs" role="tablist">
          ${tab('previa', 'Prévia do arquivo', Math.min(8, p.totalLinhas))}${tab('colunas', 'Colunas', p.headers.length)}${tab('novos', 'Novos', p.novos.length)}${tab('upd', 'Atualizados', p.atualizados.length)}${tab('ign', 'Ignorados', p.ignorados.length)}${tab('err', 'Erros', p.erros.length)}
        </div>
        <div id="tab-body" class="tab-body"></div>
        <div class="btn-row imp-actions">
          <button class="btn btn-primary" id="imp-ok" type="button" ${pode ? '' : 'disabled'}>${pode ? 'Confirmar importação' : 'Nada a importar'}</button>
          <button class="btn btn-ghost" id="imp-cancel" type="button">Cancelar</button>
        </div>`;

      const corpo = id => {
        const c = $('#tab-body');
        $$('.tab', area).forEach(t => t.classList.toggle('on', t.dataset.tab === id));
        const lista = (arr, fn, vazio) => arr.length ? `<ul class="plain">${arr.slice(0, 100).map(fn).join('')}</ul>${arr.length > 100 ? `<p class="muted">Mostrando 100 de ${fmtNum(arr.length)}.</p>` : ''}` : `<p class="muted">${vazio}</p>`;
        if (id === 'previa') {
          const cols = ['Name', 'List', 'NÚM. SISCAM', 'DATA SISCAM', 'BAIRRO', 'SUBCATEGORIA'].filter(x => p.headers.includes(x));
          c.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr>${cols.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${p.previa.map(r => `<tr>${cols.map(x => `<td>${esc(String(r[x] || '').slice(0, 70))}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="muted">Primeiras ${p.previa.length} linhas do arquivo (colunas principais).</p>`;
        } else if (id === 'colunas') {
          c.innerHTML = `<p><b>${p.colunasReconhecidas.length}</b> colunas reconhecidas e utilizadas. ${p.colunasExtras.length ? `<b>${p.colunasExtras.length}</b> colunas extras serão preservadas e exportadas, mesmo sem uso nos filtros: ` : ''}${p.colunasExtras.map(x => `<code>${esc(x)}</code>`).join(' ')}</p>${p.colunasAusentes.length ? `<div class="alert alert-warn">Colunas esperadas que não vieram no arquivo: ${p.colunasAusentes.map(x => `<code>${esc(window.Schema.COLS[x])}</code>`).join(' ')}</div>` : '<p class="muted">Todas as colunas esperadas estão presentes.</p>'}
            <p class="muted">Cabeçalhos do arquivo: ${p.headers.map(h => `<code>${esc(h.trim())}</code>`).join(' ')}</p>`;
        } else if (id === 'novos') {
          c.innerHTML = lista(p.novos, r => `<li><b>${esc(r.controle || r.numeroTitulo || '—')}</b> ${esc(r.titulo)} <small class="muted">· ${esc(r.bairro || 'sem bairro')} · ${esc(r.situacao)}</small></li>`, 'Nenhum registro novo.');
        } else if (id === 'upd') {
          c.innerHTML = lista(p.atualizados, r => `<li><b>${esc(r.controle || r.numeroTitulo || '—')}</b> ${esc(r.titulo)}
            <ul class="diff">${r._mudancas.filter(m => !['Description'].includes(m.campo) || true).slice(0, 6).map(m => `<li><code>${esc(m.campo)}</code>: <del>${esc(String(m.de).slice(0, 60)) || '(vazio)'}</del> → <ins>${esc(String(m.para).slice(0, 60)) || '(vazio)'}</ins></li>`).join('')}${r._mudancas.length > 6 ? `<li class="muted">… e mais ${r._mudancas.length - 6} campos</li>` : ''}</ul></li>`, 'Nenhum registro existente foi alterado.');
        } else if (id === 'ign') {
          c.innerHTML = lista(p.ignorados, r => `<li>Linha ${r.linha}${r.nome ? ` — ${esc(r.nome.slice(0, 60))}` : ''} <small class="muted">· ${esc(r.motivo)}</small></li>`, 'Nenhuma linha ignorada.') +
            (p.inalterados.length ? `<p class="muted">Além destes, ${fmtNum(p.inalterados.length)} registros já existem na base sem alterações e não serão regravados.</p>` : '');
        } else if (id === 'err') {
          c.innerHTML = lista(p.erros, r => `<li>${esc(r.motivo)}</li>`, 'Nenhum erro encontrado.');
        }
      };
      $$('.tab', area).forEach(t => t.addEventListener('click', () => corpo(t.dataset.tab)));
      corpo(p.atualizados.length ? 'upd' : p.novos.length ? 'novos' : 'previa');
      $('#imp-cancel').addEventListener('click', () => { this.plano = null; area.innerHTML = ''; });
      $('#imp-ok').addEventListener('click', () => this.confirmar());
    },

    async confirmar() {
      const btn = $('#imp-ok'); btn.disabled = true; btn.textContent = 'Importando…';
      try {
        const r = await Importer.confirmar(this.plano);
        this.plano = null;
        $('#imp-area').innerHTML = `
          <div class="alert alert-ok"><strong>Importação concluída</strong> — ${fmtDateTimeNow(new Date().toISOString())}
            <div class="summary mini">
              <div class="sum sum-new"><b>${fmtNum(r.novos)}</b><span>novos</span></div>
              <div class="sum sum-upd"><b>${fmtNum(r.atualizados)}</b><span>atualizados</span></div>
              <div class="sum sum-ign"><b>${fmtNum(r.ignorados)}</b><span>ignorados</span></div>
              <div class="sum sum-err"><b>${fmtNum(r.erros)}</b><span>com erro</span></div>
            </div>
            <p>Linhas identificadas: ${fmtNum(r.totalLinhas)} · Total na base: <b>${fmtNum(r.totalAposImportar)}</b>. Indicadores, gráficos e pesquisa já foram atualizados.</p>
          </div>`;
        U.toast('Importação concluída.', 'ok');
      } catch (e) {
        console.error(e);
        $('#imp-area').innerHTML = `<div class="alert alert-err"><strong>Falha ao gravar.</strong> ${esc(e.message)} Nenhuma alteração foi confirmada.</div>`;
      }
    },

    confirmarLimpeza() {
      if (!Repo.registros.length) return U.toast('A base já está vazia.', 'warn');
      let dlg = $('#dlg-limpar');
      if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dlg-limpar'; dlg.className = 'dlg dlg-sm'; document.body.appendChild(dlg); }
      dlg.innerHTML = `
        <div class="dlg-head"><div><h2>Limpar a base local?</h2></div><button class="icon-btn" id="lp-x" aria-label="Fechar">✕</button></div>
        <div class="dlg-body">
          <p>Isso apagará <b>${fmtNum(Repo.registros.length)} registros</b> e o histórico de importações deste navegador. Esta ação não pode ser desfeita (você poderá reimportar o CSV).</p>
          <p>Digite <b>LIMPAR</b> para confirmar:</p>
          <input id="lp-txt" type="text" autocomplete="off" class="inp">
        </div>
        <div class="dlg-foot"><button class="btn btn-ghost" id="lp-cancel">Cancelar</button><button class="btn btn-danger" id="lp-ok" disabled>Apagar tudo</button></div>`;
      const txt = $('#lp-txt', dlg), ok = $('#lp-ok', dlg);
      txt.addEventListener('input', () => { ok.disabled = txt.value.trim().toUpperCase() !== 'LIMPAR'; });
      $('#lp-x', dlg).onclick = $('#lp-cancel', dlg).onclick = () => dlg.close();
      ok.onclick = async () => { await Repo.limpar(); dlg.close(); $('#imp-area').innerHTML = ''; U.toast('Base local apagada.', 'ok'); };
      dlg.showModal(); txt.focus();
    }
  };

  window.Admin = Admin;
})();
