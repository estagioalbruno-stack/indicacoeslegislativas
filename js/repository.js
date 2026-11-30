/**
 * repository.js — CAMADA DE ACESSO AOS DADOS usada por toda a interface.
 *
 * Os demais módulos (busca, gráficos, importação, administração) falam apenas com `Repo`;
 * nunca com IndexedDB. O adaptador concreto é escolhido por APP_CONFIG.storage.
 * Mantém um cache em memória para tornar pesquisa e gráficos instantâneos e emite eventos
 * quando a base muda, para que indicadores, gráficos e pesquisas se atualizem sozinhos.
 */
(function () {
  const Repo = {
    adapter: null,
    registros: [],        // cache em memória
    headers: [],          // cabeçalhos originais do CSV (para exportação fiel)
    ultimaAtualizacao: null,
    _listeners: [],

    /** Inicializa o adaptador e carrega a base para a memória. */
    async init() {
      const tipo = window.APP_CONFIG.storage;
      this.adapter = tipo === 'api' ? window.DbApi : window.DbIndexedDB;
      await this.adapter.init();
      await this.recarregar(false);
    },

    async recarregar(emitir = true) {
      this.registros = await this.adapter.getAll();
      // a região é derivada do bairro a cada carga: alterar config.regioes vale sem reimportar
      this.registros.forEach(r => { r.regiao = window.Schema.regiaoDe(r.bairro); });
      this.headers = (await this.adapter.getMeta('headers')) || [];
      this.ultimaAtualizacao = (await this.adapter.getMeta('ultimaAtualizacao')) || null;
      if (emitir) this._emit();
    },

    /** Registra função chamada sempre que a base muda. */
    onChange(fn) { this._listeners.push(fn); },
    _emit() { this._listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); },

    /** Retorna um registro pelo id. */
    porId(id) { return this.registros.find(r => r.id === id); },

    /**
     * Aplica o resultado de uma importação (já calculado em import.js).
     * Registros ausentes do arquivo NUNCA são removidos.
     */
    async aplicarImportacao({ novos, atualizados, headers, log }) {
      const agora = new Date().toISOString();
      const lote = [
        ...novos.map(r => ({ ...r, _criadoEm: agora, _atualizadoEm: agora })),
        ...atualizados.map(r => ({ ...r, _atualizadoEm: agora }))
      ];
      if (lote.length) await this.adapter.bulkPut(lote);
      // une cabeçalhos para exportação (nunca perde colunas já vistas)
      const uniao = [...this.headers];
      headers.forEach(h => { if (!uniao.includes(h)) uniao.push(h); });
      await this.adapter.setMeta('headers', uniao);
      await this.adapter.setMeta('ultimaAtualizacao', agora);
      await this.adapter.addLog({ ...log, data: agora });
      await this.adapter.setMeta('localAlterado', true); // há dados locais ainda não publicados
      await this.recarregar();
    },

    /** Substitui toda a base (usado ao carregar a base publicada). */
    async substituirBase({ registros, headers, quando, log }) {
      await this.adapter.clear();
      await this.adapter.bulkPut(registros.map(r => ({ ...r, _criadoEm: quando, _atualizadoEm: quando })));
      await this.adapter.setMeta('headers', headers);
      await this.adapter.setMeta('ultimaAtualizacao', quando);
      await this.adapter.setMeta('publicadaEm', quando);
      await this.adapter.setMeta('localAlterado', false);
      await this.adapter.addLog({ ...log, data: new Date().toISOString() });
      await this.recarregar(false);
    },

    /** Marca a base local como publicada (após gerar o arquivo para o repositório). */
    async marcarPublicada(quando) {
      await this.adapter.setMeta('publicadaEm', quando);
      await this.adapter.setMeta('localAlterado', false);
    },

    async limpar() {
      await this.adapter.clear();
      await this.recarregar();
    },

    async historico() { return this.adapter.getLogs(); },

    /** Valores distintos (ordenados) de um campo, para preencher filtros. */
    distintos(campo, base) {
      const set = new Set();
      (base || this.registros).forEach(r => { const v = r[campo]; if (v !== '' && v != null) set.add(v); });
      return Array.from(set).sort((a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true }));
    }
  };

  window.Repo = Repo;
})();
