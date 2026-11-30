/**
 * app.js — inicialização, navegação por hash (#/visao, #/pesquisa, #/mapa, #/estatisticas, #/admin)
 * e página "Visão geral". Reage automaticamente às mudanças da base (Repo.onChange).
 */
(function () {
  const { $, $$, esc, fmtNum, fmtDate, fmtDateTimeNow, countBy } = U;

  const ROTAS = {
    visao: { page: 'page-visao', titulo: 'Visão geral' },
    pesquisa: { page: 'page-pesquisa', titulo: 'Pesquisa' },
    mapa: { page: 'page-mapa', titulo: 'Mapa' },
    estatisticas: { page: 'page-estatisticas', titulo: 'Estatísticas' },
    relatorios: { page: 'page-relatorios', titulo: 'Relatórios' },
    admin: { page: 'page-admin', titulo: 'Administração' }
  };
  const FILTROS_URL = ['q', 'numero', 'ano', 'regiao', 'bairro', 'situacao', 'subcategoria', 'membro', 'de', 'ate'];

  const App = {
    rota: 'visao',

    async boot() {
      try {
        Search.init(); Charts.initPagina(); MapaPage.init(); Report.init(); Admin.init(); this.initVisao();
        await Repo.init();
        await Publicada.verificar(); // carrega a base publicada no repositório, se houver
      } catch (e) {
        console.error(e);
        $('#boot-error').hidden = false;
        $('#boot-error').innerHTML = `<strong>Não foi possível iniciar o armazenamento local.</strong> ${esc(e.message)}<br>Dica: navegação privada/anônima pode bloquear o IndexedDB. Abra em uma janela normal.`;
      }
      Repo.onChange(() => this.aoMudarBase());
      window.addEventListener('hashchange', () => this.navegar());
      $('#nav-toggle').addEventListener('click', () => document.body.classList.toggle('nav-open'));
      $('#scrim').addEventListener('click', () => document.body.classList.remove('nav-open'));
      this.aoMudarBase(false);
      this.navegar();
    },

    /** Reconstrói tudo que depende dos dados. */
    aoMudarBase(render = true) {
      Search.popularFiltros();
      Charts.popularFiltros();
      Report.popularFiltros();
      this.renderVisao();
      Search.atualizar();
      Charts.atualizar();
      Admin.atualizar();
      this.bannerPublicacao();
      $('#sb-total').textContent = Repo.registros.length ? `${fmtNum(Repo.registros.length)} indicações na base` : 'Base vazia';
    },

    /** Aviso quando existe uma base publicada mais nova e há dados locais ainda não publicados. */
    bannerPublicacao() {
      const el = $('#pub-banner'); if (!el) return;
      const p = Publicada.pendente;
      if (!p) { el.innerHTML = ''; return; }
      el.innerHTML = `<div class="alert alert-warn pub-banner"><div><strong>Há uma base publicada mais nova</strong> (${fmtDateTimeNow(p.geradoEm)}), mas este navegador tem importações que ainda não foram publicadas. Se usar a base publicada, os dados locais serão substituídos.</div>
        <div class="btn-row"><button class="btn btn-primary btn-sm" id="pub-usar" type="button">Usar a base publicada</button><button class="btn btn-ghost btn-sm" id="pub-manter" type="button">Manter meus dados locais</button></div></div>`;
      $('#pub-usar').onclick = async () => { await Publicada.aplicar(p); await Repo.recarregar(); U.toast('Base publicada carregada.', 'ok'); };
      $('#pub-manter').onclick = async () => { await Publicada.manterLocal(); this.bannerPublicacao(); };
    },

    navegar() {
      const h = location.hash.replace(/^#\/?/, '');
      const [nome, query] = h.split('?');
      const rota = ROTAS[nome] ? nome : 'visao';
      this.rota = rota;
      Charts.ctx = rota === 'estatisticas' ? 'estatisticas' : 'visao';
      if (rota === 'pesquisa' && query) {
        const p = new URLSearchParams(query), e = { ...Search.estado, pagina: 1 };
        FILTROS_URL.forEach(k => { e[k] = p.get(k) || ''; });
        Search.estado = e; Search.atualizar();
        history.replaceState(null, '', '#/pesquisa');
      }
      $$('.page').forEach(s => s.hidden = s.id !== ROTAS[rota].page);
      $$('.nav a').forEach(a => a.classList.toggle('active', a.dataset.rota === rota));
      document.title = `${ROTAS[rota].titulo} · Indicações Legislativas · Allan Lyra`;
      document.body.classList.remove('nav-open');
      window.scrollTo(0, 0);
      // gráficos precisam ser redesenhados quando a página fica visível (tamanho correto)
      if (rota === 'estatisticas') Charts.atualizar();
      if (rota === 'visao') this.renderVisao();
    },

    /* ---------------- Visão geral ---------------- */

    initVisao() {
      $('#page-visao').innerHTML = `
        <section class="hero">
          <div class="hero-text">
            <span class="eyebrow">${esc(APP_CONFIG.casa)}</span>
            <h1>Acompanhamento das indicações legislativas</h1>
            <p>Organização, transparência e acompanhamento da atividade parlamentar do mandato do ${esc(APP_CONFIG.mandato)}.</p>
            <form class="hero-search" id="hero-form" role="search">
              <input id="hero-q" type="search" placeholder="Pesquise uma rua, bairro ou assunto…" aria-label="Pesquisar indicações">
              <button class="btn btn-accent" type="submit">Pesquisar</button>
            </form>
          </div>
          <div class="hero-flag" aria-hidden="true"><i></i><i></i></div>
        </section>
        <div id="ov-vazio"></div>
        <section class="kpis" id="ov-kpis"></section>
        <div class="grid-charts" id="ov-charts">
          <section class="card chart-card"><h3>Evolução mensal</h3><p class="hint">Indicações ingressadas por mês</p><div class="chart-box" style="height:260px"><canvas id="ov-mensal"></canvas></div></section>
          <section class="card chart-card"><h3>Situação das indicações</h3><p class="hint">Conforme a lista do Trello</p><div class="chart-box" style="height:260px"><canvas id="ov-situacao"></canvas></div></section>
          <section class="card chart-card"><h3>Indicações por região</h3><p class="hint">Regiões do município — clique para ver as indicações</p><div class="chart-box" style="height:330px"><canvas id="ov-regiao"></canvas></div></section>
          <section class="card chart-card"><h3>Bairros com mais indicações</h3><p class="hint">Top 10 — clique para ver as indicações</p><div class="chart-box"><canvas id="ov-bairros"></canvas></div></section>
        </div>
        <section class="card" id="ov-recentes"></section>`;
      $('#hero-form').addEventListener('submit', e => {
        e.preventDefault();
        Search.irPara({ q: $('#hero-q').value });
      });
    },

    kpi(rot, valor, nota, cls) {
      return `<div class="kpi ${cls || ''}"><span class="kpi-l">${rot}</span><b class="kpi-v">${valor}</b><span class="kpi-n">${nota || ''}</span></div>`;
    },

    renderVisao() {
      if (!$('#ov-kpis')) return;
      const R = Repo.registros;
      const vazio = $('#ov-vazio');
      if (!R.length) {
        vazio.innerHTML = `<section class="card empty-state"><h2>Nenhuma indicação importada ainda</h2><p>Importe o arquivo CSV exportado do Trello na área de Administração para ver os indicadores e gráficos.</p><a class="btn btn-primary" href="#/admin">Ir para a importação</a></section>`;
        $('#ov-kpis').innerHTML = ''; $('#ov-charts').hidden = true; $('#ov-recentes').hidden = true;
        return;
      }
      vazio.innerHTML = ''; $('#ov-charts').hidden = false; $('#ov-recentes').hidden = false;

      const porAno = countBy(R.filter(r => r.ano), r => r.ano).sort((a, b) => a.k - b.k);
      const semAno = R.filter(r => !r.ano).length;
      const bairros = new Set(R.filter(r => r.bairro).map(r => r.bairro));
      const resolvidas = R.filter(r => r.situacao === 'Resolvida').length;
      const urg = R.filter(r => r.urgente).length;

      $('#ov-kpis').innerHTML =
        this.kpi('Total de indicações', fmtNum(R.length), `${fmtNum(resolvidas)} resolvidas (${(resolvidas / R.length * 100).toFixed(1).replace('.', ',')}%)`, 'k-azul') +
        this.kpi('Por ano de ingresso', porAno.length ? `<span class="years">${porAno.map(a => `<span><em>${a.k}</em>${fmtNum(a.n)}</span>`).join('')}</span>` : '—',
          semAno ? `${fmtNum(semAno)} sem data de ingresso` : 'Data do SISCAM', 'k-verde') +
        this.kpi('Bairros contemplados', fmtNum(bairros.size), `em ${new Set(R.filter(r => r.regiao && r.regiao !== APP_CONFIG.regiaoNaoClassificada).map(r => r.regiao)).size} das ${APP_CONFIG.regioes.length} regiões · ${fmtNum(R.filter(r => !r.bairro).length)} sem bairro`, 'k-amarelo') +
        this.kpi('Última atualização', `<span class="sm">${Repo.ultimaAtualizacao ? fmtDateTimeNow(Repo.ultimaAtualizacao) : '—'}</span>`, urg ? `${urg} marcada(s) como urgente` : 'Última importação de CSV', 'k-azul2');

      Charts.evolucaoMensal('ov-mensal', R);
      Charts.porSituacao('ov-situacao', R);
      Charts.distribRegiao('ov-regiao', R);
      Charts.rankingBairros('ov-bairros', R, 10);

      const rec = R.slice().sort((a, b) => (b.dataSiscam || b.dataProtocolo || '').localeCompare(a.dataSiscam || a.dataProtocolo || '')).slice(0, 6);
      $('#ov-recentes').innerHTML = `
        <div class="card-head"><h3>Indicações mais recentes</h3><a class="lnk" href="#/pesquisa">Ver todas →</a></div>
        <ul class="recent">${rec.map(r => `<li data-id="${esc(r.id)}" tabindex="0"><span class="rn">${esc(r.controle || r.numeroTitulo || '—')}</span><span class="rt">${esc(r.titulo)}<small>${esc(r.bairro || 'sem bairro')} · ${fmtDate(r.dataSiscam || r.dataProtocolo)}</small></span>${Search.chipSituacao(r.situacao)}</li>`).join('')}</ul>`;
      $$('#ov-recentes li').forEach(li => {
        const abrir = () => Search.abrirDetalhe(li.dataset.id, rec);
        li.addEventListener('click', abrir); li.addEventListener('keydown', e => { if (e.key === 'Enter') abrir(); });
      });
    }
  };

  document.addEventListener('DOMContentLoaded', () => App.boot());
  window.App = App;
})();
