/**
 * db-indexeddb.js — ADAPTADOR de armazenamento local (IndexedDB).
 *
 * Implementa o contrato usado por repository.js. Nenhum outro módulo acessa o IndexedDB.
 * Para migrar para PHP/MySQL, basta criar um adaptador com os mesmos métodos (ver db-api.js).
 *
 * Contrato (todos assíncronos):
 *   init()                     abre/cria o banco
 *   getAll()                   -> array de registros
 *   bulkPut(records)           grava/atualiza vários registros (upsert por `id`)
 *   clear()                    apaga todos os registros e o histórico
 *   getMeta(key) / setMeta(key, value)
 *   addLog(entry) / getLogs()  histórico de importações
 */
(function () {
  const DB_NAME = 'indicacoes-allan-lyra';
  const DB_VERSION = 1;
  let db = null;

  const wrap = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  const done = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('Transação abortada')); });

  const A = {
    name: 'IndexedDB (navegador)',
    centralizado: false,

    init() {
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('Este navegador não oferece IndexedDB.'));
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = e => {
          const d = e.target.result;
          if (!d.objectStoreNames.contains('indicacoes')) d.createObjectStore('indicacoes', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
          if (!d.objectStoreNames.contains('importacoes')) d.createObjectStore('importacoes', { keyPath: 'id', autoIncrement: true });
        };
        req.onsuccess = () => { db = req.result; resolve(); };
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('Banco bloqueado por outra aba aberta.'));
      });
    },

    async getAll() { return wrap(db.transaction('indicacoes').objectStore('indicacoes').getAll()); },

    async bulkPut(records) {
      const tx = db.transaction('indicacoes', 'readwrite');
      const st = tx.objectStore('indicacoes');
      records.forEach(r => st.put(r));
      await done(tx);
    },

    async clear() {
      const tx = db.transaction(['indicacoes', 'meta', 'importacoes'], 'readwrite');
      tx.objectStore('indicacoes').clear(); tx.objectStore('meta').clear(); tx.objectStore('importacoes').clear();
      await done(tx);
    },

    async getMeta(key) { return wrap(db.transaction('meta').objectStore('meta').get(key)); },
    async setMeta(key, value) {
      const tx = db.transaction('meta', 'readwrite'); tx.objectStore('meta').put(value, key); await done(tx);
    },

    async addLog(entry) {
      const tx = db.transaction('importacoes', 'readwrite'); tx.objectStore('importacoes').add(entry); await done(tx);
    },
    async getLogs() {
      const all = await wrap(db.transaction('importacoes').objectStore('importacoes').getAll());
      return all.sort((a, b) => (b.data || '').localeCompare(a.data || ''));
    }
  };

  window.DbIndexedDB = A;
})();
