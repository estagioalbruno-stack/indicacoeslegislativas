/**
 * import.js — LÓGICA de importação de CSV (sem interface).
 *
 * Fluxo:  lerArquivo() -> analisar() -> (usuário confere o resumo) -> Repo.aplicarImportacao()
 *
 * Regras:
 *  - O CSV é lido com PapaParse (separador detectado automaticamente: vírgula, ponto e vírgula, tab).
 *  - Codificação: tenta UTF-8; se houver bytes inválidos, usa Windows-1252.
 *  - Cada linha vira um registro identificado pelo link do cartão do Trello (id).
 *  - Mesmo id já existente: se o conteúdo é idêntico => "inalterado"; se difere => "atualizado".
 *  - Registros que existem na base mas não aparecem no arquivo são MANTIDOS.
 *  - Nada é gravado antes da confirmação.
 */
(function () {
  const Importer = {};

  /** Lê o arquivo como texto, detectando a codificação. */
  Importer.lerArquivo = async function (file) {
    const buf = await file.arrayBuffer();
    let texto, encoding = 'UTF-8';
    try { texto = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (e) { texto = new TextDecoder('windows-1252').decode(buf); encoding = 'Windows-1252'; }
    if (texto.charCodeAt(0) === 0xFEFF) texto = texto.slice(1);
    return { texto, encoding, tamanho: file.size, nome: file.name };
  };

  /**
   * Analisa o texto CSV contra a base atual e devolve o plano de importação.
   * Não grava nada.
   */
  Importer.analisar = function (texto, meta) {
    const parsed = Papa.parse(texto, { header: true, skipEmptyLines: 'greedy', transformHeader: h => h });
    const headers = parsed.meta.fields || [];
    const delim = parsed.meta.delimiter;
    const plano = {
      arquivo: meta.nome, encoding: meta.encoding, tamanho: meta.tamanho,
      delimitador: delim === ';' ? 'ponto e vírgula (;)' : delim === '\t' ? 'tabulação' : delim === ',' ? 'vírgula (,)' : delim,
      headers, totalLinhas: parsed.data.length,
      colunasReconhecidas: [], colunasAusentes: [], colunasExtras: [],
      novos: [], atualizados: [], inalterados: [], ignorados: [], erros: [],
      ausentesNoArquivo: 0, avisos: [], previa: parsed.data.slice(0, 8), errosLeitura: parsed.errors.filter(e => e.type !== 'FieldMismatch').slice(0, 5)
    };

    if (!headers.length || !parsed.data.length) {
      plano.fatal = 'O arquivo não contém cabeçalho ou linhas de dados.';
      return plano;
    }
    const hm = window.Schema.mapHeaders(headers);
    plano.colunasReconhecidas = Object.entries(hm.map).map(([k, h]) => ({ chave: k, coluna: h }));
    plano.colunasAusentes = hm.missing;
    plano.colunasExtras = hm.extras;

    if (hm.map.cardLink === undefined && hm.map.siscam === undefined) {
      plano.fatal = 'Não encontrei a coluna "Card Link" (nem "NÚM. SISCAM") — sem ela não é possível identificar os registros. Este arquivo parece não ser a exportação padrão do Amazing Fields.';
      return plano;
    }
    if (hm.map.cardLink === undefined) plano.avisos.push('A coluna "Card Link" não existe: os registros serão identificados pelo NÚM. SISCAM.');
    ['bairro', 'dataSiscam', 'lista', 'descricao'].forEach(k => {
      if (hm.map[k] === undefined) plano.avisos.push(`Coluna esperada não encontrada: "${window.Schema.COLS[k]}". Funcionalidades que dependem dela ficarão indisponíveis.`);
    });

    const existentes = new Map(Repo.registros.map(r => [r.id, r]));
    const vistos = new Set();   // ids já tratados neste arquivo
    const doArquivo = new Set();

    parsed.data.forEach((row, i) => {
      const nLinha = i + 2; // linha na planilha (1 = cabeçalho)
      const res = window.Schema.normalizeRow(row, hm, nLinha);
      if (res.error) { plano.erros.push({ linha: nLinha, motivo: res.error }); return; }
      if (res.ignore) { plano.ignorados.push({ linha: nLinha, motivo: res.ignore, nome: (row[hm.map.nome] || '').trim() }); return; }
      const rec = res.rec;
      if (vistos.has(rec.id)) {
        plano.ignorados.push({ linha: nLinha, motivo: 'Cartão repetido no próprio arquivo (mantida a primeira ocorrência)', nome: rec.nome });
        return;
      }
      vistos.add(rec.id); doArquivo.add(rec.id);

      const antigo = existentes.get(rec.id);
      if (!antigo) { plano.novos.push(rec); return; }
      if (antigo.hash === rec.hash) { plano.inalterados.push(rec); return; }
      plano.atualizados.push({
        ...rec, _criadoEm: antigo._criadoEm,
        _mudancas: window.Schema.diffRaw(antigo.raw, rec.raw), _antigo: antigo
      });
    });

    plano.ausentesNoArquivo = Repo.registros.filter(r => !doArquivo.has(r.id)).length;
    plano.totalRegistrosAposImportar = Repo.registros.length + plano.novos.length;
    return plano;
  };

  /** Grava o plano confirmado e registra no histórico. */
  Importer.confirmar = async function (plano) {
    const limpar = r => { const { _mudancas, _antigo, ...resto } = r; return resto; };
    const resumo = {
      arquivo: plano.arquivo,
      totalLinhas: plano.totalLinhas,
      novos: plano.novos.length,
      atualizados: plano.atualizados.length,
      inalterados: plano.inalterados.length,
      ignorados: plano.ignorados.length + plano.inalterados.length,
      ignoradosForaEscopo: plano.ignorados.length,
      erros: plano.erros.length,
      totalAposImportar: plano.totalRegistrosAposImportar
    };
    await Repo.aplicarImportacao({
      novos: plano.novos,
      atualizados: plano.atualizados.map(limpar),
      headers: plano.headers,
      log: resumo
    });
    return resumo;
  };

  /** Exporta a base completa para CSV, preservando cabeçalhos e valores originais. */
  Importer.exportarCSV = function () {
    const headers = Repo.headers.length ? Repo.headers : Object.keys((Repo.registros[0] || {}).raw || {});
    const linhas = Repo.registros
      .slice().sort((a, b) => (a._criadoEm || '').localeCompare(b._criadoEm || ''))
      .map(r => headers.map(h => (r.raw && r.raw[h] != null) ? r.raw[h] : ''));
    const csv = Papa.unparse({ fields: headers, data: linhas }, { quotes: true, newline: '\r\n' });
    const stamp = new Date().toISOString().slice(0, 10);
    U.download(`indicacoes-legislativas-${stamp}.csv`, '﻿' + csv, 'text/csv;charset=utf-8');
  };

  /** Detecta inconsistências nos dados já importados. */
  Importer.inconsistencias = function () {
    const R = Repo.registros;
    const grupos = [];
    const add = (id, titulo, desc, lista) => grupos.push({ id, titulo, desc, lista });

    add('sem-bairro', 'Sem bairro', 'Indicações sem o campo BAIRRO preenchido (não aparecem nos gráficos por bairro).', R.filter(r => !r.bairro));
    add('sem-regiao', 'Bairro fora das regiões cadastradas', 'Bairro informado que não consta em nenhuma região (config.js). Aparece como “Não classificada”.', R.filter(r => r.bairro && r.regiao === APP_CONFIG.regiaoNaoClassificada));
    add('sem-data', 'Sem data de ingresso (SISCAM/protocolo)', 'Não entram nos gráficos de evolução anual e mensal.', R.filter(r => !r.dataSiscam && !r.dataProtocolo));
    add('sem-siscam', 'Sem número SISCAM', 'Indicações sem número no SISCAM.', R.filter(r => !r.siscam));
    add('sem-endereco', 'Sem endereço (ENDEREÇO MAPS)', 'Não poderão ser localizadas por endereço.', R.filter(r => !r.enderecoMaps));

    const dup = (campo) => {
      const m = new Map();
      R.forEach(r => { const v = (r[campo] || '').replace(/\s/g, ''); if (v) { if (!m.has(v)) m.set(v, []); m.get(v).push(r); } });
      return Array.from(m.values()).filter(a => a.length > 1).flat();
    };
    add('siscam-dup', 'Número SISCAM repetido', 'O mesmo NÚM. SISCAM aparece em mais de um cartão — possível duplicidade no Trello.', dup('siscam'));
    add('protocolo-dup', 'Número de protocolo repetido', 'O mesmo NÚM. PROTOCOLO aparece em mais de um cartão.', dup('protocolo'));
    add('numero-diverge', 'Número do título ≠ controle interno', 'O número no início do nome do cartão difere do campo NÚM. CONTROLE INTERNO.',
      R.filter(r => r.controle && r.numeroTitulo && +r.controle !== +r.numeroTitulo));
    add('datas-invalidas', 'Datas inválidas', 'Valores de data que não puderam ser interpretados.', R.filter(r => r.avisos && r.avisos.length));
    return grupos;
  };

  window.Importer = Importer;
})();
