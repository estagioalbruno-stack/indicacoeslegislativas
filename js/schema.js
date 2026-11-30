/**
 * schema.js — modelo de dados e normalização das linhas do CSV (Trello / Amazing Fields).
 *
 * Princípios:
 *  - O CSV ORIGINAL é preservado integralmente em `raw` (todas as colunas, inclusive as vazias).
 *  - Os campos derivados (bairro, ano, situação etc.) servem a pesquisa, filtros e gráficos.
 *  - O identificador único é o link do cartão do Trello (estável e único). O número de controle
 *    interno NÃO é identificador: repete-se entre listas (ex.: 0001 nas "Não urbanísticas" e nas demais).
 */
(function () {
  const U = window.U, CFG = window.APP_CONFIG;
  const S = {};

  /** Mapeamento: chave interna -> nome normalizado da coluna no CSV (sem acentos, minúsculo). */
  const COLS = {
    cardLink: 'card link',
    nome: 'name',
    lista: 'list',
    membros: 'members',
    controle: 'num. controle interno',
    siscam: 'num. siscam',
    dataSiscam: 'data siscam',
    processo: 'num. processo',
    protocolo: 'num. protocolo',
    dataProtocolo: 'data protocolo',
    progresso: 'progresso',
    subcategoria: 'subcategoria',
    enderecoMaps: 'endereco maps',
    bairro: 'bairro',
    fisc1: '1a fiscalizacao',
    fisc2: '2a fiscalizacao',
    fisc3: '3a fiscalizacao',
    labels: 'labels',
    prazo: 'due date',
    prazoConcluido: 'due complete',
    inicio: 'start date',
    descricao: 'description',
    lat: 'latitude',
    lng: 'longitude'
  };

  /** Normaliza o nome de uma coluna (remove emoji/símbolos, º/ª, acentos, espaços). */
  S.normHeader = function (h) {
    return U.norm(String(h).replace(/[^\p{L}\p{N}\s.]/gu, ' ').replace(/[ªº]/g, 'a'))
      .replace(/(\d)\s*a\b/g, '$1a').replace(/\s+/g, ' ').trim();
  };

  /** Constrói {chaveInterna: nomeOriginalDaColuna} a partir dos cabeçalhos do arquivo. */
  S.mapHeaders = function (headers) {
    const byNorm = {};
    headers.forEach(h => { byNorm[S.normHeader(h)] = h; });
    const map = {}, missing = [];
    Object.keys(COLS).forEach(k => {
      const h = byNorm[COLS[k]];
      if (h !== undefined) map[k] = h; else missing.push(k);
    });
    // colunas do arquivo que não têm uso interno (continuam preservadas em `raw`)
    const used = new Set(Object.values(map));
    const extras = headers.filter(h => !used.has(h));
    return { map, missing, extras };
  };

  S.COLS = COLS;

  /** Extrai o código curto do cartão a partir do link do Trello. */
  S.cardId = function (link) {
    const m = String(link || '').match(/trello\.com\/c\/([^\/?#\s]+)/i);
    return m ? m[1] : '';
  };

  /** Remove numeração/prefixos do título: "1756 - PLANTIO..." -> "PLANTIO...". */
  S.tituloLimpo = function (nome) {
    let t = String(nome || '').replace(/\s+/g, ' ').trim();
    const t2 = t.replace(/^\d+\s*(\(\d+\))?\s*[-–]?\s*(indica[cç][aã]o\s*[-–]?\s*)?/i, '').trim();
    return t2 || t;
  };

  /** Limpa o markdown da descrição do Trello para exibição. */
  S.ementaLimpa = function (d) {
    return String(d || '').replace(/\*\*\s*EMENTA:?\s*\*\*/i, '').replace(/\*\*/g, '').replace(/\n{3,}/g, '\n\n').trim();
  };

  const trimv = v => String(v == null ? '' : v).replace(/^[\s\t]+|[\s\t]+$/g, '');

  /**
   * Converte uma linha bruta do CSV em registro normalizado.
   * @returns {{rec?:object, ignore?:string, error?:string}}
   */
  S.normalizeRow = function (row, hm, rowNumber) {
    const g = k => (hm.map[k] !== undefined ? row[hm.map[k]] : '');
    const lista = trimv(g('lista'));
    const nome = trimv(g('nome'));

    if (CFG.listasIgnoradas.includes(lista.toUpperCase())) {
      return { ignore: `Lista "${lista}" não contém indicações` };
    }
    if (!nome && !trimv(g('cardLink'))) return { ignore: 'Linha vazia' };

    let id = S.cardId(g('cardLink'));
    let idTipo = 'trello';
    if (!id) {
      const sis = trimv(g('siscam'));
      if (sis) { id = 'siscam:' + sis; idTipo = 'siscam'; }
      else return { error: `Linha ${rowNumber}: sem "Card Link" e sem "NÚM. SISCAM" — não foi possível identificar o registro` };
    }

    // preserva TODAS as colunas originais (valores aparados)
    const raw = {};
    Object.keys(row).forEach(h => { raw[h] = trimv(row[h]); });

    const avisos = [];
    const dt = (k, label) => {
      const v = g(k), p = U.parseDate(v);
      if (p === null) { avisos.push(`${label} inválida: "${v}"`); return ''; }
      return p;
    };
    const dataSiscam = dt('dataSiscam', 'DATA SISCAM');
    const dataProtocolo = dt('dataProtocolo', 'DATA PROTOCOLO');
    const dataRef = dataSiscam || dataProtocolo || '';

    const progRaw = trimv(g('progresso'));
    const progresso = progRaw !== '' && !isNaN(parseFloat(progRaw.replace(',', '.'))) ? parseFloat(progRaw.replace(',', '.')) : null;

    const membros = trimv(g('membros')).split(/[,;]/).map(s => s.trim()).filter(Boolean);
    const bairro = trimv(g('bairro')).toUpperCase();
    const subcat = trimv(g('subcategoria'));
    const controle = trimv(g('controle'));
    const mNum = nome.match(/^\s*(\d+)/);

    const rec = {
      id, idTipo,
      cardLink: trimv(g('cardLink')),
      nome,
      titulo: S.tituloLimpo(nome),
      lista,
      situacao: CFG.situacaoRotulos[lista.toUpperCase()] || (lista ? lista.charAt(0) + lista.slice(1).toLowerCase() : 'Sem lista'),
      controle,
      numeroTitulo: mNum ? mNum[1] : '',
      siscam: trimv(g('siscam')),
      dataSiscam,
      processo: trimv(g('processo')),
      protocolo: trimv(g('protocolo')),
      dataProtocolo,
      progresso,
      subcategoria: subcat,
      bairro,
      regiao: S.regiaoDe(bairro),
      enderecoMaps: trimv(g('enderecoMaps')),
      fiscalizacoes: ['fisc1', 'fisc2', 'fisc3'].map((k, i) => dt(k, `${i + 1}ª Fiscalização`)).filter(Boolean),
      membros,
      urgente: /urgente/i.test(trimv(g('labels'))),
      labels: trimv(g('labels')),
      prazo: dt('prazo', 'Due Date'),
      prazoConcluido: /^true$/i.test(trimv(g('prazoConcluido'))),
      inicio: dt('inicio', 'Start Date'),
      descricao: trimv(g('descricao')),
      ementa: S.ementaLimpa(g('descricao')),
      lat: trimv(g('lat')), lng: trimv(g('lng')),
      ano: dataRef ? +dataRef.slice(0, 4) : null,
      mes: dataRef ? dataRef.slice(0, 7) : '',
      raw,
      avisos
    };
    rec.hash = U.hash(JSON.stringify(raw));
    rec._busca = U.norm([rec.nome, rec.controle, rec.siscam, rec.processo, rec.protocolo, rec.bairro,
      rec.subcategoria, rec.enderecoMaps, rec.ementa, rec.membros.join(' '), rec.situacao].join(' | '));
    return { rec };
  };

  let _mapaReg = null;
  /** Região do município a partir do bairro (config.regioes). '' se não há bairro. */
  S.regiaoDe = function (bairro) {
    if (!bairro) return '';
    if (!_mapaReg) {
      _mapaReg = new Map();
      CFG.regioes.forEach(r => r.bairros.forEach(b => { const k = U.norm(b); if (!_mapaReg.has(k)) _mapaReg.set(k, r.nome); }));
    }
    return _mapaReg.get(U.norm(bairro)) || CFG.regiaoNaoClassificada;
  };
  S.corRegiao = function (nome) {
    const r = CFG.regioes.find(x => x.nome === nome); return r ? r.cor : '#9AA5B1';
  };
  S.totalBairrosRegiao = function (nome) {
    const r = CFG.regioes.find(x => x.nome === nome);
    return r ? new Set(r.bairros.map(U.norm)).size : 0;
  };

  /** Campos comparados para exibir "o que mudou" no resumo da importação. */
  S.diffRaw = function (oldRaw, newRaw) {
    const out = [];
    const keys = new Set([...Object.keys(oldRaw || {}), ...Object.keys(newRaw || {})]);
    keys.forEach(k => {
      const a = (oldRaw || {})[k] || '', b = (newRaw || {})[k] || '';
      if (a !== b) out.push({ campo: k.trim(), de: a, para: b });
    });
    return out;
  };

  window.Schema = S;
})();
