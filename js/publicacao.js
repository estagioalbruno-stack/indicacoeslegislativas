/**
 * publicacao.js — BASE PUBLICADA (para usar em vários computadores no GitHub Pages).
 *
 * Como funciona:
 *  1. Quem administra importa o CSV normalmente e, em Administração, clica em
 *     "Gerar arquivo para publicar". Baixa o arquivo `indicacoes.json`.
 *  2. Esse arquivo é enviado ao repositório do GitHub, na pasta `data/`.
 *  3. Ao abrir o site, QUALQUER computador procura `data/indicacoes.json` e carrega a base.
 *
 * O arquivo guarda as linhas originais do CSV (raw) + os cabeçalhos; ao carregar, o navegador
 * reprocessa tudo com o mesmo código da importação, então o resultado é idêntico.
 * Quando a hospedagem migrar para PHP/MySQL, este módulo deixa de ser necessário.
 */
(function () {
  const ARQUIVO = 'data/indicacoes.json';
  const VERSAO = 1;

  const P = {
    info: null,       // {geradoEm, total} da base publicada encontrada no site
    pendente: null,   // base publicada mais nova que não foi aplicada (há dados locais não publicados)

    /** Procura a base publicada e a aplica, se for nova e não houver dados locais pendentes. */
    async verificar() {
      this.info = null; this.pendente = null;
      let pub;
      try {
        const r = await fetch(`${ARQUIVO}?t=${Date.now()}`, { cache: 'no-store' });
        if (!r.ok) return;
        pub = await r.json();
      } catch (e) { return; } // sem arquivo, offline ou aberto via file://: segue só com a base local
      if (!pub || pub.versao !== VERSAO || !Array.isArray(pub.rows) || !Array.isArray(pub.headers)) return;
      this.info = { geradoEm: pub.geradoEm, total: pub.rows.length, semColaboradores: !!pub.semColaboradores };

      const atual = await Repo.adapter.getMeta('publicadaEm');
      if (atual === pub.geradoEm) return;                       // já está em dia
      const alterado = await Repo.adapter.getMeta('localAlterado');
      if (Repo.registros.length && alterado) { this.pendente = pub; return; } // protege importações locais ainda não publicadas
      await this.aplicar(pub);
    },

    /** Converte as linhas publicadas em registros (mesmo tratamento da importação). */
    converter(pub) {
      const hm = Schema.mapHeaders(pub.headers);
      const vistos = new Set(), registros = [];
      pub.rows.forEach((row, i) => {
        const res = Schema.normalizeRow(row, hm, i + 2);
        if (res.rec && !vistos.has(res.rec.id)) { vistos.add(res.rec.id); registros.push(res.rec); }
      });
      return registros;
    },

    /** Substitui a base local pela publicada. */
    async aplicar(pub) {
      const registros = this.converter(pub);
      await Repo.substituirBase({
        registros, headers: pub.headers, quando: pub.geradoEm,
        log: { arquivo: 'Base publicada (data/indicacoes.json)', totalLinhas: pub.rows.length, novos: registros.length, atualizados: 0, inalterados: 0, ignorados: pub.rows.length - registros.length, erros: 0, totalAposImportar: registros.length }
      });
      this.pendente = null;
    },

    /** Mantém os dados locais e silencia o aviso até a próxima publicação. */
    async manterLocal() {
      if (this.pendente) await Repo.adapter.setMeta('publicadaEm', this.pendente.geradoEm);
      this.pendente = null;
    },

    /** Gera o texto do arquivo para publicar (e marca a base local como publicada). */
    async gerar({ semColaboradores }) {
      const headers = Repo.headers.length ? Repo.headers : Object.keys((Repo.registros[0] || {}).raw || {});
      const hMembros = headers.find(h => Schema.normHeader(h) === 'members');
      const rows = Repo.registros.slice()
        .sort((a, b) => (a._criadoEm || '').localeCompare(b._criadoEm || ''))
        .map(r => { const o = { ...r.raw }; if (semColaboradores && hMembros) o[hMembros] = ''; return o; });
      const geradoEm = new Date().toISOString();
      const texto = JSON.stringify({ versao: VERSAO, geradoEm, semColaboradores: !!semColaboradores, headers, rows });
      await Repo.marcarPublicada(geradoEm);
      return { texto, geradoEm, total: rows.length };
    }
  };

  window.Publicada = P;
})();
