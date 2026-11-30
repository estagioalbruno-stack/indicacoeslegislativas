/**
 * charts.js — página "Estatísticas" (Chart.js) e gráficos reutilizados na "Visão geral".
 *
 * Todos os números vêm de Repo.registros (nada fictício). Gráficos que dependem de campos
 * inexistentes na planilha exibem um aviso de indisponibilidade.
 * Clicar em uma barra/fatia abre a Pesquisa já filtrada.
 */
(function () {
  const { $, esc, fmtNum, countBy, mesLabel } = U;

  /** Paleta própria: azul institucional (#003366), verde, amarelo e neutros. */
  const PAL = {
    azul: '#003366', azul2: '#2F6AA3', azul3: '#7FA6CC',
    verde: '#1E8A4F', verde2: '#5DB07F', verde3: '#A7D6B8',
    amarelo: '#F2B705', amarelo2: '#F7D56B',
    cinza: '#9AA5B1', texto: '#344054', grade: '#E4E9EE'
  };
  const SEQ = [PAL.azul, PAL.verde, PAL.amarelo, PAL.azul2, PAL.verde2, PAL.azul3, PAL.amarelo2, PAL.verde3];
  const NAO_INFORMADO = 'Não informado';

  if (window.Chart) {
    Chart.defaults.font.family = "'Inter','Segoe UI',system-ui,sans-serif";
    Chart.defaults.color = PAL.texto;
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    Chart.defaults.plugins.tooltip.backgroundColor = '#0B2540';
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
  }

  const Charts = {
    instancias: {},
    filtros: { ano: '', de: '', ate: '', regiao: '', bairro: '', situacao: '', subcategoria: '' },
    ctx: 'visao', // 'estatisticas' => cliques herdam os filtros da página; 'visao' => sem filtros

    /** Filtros herdados pelos cliques (somente na página Estatísticas). */
    filtrosCtx() { return this.ctx === 'estatisticas' ? { ...this.filtros } : {}; },

    destruir(id) { if (this.instancias[id]) { this.instancias[id].destroy(); delete this.instancias[id]; } },

    /** Desenha um gráfico num <canvas id> ou, se não houver dados, mostra mensagem. */
    desenhar(id, cfg, vazioMsg) {
      this.destruir(id);
      const cv = $('#' + id); if (!cv) return;
      const box = cv.parentElement;
      let msg = box.querySelector('.chart-empty'); if (msg) msg.remove();
      if (vazioMsg) {
        cv.style.display = 'none';
        box.insertAdjacentHTML('beforeend', `<div class="chart-empty">${esc(vazioMsg)}</div>`);
        return;
      }
      cv.style.display = '';
      this.instancias[id] = new Chart(cv, cfg);
    },

    /** Agrupa em top N + "Outros". */
    topN(contagem, n) {
      if (contagem.length <= n) return contagem;
      const top = contagem.slice(0, n);
      const resto = contagem.slice(n).reduce((s, x) => s + x.n, 0);
      return top.concat([{ k: 'Outros', n: resto, _outros: true }]);
    },

    /** Barras horizontais clicáveis. `campo` define o filtro aplicado na Pesquisa ao clicar. */
    barrasH(id, contagem, { campo, cor, altura, extra } = {}) {
      if (!contagem.length) return this.desenhar(id, null, 'Sem dados para os filtros selecionados.');
      const cv = $('#' + id);
      cv.parentElement.style.height = (altura || Math.max(200, contagem.length * 28 + 50)) + 'px';
      const total = contagem.reduce((s, x) => s + x.n, 0);
      this.desenhar(id, {
        type: 'bar',
        data: {
          labels: contagem.map(x => x.k),
          datasets: [{
            data: contagem.map(x => x.n),
            backgroundColor: contagem.map(x => x.cor || (x.k === NAO_INFORMADO || x._outros ? PAL.cinza : (cor || PAL.azul))),
            borderRadius: 4, maxBarThickness: 22
          }]
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: c => ` ${fmtNum(c.raw)} indicações (${(c.raw / total * 100).toFixed(1).replace('.', ',')}%)` } }
          },
          scales: {
            x: { grid: { color: PAL.grade }, ticks: { precision: 0 }, beginAtZero: true },
            y: { grid: { display: false }, ticks: { autoSkip: false } }
          },
          onClick: (e, els) => {
            if (!els.length || !campo) return;
            const x = contagem[els[0].index]; if (x._outros) return;
            Charts.abrirPesquisa(campo, x.valor != null ? x.valor : x.k);
          },
          onHover: (e, els) => { e.native.target.style.cursor = (els.length && campo) ? 'pointer' : 'default'; },
          ...(extra || {})
        }
      });
    },

    /** Navega para a Pesquisa com o filtro do gráfico + filtros ativos da página. */
    abrirPesquisa(campo, valor) {
      const filtro = this.filtrosCtx();
      if (valor === NAO_INFORMADO && (campo === 'bairro' || campo === 'subcategoria')) filtro[campo] = '__vazio';
      else filtro[campo] = valor;
      Search.irPara(filtro);
    },

    /* ------------ Gráficos individuais ------------ */

    evolucaoAnual(id, lista) {
      const com = lista.filter(r => r.ano);
      const c = countBy(com, r => r.ano).sort((a, b) => a.k - b.k);
      if (!c.length) return this.desenhar(id, null, 'Sem datas de ingresso nos registros filtrados.');
      this.desenhar(id, {
        type: 'bar',
        data: { labels: c.map(x => String(x.k)), datasets: [{ data: c.map(x => x.n), backgroundColor: [PAL.azul, PAL.verde, PAL.amarelo, PAL.azul2], borderRadius: 6, maxBarThickness: 90 }] },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => ` ${fmtNum(x.raw)} indicações` } } },
          scales: { y: { beginAtZero: true, grid: { color: PAL.grade }, ticks: { precision: 0 } }, x: { grid: { display: false } } },
          onClick: (e, els) => { if (els.length) Charts.abrirPesquisa('ano', String(c[els[0].index].k)); },
          onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
        }
      });
    },

    evolucaoMensal(id, lista) {
      const com = lista.filter(r => r.mes);
      if (!com.length) return this.desenhar(id, null, 'Sem datas de ingresso nos registros filtrados.');
      const m = new Map(com.map(r => [r.mes, 0])); com.forEach(r => m.set(r.mes, m.get(r.mes) + 1));
      // preenche meses sem ocorrência entre o primeiro e o último para não distorcer a linha
      const meses = Array.from(m.keys()).sort();
      const cheio = []; let [y, mo] = meses[0].split('-').map(Number); const [yf, mf] = meses[meses.length - 1].split('-').map(Number);
      while (y < yf || (y === yf && mo <= mf)) { cheio.push(`${y}-${String(mo).padStart(2, '0')}`); mo++; if (mo > 12) { mo = 1; y++; } }
      const dados = cheio.map(k => m.get(k) || 0);
      this.desenhar(id, {
        type: 'line',
        data: {
          labels: cheio.map(mesLabel),
          datasets: [{
            data: dados, borderColor: PAL.azul, backgroundColor: 'rgba(0,51,102,.10)', fill: true, tension: .3,
            pointBackgroundColor: PAL.amarelo, pointBorderColor: PAL.azul, pointRadius: 4, pointHoverRadius: 6, borderWidth: 2.5
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { title: i => i[0].label, label: x => ` ${fmtNum(x.raw)} indicações` } } },
          scales: { y: { beginAtZero: true, grid: { color: PAL.grade }, ticks: { precision: 0 } }, x: { grid: { display: false } } },
          onClick: (e, els) => {
            if (!els.length) return;
            const ym = cheio[els[0].index], [yy, mm] = ym.split('-');
            const ultimo = new Date(+yy, +mm, 0).getDate();
            const base = Charts.filtrosCtx(); delete base.ano;
            Search.irPara({ ...base, de: `${ym}-01`, ate: `${ym}-${ultimo}` });
          },
          onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
        }
      });
    },

    distribBairro(id, lista) {
      const c = countBy(lista.filter(r => r.bairro), r => r.bairro);
      if (!c.length) return this.desenhar(id, null, 'Nenhum bairro informado nos registros filtrados.');
      const t = this.topN(c, 7);
      const cores = [PAL.azul, PAL.verde, PAL.amarelo, PAL.azul2, PAL.verde2, PAL.azul3, PAL.amarelo2, PAL.cinza];
      const total = t.reduce((s, x) => s + x.n, 0);
      this.desenhar(id, {
        type: 'doughnut',
        data: { labels: t.map(x => x.k), datasets: [{ data: t.map(x => x.n), backgroundColor: t.map((x, i) => x._outros ? PAL.cinza : cores[i % cores.length]), borderColor: '#fff', borderWidth: 2 }] },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '58%',
          plugins: { legend: { position: 'right', labels: { boxWidth: 10 } }, tooltip: { callbacks: { label: x => ` ${fmtNum(x.raw)} (${(x.raw / total * 100).toFixed(1).replace('.', ',')}%)` } } },
          onClick: (e, els) => { if (els.length && !t[els[0].index]._outros) Charts.abrirPesquisa('bairro', t[els[0].index].k); },
          onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
        }
      });
    },

    /** Indicações por região (rosca), com as cores de cada região. */
    distribRegiao(id, lista) {
      const c = countBy(lista.filter(r => r.regiao), r => r.regiao);
      if (!c.length) return this.desenhar(id, null, 'Nenhum bairro informado nos registros filtrados.');
      const total = c.reduce((s, x) => s + x.n, 0);
      this.desenhar(id, {
        type: 'doughnut',
        data: { labels: c.map(x => x.k), datasets: [{ data: c.map(x => x.n), backgroundColor: c.map(x => Schema.corRegiao(x.k)), borderColor: '#fff', borderWidth: 2 }] },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '58%',
          plugins: { legend: { position: 'right', labels: { boxWidth: 10 } }, tooltip: { callbacks: { label: x => ` ${fmtNum(x.raw)} (${(x.raw / total * 100).toFixed(1).replace('.', ',')}%)` } } },
          onClick: (e, els) => { if (els.length) Charts.abrirPesquisa('regiao', c[els[0].index].k); },
          onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
        }
      });
    },

    /** Ranking de regiões, informando quantos bairros de cada região foram contemplados. */
    rankingRegioes(id, lista) {
      const c = countBy(lista.filter(r => r.regiao), r => r.regiao).map(x => {
        const bairros = new Set(lista.filter(r => r.regiao === x.k && r.bairro).map(r => r.bairro)).size;
        const tot = Schema.totalBairrosRegiao(x.k);
        return { k: tot ? `${x.k} (${bairros} de ${tot} bairros)` : x.k, valor: x.k, n: x.n, cor: Schema.corRegiao(x.k) };
      });
      this.barrasH(id, c, { campo: 'regiao', altura: Math.max(170, c.length * 40 + 50) });
    },

    /** Situação das indicações em cada região (barras empilhadas). */
    situacaoPorRegiao(id, lista) {
      const regs = countBy(lista.filter(r => r.regiao), r => r.regiao).map(x => x.k);
      if (!regs.length) return this.desenhar(id, null, 'Sem dados para os filtros selecionados.');
      const sits = countBy(lista, r => r.situacao).map(x => x.k);
      this.desenhar(id, {
        type: 'bar',
        data: {
          labels: regs,
          datasets: sits.map(s => ({ label: s, backgroundColor: APP_CONFIG.situacaoCores[s] || PAL.azul3, borderRadius: 3,
            data: regs.map(rg => lista.filter(r => r.regiao === rg && r.situacao === s).length) }))
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: x => ` ${x.dataset.label}: ${fmtNum(x.raw)}` } } },
          scales: { x: { stacked: true, grid: { color: PAL.grade }, ticks: { precision: 0 } }, y: { stacked: true, grid: { display: false } } },
          onClick: (e, els) => { if (els.length) Search.irPara({ ...Charts.filtrosCtx(), regiao: regs[els[0].index], situacao: sits[els[0].datasetIndex] }); },
          onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
        }
      });
    },

    rankingBairros(id, lista, n) {
      const c = countBy(lista.filter(r => r.bairro), r => r.bairro).slice(0, n || 15);
      this.barrasH(id, c, { campo: 'bairro', cor: PAL.verde });
    },

    porSituacao(id, lista) {
      const c = countBy(lista, r => r.situacao);
      if (!c.length) return this.desenhar(id, null, 'Sem dados para os filtros selecionados.');
      const total = lista.length;
      this.desenhar(id, {
        type: 'doughnut',
        data: { labels: c.map(x => x.k), datasets: [{ data: c.map(x => x.n), backgroundColor: c.map(x => APP_CONFIG.situacaoCores[x.k] || PAL.azul3), borderColor: '#fff', borderWidth: 2 }] },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '58%',
          plugins: { legend: { position: 'right', labels: { boxWidth: 10 } }, tooltip: { callbacks: { label: x => ` ${fmtNum(x.raw)} (${(x.raw / total * 100).toFixed(1).replace('.', ',')}%)` } } },
          onClick: (e, els) => { if (els.length) Charts.abrirPesquisa('situacao', c[els[0].index].k); },
          onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
        }
      });
    },

    porSubcategoria(id, lista) {
      const c = countBy(lista, r => r.subcategoria || NAO_INFORMADO);
      // "Não informado" vai para o fim para não esconder as demais categorias
      const ord = c.filter(x => x.k !== NAO_INFORMADO).concat(c.filter(x => x.k === NAO_INFORMADO));
      this.barrasH(id, ord, { campo: 'subcategoria', cor: PAL.azul2 });
    },

    /* ------------ Página Estatísticas ------------ */

    initPagina() {
      const root = $('#page-estatisticas');
      root.innerHTML = `
        <header class="page-head"><div><h1>Estatísticas</h1><p class="lede">Gráficos interativos calculados a partir da base importada. Clique em uma barra ou fatia para ver as indicações correspondentes.</p></div></header>
        <section class="card filters-card">
          <div class="filters-grid filters-grid-6">
            <label>Ano<select id="s-ano"></select></label>
            <label>De<input type="date" id="s-de"></label>
            <label>Até<input type="date" id="s-ate"></label>
            <label>Região<select id="s-regiao"></select></label>
            <label>Bairro<select id="s-bairro"></select></label>
            <label>Situação<select id="s-situacao"></select></label>
            <label>Subcategoria<select id="s-subcategoria"></select></label>
          </div>
          <div class="filters-foot"><span id="s-resumo" class="muted"></span><button class="btn btn-ghost btn-sm" id="s-limpar" type="button">Limpar filtros</button></div>
        </section>
        <div class="grid-charts">
          <section class="card chart-card"><h3>Evolução anual</h3><p class="hint">Por data de ingresso no SISCAM</p><div class="chart-box" style="height:260px"><canvas id="ch-anual"></canvas></div></section>
          <section class="card chart-card"><h3>Evolução mensal</h3><p class="hint">Indicações ingressadas por mês</p><div class="chart-box" style="height:260px"><canvas id="ch-mensal"></canvas></div></section>
          <section class="card chart-card"><h3>Distribuição por região</h3><p class="hint">Regiões do município, conforme o bairro da indicação</p><div class="chart-box" style="height:300px"><canvas id="ch-regiao"></canvas></div></section>
          <section class="card chart-card"><h3>Situação por região</h3><p class="hint">Indicações resolvidas, não resolvidas e demais, em cada região</p><div class="chart-box" style="height:300px"><canvas id="ch-regiao-sit"></canvas></div></section>
          <section class="card chart-card wide"><h3>Ranking de regiões</h3><p class="hint">Número de indicações e de bairros contemplados em cada região</p><div class="chart-box"><canvas id="ch-regiao-rank"></canvas></div></section>
          <section class="card chart-card"><h3>Distribuição por bairro</h3><p class="hint">Principais bairros e demais agrupados</p><div class="chart-box" style="height:300px"><canvas id="ch-bairro-pizza"></canvas></div></section>
          <section class="card chart-card"><h3>Distribuição por situação</h3><p class="hint">Conforme a lista do Trello</p><div class="chart-box" style="height:300px"><canvas id="ch-situacao"></canvas></div></section>
          <section class="card chart-card wide"><h3>Ranking de bairros</h3><p class="hint">15 bairros com mais indicações</p><div class="chart-box"><canvas id="ch-bairro-rank"></canvas></div></section>
          <section class="card chart-card wide"><h3>Distribuição por assunto (subcategoria)</h3><p class="hint">Campo SUBCATEGORIA da planilha; “Não informado” = indicações sem subcategoria</p><div class="chart-box"><canvas id="ch-subcat"></canvas></div></section>
        </div>`;
      const ids = { ano: 's-ano', de: 's-de', ate: 's-ate', regiao: 's-regiao', bairro: 's-bairro', situacao: 's-situacao', subcategoria: 's-subcategoria' };
      Object.entries(ids).forEach(([k, id]) => $('#' + id).addEventListener('change', () => { this.filtros[k] = $('#' + id).value; this.atualizar(); }));
      $('#s-limpar').addEventListener('click', () => { this.filtros = { ano: '', de: '', ate: '', regiao: '', bairro: '', situacao: '', subcategoria: '' }; this.syncForm(); this.atualizar(); });
    },

    popularFiltros() {
      if (!$('#s-ano')) return;
      const opt = (v, t) => `<option value="${esc(v)}">${esc(t == null ? v : t)}</option>`;
      const fill = (id, todos, vals, extra) => { const el = $('#' + id), a = el.value; el.innerHTML = opt('', todos) + (extra || '') + vals.map(v => opt(v)).join(''); el.value = a; };
      fill('s-ano', 'Todos', Repo.distintos('ano').sort((a, b) => b - a));
      fill('s-regiao', 'Todas', Repo.distintos('regiao'), opt('__vazio', '(sem bairro)'));
      fill('s-bairro', 'Todos', Repo.distintos('bairro'), opt('__vazio', '(sem bairro)'));
      fill('s-situacao', 'Todas', Repo.distintos('situacao'));
      fill('s-subcategoria', 'Todas', Repo.distintos('subcategoria'), opt('__vazio', '(sem subcategoria)'));
      this.syncForm();
    },
    syncForm() {
      const f = this.filtros;
      [['ano', 's-ano'], ['de', 's-de'], ['ate', 's-ate'], ['regiao', 's-regiao'], ['bairro', 's-bairro'], ['situacao', 's-situacao'], ['subcategoria', 's-subcategoria']]
        .forEach(([k, id]) => { const el = $('#' + id); if (el) el.value = f[k]; });
    },

    listaFiltrada() { return Search.filtrar(Repo.registros, this.filtros); },

    atualizar() {
      if (!$('#ch-anual')) return;
      const lista = this.listaFiltrada();
      $('#s-resumo').textContent = `${fmtNum(lista.length)} de ${fmtNum(Repo.registros.length)} indicações consideradas`;
      this.evolucaoAnual('ch-anual', lista);
      this.evolucaoMensal('ch-mensal', lista);
      this.distribRegiao('ch-regiao', lista);
      this.situacaoPorRegiao('ch-regiao-sit', lista);
      this.rankingRegioes('ch-regiao-rank', lista);
      this.distribBairro('ch-bairro-pizza', lista);
      this.porSituacao('ch-situacao', lista);
      this.rankingBairros('ch-bairro-rank', lista, 15);
      this.porSubcategoria('ch-subcat', lista);
    }
  };

  window.Charts = Charts;
  window.ChartPalette = PAL;
})();
