/**
 * report.js — página "Relatórios": configuração, filtros e resumo ao vivo.
 * A montagem do PDF fica em report-pdf.js.
 */
(function () {
  const { $, $$, esc, fmtNum, fmtDate, norm } = U;

  const MINUSC = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o']);

  /** "SÃO LOURENÇO" -> "São Lourenço" (só converte textos todos em maiúsculas). */
  function titulo(s) {
    s = String(s || '').trim();
    if (!s || s !== s.toUpperCase() || !/[A-ZÀ-Ý]/.test(s)) return s;
    return s.toLowerCase().split(' ').map((w, i) => {
      if (i > 0 && MINUSC.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }

  const Report = {
    titulo,
    cfg: null,

    padrao() {
      return {
        titulo: '', abertura: '',
        regioes: [], bairros: [], subcats: [], situacoes: [],
        de: '', ate: '', base: 'protocolo', q: '',
        secoes: { situacao: true, subcat: true, regioes: true, bairros: true, logradouros: true, tabela: true },
        ordem: 'data-asc', colNum: 'seq'
      };
    },

    /** Logradouro = trecho do ENDEREÇO MAPS antes da primeira vírgula (sem o número). */
    logradouro(r) {
      const e = String(r.enderecoMaps || '').trim();
      if (!e) return '';
      return titulo(e.split(',')[0].replace(/\s+/g, ' ').trim());
    },

    dataRef(r, base) { return base === 'siscam' ? r.dataSiscam : r.dataProtocolo; },

    /** Aplica a configuração à base e devolve as indicações do relatório. */
    filtrar(cfg) {
      const tokens = norm(cfg.q || '').split(' ').filter(Boolean);
      const lista = Repo.registros.filter(r => {
        if (cfg.regioes.length && !cfg.regioes.includes(r.regiao || '__vazio')) return false;
        if (cfg.bairros.length && !cfg.bairros.includes(r.bairro || '__vazio')) return false;
        if (cfg.subcats.length && !cfg.subcats.includes(r.subcategoria || '__vazio')) return false;
        if (cfg.situacoes.length && !cfg.situacoes.includes(r.situacao)) return false;
        if (cfg.de || cfg.ate) {
          const d = (this.dataRef(r, cfg.base) || '').slice(0, 10);
          if (!d) return false;
          if (cfg.de && d < cfg.de) return false;
          if (cfg.ate && d > cfg.ate) return false;
        }
        for (const t of tokens) if (!r._busca.includes(t)) return false;
        return true;
      });
      return this.ordenar(lista, cfg);
    },

    ordenar(lista, cfg) {
      const t = (a, b) => String(a || '').localeCompare(String(b || ''), 'pt-BR', { numeric: true });
      const d = r => this.dataRef(r, cfg.base) || r.dataSiscam || r.dataProtocolo || '';
      const f = {
        'data-asc': (a, b) => (d(a) === '' ? 1 : d(b) === '' ? -1 : t(d(a), d(b))) || t(a.controle, b.controle),
        'data-desc': (a, b) => (d(a) === '' ? 1 : d(b) === '' ? -1 : t(d(b), d(a))) || t(b.controle, a.controle),
        'controle': (a, b) => t(a.controle, b.controle),
        'endereco': (a, b) => t(this.logradouro(a), this.logradouro(b)) || t(a.enderecoMaps, b.enderecoMaps),
        'bairro': (a, b) => t(a.bairro, b.bairro) || t(a.controle, b.controle),
        'situacao': (a, b) => t(a.situacao, b.situacao) || t(a.controle, b.controle)
      }[cfg.ordem] || (() => 0);
      return lista.slice().sort(f);
    },

    /** Título automático conforme os filtros escolhidos. */
    tituloAuto(cfg) {
      const nomes = cfg.bairros.filter(b => b !== '__vazio').map(titulo);
      let t;
      if (nomes.length === 1) t = nomes[0];
      else if (nomes.length === 2 || nomes.length === 3) t = nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
      else if (nomes.length > 3) t = 'Bairros selecionados';
      else if (cfg.regioes.filter(x => x !== '__vazio').length) {
        const rg = cfg.regioes.filter(x => x !== '__vazio').map(x => 'Região ' + x);
        t = rg.length <= 2 ? rg.join(' e ') : 'Regiões selecionadas';
      } else t = 'Indicações do mandato';
      const subs = cfg.subcats.filter(s => s !== '__vazio');
      if (subs.length && subs.length <= 2) t += ' · ' + subs.join(' e ');
      return t;
    },

    /* ---------------- Interface ---------------- */

    init() {
      this.cfg = this.padrao();
      $('#page-relatorios').innerHTML = `
        <header class="page-head"><div><h1>Relatórios em PDF</h1><p class="lede">Escolha os filtros e as seções, confira o resumo e gere o relatório no padrão institucional do mandato.</p></div></header>
        <div class="rep-grid">
          <div>
            <section class="card">
              <h2 class="card-title">1. Quais indicações entram</h2>
              <div class="rep-fields">
                <div class="ms" data-k="regioes"><label>Região<select></select></label><div class="chips"></div></div>
                <div class="ms" data-k="bairros"><label>Bairro<select></select></label><div class="chips"></div></div>
                <div class="ms" data-k="subcats"><label>Subcategoria (assunto)<select></select></label><div class="chips"></div></div>
                <div class="ms" data-k="situacoes"><label>Situação<select></select></label><div class="chips"></div></div>
                <label>Palavra-chave (rua, assunto…)<input id="r-q" type="text" placeholder="ex.: genserico"></label>
                <label>Data de referência
                  <select id="r-base"><option value="protocolo">Data de protocolo</option><option value="siscam">Data de ingresso (SISCAM)</option></select></label>
                <div class="two"><label>De<input type="date" id="r-de"></label><label>Até<input type="date" id="r-ate"></label></div>
              </div>
            </section>
            <section class="card">
              <h2 class="card-title">2. Conteúdo do relatório</h2>
              <div class="rep-fields">
                <label class="wide">Título <input id="r-titulo" type="text" placeholder="(automático conforme os filtros)"></label>
                <label class="wide">Texto de abertura (opcional — substitui o texto automático)
                  <textarea id="r-abertura" rows="3" class="inp" placeholder="Deixe em branco para gerar automaticamente a partir dos dados."></textarea></label>
                <fieldset class="checks wide"><legend>Seções</legend>
                  <label class="ck"><input type="checkbox" data-s="situacao" checked> Situação das indicações</label>
                  <label class="ck"><input type="checkbox" data-s="subcat" checked> Distribuição por subcategoria</label>
                  <label class="ck"><input type="checkbox" data-s="regioes" checked> Indicações por região <small>(se houver mais de uma)</small></label>
                  <label class="ck"><input type="checkbox" data-s="bairros" checked> Indicações por bairro <small>(se houver mais de um)</small></label>
                  <label class="ck"><input type="checkbox" data-s="logradouros" checked> Indicações por logradouro</label>
                  <label class="ck"><input type="checkbox" data-s="tabela" checked> Relação completa das indicações</label>
                </fieldset>
                <label>Ordenar a relação por
                  <select id="r-ordem">
                    <option value="data-asc">Data (mais antigas primeiro)</option><option value="data-desc">Data (mais recentes primeiro)</option>
                    <option value="controle">Nº de controle interno</option><option value="endereco">Logradouro / endereço</option>
                    <option value="bairro">Bairro</option><option value="situacao">Situação</option></select></label>
                <label>Coluna “Nº” da relação
                  <select id="r-colnum"><option value="seq">Sequencial (1, 2, 3…)</option><option value="controle">Nº de controle interno</option></select></label>
              </div>
            </section>
          </div>
          <aside>
            <section class="card rep-side">
              <h2 class="card-title">Resumo</h2>
              <div id="r-resumo"></div>
              <div class="btn-row">
                <button class="btn btn-primary" id="r-gerar" type="button">Gerar relatório PDF</button>
              </div>
              <p class="muted small" id="r-msg">O PDF é gerado no seu navegador, em A4, com a logomarca do mandato.</p>
              <button class="btn btn-ghost btn-sm" id="r-limpar" type="button">Limpar configuração</button>
            </section>
          </aside>
        </div>
        <section class="card" id="r-preview" hidden>
          <div class="card-head"><h2 class="card-title" style="margin:0">Pré-visualização</h2><a class="btn btn-primary btn-sm" id="r-baixar" href="#">Baixar PDF</a></div>
          <iframe id="r-frame" title="Pré-visualização do relatório" class="rep-frame"></iframe>
          <p class="muted small">Se a pré-visualização não aparecer (alguns celulares não exibem PDF incorporado), use “Baixar PDF”.</p>
        </section>`;

      // multisseleção por chips
      $$('.ms').forEach(ms => {
        const k = ms.dataset.k;
        $('select', ms).addEventListener('change', e => {
          const v = e.target.value; e.target.value = '';
          if (v && !this.cfg[k].includes(v)) { this.cfg[k].push(v); this.mudou(); }
        });
        ms.addEventListener('click', e => {
          const b = e.target.closest('button[data-v]'); if (!b) return;
          this.cfg[k] = this.cfg[k].filter(x => x !== b.dataset.v); this.mudou();
        });
      });
      const bind = (id, k, ev) => $(id).addEventListener(ev || 'input', e => { this.cfg[k] = e.target.value; this.mudou(true); });
      bind('#r-q', 'q'); bind('#r-de', 'de', 'change'); bind('#r-ate', 'ate', 'change'); bind('#r-base', 'base', 'change');
      bind('#r-titulo', 'titulo'); bind('#r-abertura', 'abertura'); bind('#r-ordem', 'ordem', 'change'); bind('#r-colnum', 'colNum', 'change');
      $$('input[data-s]').forEach(c => c.addEventListener('change', () => { this.cfg.secoes[c.dataset.s] = c.checked; this.mudou(true); }));
      $('#r-gerar').addEventListener('click', () => this.gerar());
      $('#r-limpar').addEventListener('click', () => { this.cfg = this.padrao(); this.sync(); this.mudou(); $('#r-preview').hidden = true; });
    },

    /** Recarrega as opções dos filtros (chamado quando a base muda). */
    popularFiltros() {
      if (!$('#page-relatorios .ms')) return;
      const R = Repo.registros;
      const preencher = (k, todos, valores, vazioRot) => {
        const sel = $(`.ms[data-k="${k}"] select`);
        sel.innerHTML = `<option value="">${esc(todos)}</option>` +
          (vazioRot ? `<option value="__vazio">${esc(vazioRot)}</option>` : '') +
          valores.map(v => `<option value="${esc(v)}">${esc(k === 'bairros' ? titulo(v) : v)}</option>`).join('');
      };
      preencher('regioes', 'Todas as regiões (adicionar…)', Repo.distintos('regiao'), '(sem bairro informado)');
      preencher('bairros', 'Todos os bairros (adicionar…)', Repo.distintos('bairro'), '(sem bairro informado)');
      preencher('subcats', 'Todas as subcategorias (adicionar…)', Repo.distintos('subcategoria'), '(sem subcategoria)');
      preencher('situacoes', 'Todas as situações (adicionar…)', Repo.distintos('situacao'));
      this.mudou();
    },

    sync() {
      const c = this.cfg;
      $('#r-q').value = c.q; $('#r-de').value = c.de; $('#r-ate').value = c.ate; $('#r-base').value = c.base;
      $('#r-titulo').value = c.titulo; $('#r-abertura').value = c.abertura; $('#r-ordem').value = c.ordem; $('#r-colnum').value = c.colNum;
      $$('input[data-s]').forEach(x => x.checked = c.secoes[x.dataset.s]);
    },

    mudou(soResumo) {
      const c = this.cfg;
      if (!soResumo) {
        $$('.ms').forEach(ms => {
          const k = ms.dataset.k;
          $('.chips', ms).innerHTML = c[k].map(v => `<span class="chip chip-outline">${esc(v === '__vazio' ? (k === 'subcats' ? 'sem subcategoria' : 'sem bairro') : (k === 'bairros' ? titulo(v) : v))}<button type="button" data-v="${esc(v)}" aria-label="Remover">✕</button></span>`).join('');
        });
      }
      const lista = this.filtrar(c);
      const R = Repo.registros;
      const el = $('#r-resumo');
      if (!R.length) { el.innerHTML = '<p class="muted">A base está vazia. Importe o CSV em <a href="#/admin">Administração</a>.</p>'; $('#r-gerar').disabled = true; return; }
      $('#r-gerar').disabled = !lista.length;
      const sit = U.countBy(lista, r => r.situacao);
      const datas = lista.map(r => this.dataRef(r, c.base)).filter(Boolean).sort();
      el.innerHTML = `
        <div class="rep-n"><b>${fmtNum(lista.length)}</b><span>${lista.length === 1 ? 'indicação' : 'indicações'} no relatório <small>(de ${fmtNum(R.length)})</small></span></div>
        ${sit.length ? `<ul class="rep-sit">${sit.map(s => `<li><span class="dot" style="background:${APP_CONFIG.situacaoCores[s.k] || '#5B8DB8'}"></span>${esc(s.k)} <b>${fmtNum(s.n)}</b></li>`).join('')}</ul>` : ''}
        ${datas.length ? `<p class="muted small">Período (${c.base === 'siscam' ? 'ingresso' : 'protocolo'}): ${fmtDate(datas[0])} a ${fmtDate(datas[datas.length - 1])}</p>` : ''}
        ${!lista.length ? '<p class="alert alert-warn">Nenhuma indicação corresponde a esta configuração.</p>' : ''}`;
    },

    gerar() {
      const lista = this.filtrar(this.cfg);
      if (!lista.length) return;
      const btn = $('#r-gerar'); btn.disabled = true; btn.textContent = 'Gerando…';
      setTimeout(() => {
        try {
          const { doc, nome } = ReportPdf.gerar(lista, this.cfg);
          const url = doc.output('bloburl');
          $('#r-preview').hidden = false;
          $('#r-frame').src = url;
          const a = $('#r-baixar'); a.href = url; a.download = nome;
          $('#r-msg').textContent = `Relatório gerado: ${fmtNum(lista.length)} indicações, ${doc.getNumberOfPages()} páginas.`;
          $('#r-preview').scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (e) {
          console.error(e);
          U.toast('Não foi possível gerar o PDF: ' + e.message, 'warn');
        }
        btn.disabled = false; btn.textContent = 'Gerar relatório PDF';
      }, 30);
    }
  };

  window.Report = Report;
})();
