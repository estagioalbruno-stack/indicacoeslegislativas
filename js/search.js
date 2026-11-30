/**
 * search.js — página "Pesquisa": filtros combináveis, tabela paginada e detalhamento.
 * Também expõe Search.filtrar() (motor de filtro) e Search.abrirDetalhe() para outros módulos.
 */
(function () {
  const { $, $$, esc, norm, fmtNum, fmtDate } = U;

  const ESTADO_PADRAO = () => ({
    q: '', numero: '', ano: '', regiao: '', bairro: '', situacao: '', subcategoria: '', membro: '',
    ordem: 'data', dir: 'desc', pagina: 1, porPagina: 25
  });

  const Search = {
    estado: ESTADO_PADRAO(),
    resultado: [],

    /** Motor de filtro: aceita o objeto de filtros e devolve a lista filtrada. */
    filtrar(lista, f) {
      const tokens = norm(f.q || '').split(' ').filter(Boolean);
      const num = (f.numero || '').trim().replace(/\s/g, '');
      const numSemZeros = num.replace(/^0+/, '');
      return lista.filter(r => {
        if (f.ano && String(r.ano) !== String(f.ano)) return false;
        if (f.regiao) { if (f.regiao === '__vazio') { if (r.regiao) return false; } else if (r.regiao !== f.regiao) return false; }
        if (f.bairro) { if (f.bairro === '__vazio') { if (r.bairro) return false; } else if (r.bairro !== f.bairro) return false; }
        if (f.situacao && r.situacao !== f.situacao) return false;
        if (f.subcategoria) { if (f.subcategoria === '__vazio') { if (r.subcategoria) return false; } else if (r.subcategoria !== f.subcategoria) return false; }
        if (f.membro && !r.membros.includes(f.membro)) return false;
        if (f.de && (!r.dataSiscam && !r.dataProtocolo ? true : (r.dataSiscam || r.dataProtocolo).slice(0, 10) < f.de)) return false;
        if (f.ate && (!r.dataSiscam && !r.dataProtocolo ? true : (r.dataSiscam || r.dataProtocolo).slice(0, 10) > f.ate)) return false;
        if (num) {
          const hit = (r.controle && r.controle.replace(/^0+/, '') === numSemZeros) ||
            [r.siscam, r.processo, r.protocolo].some(v => v && v.replace(/\s/g, '').includes(num));
          if (!hit) return false;
        }
        for (const t of tokens) if (!r._busca.includes(t)) return false;
        return true;
      });
    },

    /** Navega para a pesquisa já filtrada (usado pelos gráficos). */
    irPara(filtros) {
      this.estado = { ...ESTADO_PADRAO(), ...filtros };
      this.syncForm();
      this.atualizar();
      location.hash = '#/pesquisa';
    },

    init() {
      const root = $('#page-pesquisa');
      root.innerHTML = `
        <header class="page-head">
          <div><h1>Pesquisa de indicações</h1><p class="lede">Localize indicações por texto, número, bairro, assunto ou situação. Combine quantos filtros quiser.</p></div>
        </header>
        <section class="search-hero card">
          <div class="searchbar">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <input id="f-q" type="search" placeholder="Buscar por palavra: rua, bairro, assunto, ementa, protocolo…" autocomplete="off" aria-label="Busca textual">
            <button class="btn btn-ghost" id="f-limpar" type="button">Limpar filtros</button>
          </div>
          <div class="filters-grid">
            <label>Nº (controle, SISCAM, processo ou protocolo)<input id="f-numero" type="text" inputmode="numeric" placeholder="ex.: 1756 ou 7103/2026"></label>
            <label>Ano<select id="f-ano"></select></label>
            <label>Região<select id="f-regiao"></select></label>
            <label>Bairro<select id="f-bairro"></select></label>
            <label>Assunto (subcategoria)<select id="f-subcategoria"></select></label>
            <label>Situação<select id="f-situacao"></select></label>
            <label>Colaborador<select id="f-membro"></select></label>
          </div>
        </section>
        <section class="card results-card">
          <div class="results-bar">
            <strong id="res-count" aria-live="polite"></strong>
            <div class="results-opts">
              <label>Ordenar por
                <select id="f-ordem">
                  <option value="data">Data de protocolo</option><option value="numero">Número</option>
                  <option value="bairro">Bairro</option><option value="situacao">Situação</option>
                  <option value="progresso">Progresso</option>
                </select>
              </label>
              <button class="btn btn-ghost btn-sm" id="f-dir" type="button" title="Inverter ordem">↓ Decrescente</button>
              <label>Por página
                <select id="f-pp"><option>10</option><option selected>25</option><option>50</option><option>100</option></select>
              </label>
            </div>
          </div>
          <div class="table-wrap"><table class="tbl" id="tbl">
            <thead><tr><th>Nº</th><th>Indicação</th><th>Bairro</th><th>Situação</th><th>Protocolo</th><th>Progresso</th></tr></thead>
            <tbody></tbody></table></div>
          <div class="pager" id="pager"></div>
        </section>`;

      const on = (sel, ev, fn) => $(sel).addEventListener(ev, fn);
      const read = U.debounce(() => { this.lerForm(); this.estado.pagina = 1; this.atualizar(); }, 160);
      on('#f-q', 'input', read); on('#f-numero', 'input', read);
      ['#f-ano', '#f-regiao', '#f-bairro', '#f-subcategoria', '#f-situacao', '#f-membro'].forEach(s => on(s, 'change', read));
      on('#f-ordem', 'change', () => { this.estado.ordem = $('#f-ordem').value; this.atualizar(); });
      on('#f-pp', 'change', () => { this.estado.porPagina = +$('#f-pp').value; this.estado.pagina = 1; this.atualizar(); });
      on('#f-dir', 'click', () => { this.estado.dir = this.estado.dir === 'asc' ? 'desc' : 'asc'; this.atualizar(); });
      on('#f-limpar', 'click', () => { const { ordem, dir, porPagina } = this.estado; this.estado = { ...ESTADO_PADRAO(), ordem, dir, porPagina }; this.syncForm(); this.atualizar(); });
      $('#tbl tbody').addEventListener('click', e => {
        const tr = e.target.closest('tr[data-id]'); if (tr) this.abrirDetalhe(tr.dataset.id);
      });
      $('#tbl tbody').addEventListener('keydown', e => {
        if (e.key === 'Enter') { const tr = e.target.closest('tr[data-id]'); if (tr) this.abrirDetalhe(tr.dataset.id); }
      });
    },

    /** Preenche as opções dos filtros com valores existentes na base. */
    popularFiltros() {
      const R = Repo.registros;
      const opt = (v, t) => `<option value="${esc(v)}">${esc(t == null ? v : t)}</option>`;
      const fill = (sel, todos, valores, extra) => {
        const el = $(sel), atual = el.value;
        el.innerHTML = opt('', todos) + (extra || '') + valores.map(v => opt(v)).join('');
        el.value = atual;
      };
      fill('#f-ano', 'Todos', Repo.distintos('ano').sort((a, b) => b - a));
      fill('#f-regiao', 'Todas', Repo.distintos('regiao'), opt('__vazio', '(sem bairro informado)'));
      fill('#f-bairro', 'Todos', Repo.distintos('bairro'), opt('__vazio', '(sem bairro informado)'));
      fill('#f-subcategoria', 'Todos', Repo.distintos('subcategoria'), opt('__vazio', '(sem subcategoria)'));
      fill('#f-situacao', 'Todas', Repo.distintos('situacao'));
      const membros = new Set(); R.forEach(r => r.membros.forEach(m => membros.add(m)));
      fill('#f-membro', 'Todos', Array.from(membros).sort());
      this.syncForm();
    },

    lerForm() {
      const e = this.estado;
      e.q = $('#f-q').value; e.numero = $('#f-numero').value; e.ano = $('#f-ano').value;
      e.regiao = $('#f-regiao').value; e.bairro = $('#f-bairro').value; e.subcategoria = $('#f-subcategoria').value;
      e.situacao = $('#f-situacao').value; e.membro = $('#f-membro').value;
    },
    syncForm() {
      const e = this.estado;
      const set = (s, v) => { const el = $(s); if (el) el.value = v == null ? '' : v; };
      set('#f-q', e.q); set('#f-numero', e.numero); set('#f-ano', e.ano); set('#f-regiao', e.regiao); set('#f-bairro', e.bairro);
      set('#f-subcategoria', e.subcategoria); set('#f-situacao', e.situacao); set('#f-membro', e.membro);
      set('#f-ordem', e.ordem); set('#f-pp', e.porPagina);
      const d = $('#f-dir'); if (d) d.textContent = e.dir === 'asc' ? '↑ Crescente' : '↓ Decrescente';
    },

    ordenar(lista) {
      const { ordem, dir } = this.estado, m = dir === 'asc' ? 1 : -1;
      const cmpTxt = (a, b) => String(a || '').localeCompare(String(b || ''), 'pt-BR', { numeric: true });
      const key = {
        data: r => r.dataProtocolo || '',
        numero: r => +r.controle || 0,
        bairro: r => r.bairro, situacao: r => r.situacao,
        progresso: r => r.progresso == null ? -1 : r.progresso
      }[ordem];
      return lista.slice().sort((a, b) => {
        const x = key(a), y = key(b);
        // vazios sempre no fim
        if ((x === '' || x === -1) !== (y === '' || y === -1)) return (x === '' || x === -1) ? 1 : -1;
        const c = typeof x === 'number' ? x - y : cmpTxt(x, y);
        return (c || cmpTxt(a.controle, b.controle)) * m;
      });
    },

    /** Recalcula o resultado e redesenha tabela e paginação. */
    atualizar() {
      if (!$('#tbl')) return;
      this.syncForm();
      const R = Repo.registros;
      const filtrado = this.filtrar(R, this.estado);
      this.resultado = this.ordenar(filtrado);
      const total = this.resultado.length, pp = this.estado.porPagina;
      const paginas = Math.max(1, Math.ceil(total / pp));
      if (this.estado.pagina > paginas) this.estado.pagina = paginas;
      const ini = (this.estado.pagina - 1) * pp;
      const pagina = this.resultado.slice(ini, ini + pp);

      $('#res-count').textContent = R.length
        ? `${fmtNum(total)} ${total === 1 ? 'indicação encontrada' : 'indicações encontradas'}${total !== R.length ? ` (de ${fmtNum(R.length)})` : ''}`
        : 'Nenhuma indicação na base';

      const tb = $('#tbl tbody');
      if (!R.length) {
        tb.innerHTML = `<tr><td colspan="6" class="empty">A base está vazia. Importe um arquivo CSV na área <a href="#/admin">Administração</a>.</td></tr>`;
      } else if (!pagina.length) {
        tb.innerHTML = `<tr><td colspan="6" class="empty">Nenhuma indicação corresponde aos filtros. Tente remover algum filtro.</td></tr>`;
      } else {
        tb.innerHTML = pagina.map(r => `
          <tr data-id="${esc(r.id)}" tabindex="0">
            <td class="num">${esc(r.controle || r.numeroTitulo || '—')}${r.urgente ? '<span class="chip chip-urg" title="Marcada como URGENTE">Urgente</span>' : ''}</td>
            <td class="titulo"><span class="t">${esc(r.titulo)}</span>${r.ementa ? `<span class="sub">${esc(r.ementa.slice(0, 130))}${r.ementa.length > 130 ? '…' : ''}</span>` : ''}</td>
            <td>${esc(r.bairro || '—')}${r.subcategoria ? `<span class="sub">${esc(r.subcategoria)}</span>` : ''}</td>
            <td>${Search.chipSituacao(r.situacao)}</td>
            <td class="nowrap">${r.dataProtocolo ? fmtDate(r.dataProtocolo) : '—'}${r.processo ? `<span class="sub">Proc. ${esc(r.processo)}</span>` : ''}</td>
            <td>${Search.barraProgresso(r.progresso)}</td>
          </tr>`).join('');
      }
      this.desenharPaginacao(paginas, total);
    },

    chipSituacao(s) {
      const cor = (APP_CONFIG.situacaoCores[s]) || '#5B8DB8';
      return `<span class="chip" style="--c:${cor}">${esc(s)}</span>`;
    },
    barraProgresso(p) {
      if (p == null) return '<span class="muted">—</span>';
      return `<div class="prog" title="${p}%"><span style="width:${Math.min(100, Math.max(0, p))}%"></span><em>${p}%</em></div>`;
    },

    desenharPaginacao(paginas, total) {
      const el = $('#pager'), p = this.estado.pagina;
      if (total === 0) { el.innerHTML = ''; return; }
      const btn = (n, txt, dis, cur) => `<button type="button" class="pg ${cur ? 'cur' : ''}" data-p="${n}" ${dis ? 'disabled' : ''}>${txt}</button>`;
      let nums = [];
      const add = n => { if (n >= 1 && n <= paginas && !nums.includes(n)) nums.push(n); };
      [1, p - 2, p - 1, p, p + 1, p + 2, paginas].forEach(add);
      nums.sort((a, b) => a - b);
      let html = btn(p - 1, '‹ Anterior', p === 1);
      let last = 0;
      nums.forEach(n => { if (n - last > 1) html += '<span class="gap">…</span>'; html += btn(n, n, false, n === p); last = n; });
      html += btn(p + 1, 'Próxima ›', p === paginas);
      el.innerHTML = html;
      $$('button', el).forEach(b => b.addEventListener('click', () => { this.estado.pagina = +b.dataset.p; this.atualizar(); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
    },

    /* ---------------- Detalhamento ---------------- */

    abrirDetalhe(id, lista) {
      const rec = Repo.porId(id); if (!rec) return;
      const seq = lista || this.resultado;
      const idx = seq.findIndex(r => r.id === id);
      let dlg = $('#dlg-detalhe');
      if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dlg-detalhe'; dlg.className = 'dlg'; document.body.appendChild(dlg); }
      const campo = (rot, val, cls) => `<div class="dl-item ${cls || ''}"><dt>${esc(rot)}</dt><dd>${val ? val : '<span class="muted">—</span>'}</dd></div>`;
      const mapsUrl = rec.enderecoMaps ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(rec.enderecoMaps) : '';
      const fisc = rec.fiscalizacoes.length ? rec.fiscalizacoes.map((d, i) => `${i + 1}ª — ${fmtDate(d, true)}`).join('<br>') : '';
      const rawRows = Object.entries(rec.raw).map(([k, v]) =>
        `<tr><th>${esc(k)}</th><td>${v ? esc(v) : '<span class="muted">(vazio)</span>'}</td></tr>`).join('');

      dlg.innerHTML = `
        <div class="dlg-head">
          <div>
            <span class="eyebrow">Indicação nº ${esc(rec.controle || rec.numeroTitulo || '—')}${rec.urgente ? ' · <b class="urg">URGENTE</b>' : ''}</span>
            <h2>${esc(rec.titulo)}</h2>
            <div class="dlg-chips">${Search.chipSituacao(rec.situacao)}${rec.subcategoria ? `<span class="chip chip-outline">${esc(rec.subcategoria)}</span>` : ''}${rec.regiao ? `<span class="chip" style="--c:${Schema.corRegiao(rec.regiao)}">Região ${esc(rec.regiao)}</span>` : ''}${rec.bairro ? `<span class="chip chip-outline">${esc(rec.bairro)}</span>` : ''}</div>
          </div>
          <button class="icon-btn" id="dlg-x" aria-label="Fechar">✕</button>
        </div>
        <div class="dlg-body">
          <section><h3>Ementa / descrição</h3><div class="longtext">${rec.ementa ? esc(rec.ementa) : '<span class="muted">Sem descrição.</span>'}</div></section>
          <section><h3>Tramitação</h3><dl class="dl">
            ${campo('Nº controle interno', esc(rec.controle))}
            ${campo('Nº SISCAM', esc(rec.siscam))}
            ${campo('Data SISCAM', rec.dataSiscam ? fmtDate(rec.dataSiscam, true) : '')}
            ${campo('Nº processo', esc(rec.processo))}
            ${campo('Nº protocolo', esc(rec.protocolo))}
            ${campo('Data protocolo', rec.dataProtocolo ? fmtDate(rec.dataProtocolo, true) : '')}
            ${campo('Progresso', rec.progresso != null ? Search.barraProgresso(rec.progresso) : '')}
            ${campo('Lista no Trello', esc(rec.lista))}
          </dl></section>
          <section><h3>Localização</h3><dl class="dl">
            ${campo('Região', esc(rec.regiao))}
            ${campo('Bairro', esc(rec.bairro))}
            ${campo('Endereço', esc(rec.enderecoMaps) + (mapsUrl ? ` <a class="lnk" href="${mapsUrl}" target="_blank" rel="noopener">Abrir no Google Maps ↗</a>` : ''), 'wide')}
          </dl></section>
          <section><h3>Acompanhamento</h3><dl class="dl">
            ${campo('Fiscalizações', fisc)}
            ${campo('Início', rec.inicio ? fmtDate(rec.inicio, true) : '')}
            ${campo('Prazo', rec.prazo ? fmtDate(rec.prazo, true) + (rec.prazoConcluido ? ' · concluído' : '') : '')}
            ${campo('Colaboradores', rec.membros.map(m => `<span class="chip chip-outline">${esc(m)}</span>`).join(' '))}
          </dl></section>
          <details class="raw"><summary>Todos os campos originais da planilha (${Object.keys(rec.raw).length})</summary>
            <table class="tbl tbl-raw"><tbody>${rawRows}</tbody></table></details>
        </div>
        <div class="dlg-foot">
          <div class="nav">${idx >= 0 ? `<button class="btn btn-ghost" id="dlg-prev" ${idx === 0 ? 'disabled' : ''}>‹ Anterior</button><span class="muted">${idx + 1} de ${fmtNum(seq.length)}</span><button class="btn btn-ghost" id="dlg-next" ${idx === seq.length - 1 ? 'disabled' : ''}>Próxima ›</button>` : ''}</div>
          ${rec.cardLink ? `<a class="btn btn-ghost" href="${esc(rec.cardLink)}" target="_blank" rel="noopener">Abrir cartão no Trello ↗</a>` : ''}
        </div>`;
      $('#dlg-x', dlg).onclick = () => dlg.close();
      if (idx >= 0) {
        const p = $('#dlg-prev', dlg), n = $('#dlg-next', dlg);
        if (p) p.onclick = () => seq[idx - 1] && Search.abrirDetalhe(seq[idx - 1].id, seq);
        if (n) n.onclick = () => seq[idx + 1] && Search.abrirDetalhe(seq[idx + 1].id, seq);
      }
      dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
      if (!dlg.open) dlg.showModal();
      $('.dlg-body', dlg).scrollTop = 0;
    }
  };

  window.Search = Search;
})();
