/**
 * db-api.js — ADAPTADOR PREPARADO para a futura versão com PHP + MySQL (HostGator).
 *
 * NÃO está ativo na versão estática (config.storage = 'indexeddb').
 * Implementa o mesmo contrato de db-indexeddb.js, trocando o armazenamento local por chamadas HTTP.
 * Os endpoints esperados estão descritos em docs/MIGRACAO.md (e o esquema SQL em docs/schema.sql).
 *
 * Para ativar: em js/config.js defina  storage: 'api'  e  apiBaseUrl: 'https://seudominio.com.br/api'.
 */
(function () {
  const base = () => (window.APP_CONFIG.apiBaseUrl || '/api').replace(/\/$/, '');

  async function http(method, path, body) {
    const r = await fetch(base() + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      credentials: 'include', // sessão/autenticação do servidor
      body: body ? JSON.stringify(body) : undefined
    });
    if (!r.ok) throw new Error(`API ${method} ${path}: ${r.status}`);
    return r.json();
  }

  window.DbApi = {
    name: 'API PHP/MySQL (centralizado)',
    centralizado: true,
    init: async () => { await http('GET', '/ping.php'); },
    getAll: () => http('GET', '/indicacoes.php'),
    bulkPut: records => http('POST', '/indicacoes.php', { registros: records }),
    clear: () => http('DELETE', '/indicacoes.php'),
    getMeta: async key => (await http('GET', '/meta.php?chave=' + encodeURIComponent(key))).valor,
    setMeta: (key, value) => http('PUT', '/meta.php', { chave: key, valor: value }),
    addLog: entry => http('POST', '/importacoes.php', entry),
    getLogs: () => http('GET', '/importacoes.php')
  };
})();
