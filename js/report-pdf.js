/**
 * report-pdf.js — monta o relatório em PDF (A4) com jsPDF + AutoTable, no padrão institucional
 * do mandato: faixa azul com a logomarca, filete verde/amarelo/azul, cartões de indicadores,
 * barras horizontais e relação completa das indicações. Não inclui mapa.
 */
(function () {
  const { fmtDate, fmtNum, countBy } = U;

  // Paleta do PDF (segue as variáveis de css/style.css)
  const C = {
    azul: [0, 51, 102], azul2: [14, 76, 140], verde: [30, 138, 79], amarelo: [242, 183, 5],
    ouro: [176, 128, 0], cinza: [154, 165, 177], texto: [40, 50, 62], suave: [112, 124, 138],
    trilho: [236, 241, 247], zebra: [240, 244, 250], branco: [255, 255, 255]
  };
  const SIT = { // cores por situação no PDF
    'Resolvida': C.verde, 'Não resolvida': C.amarelo, 'Descartada': C.cinza,
    'Em andamento': C.azul2, 'Não urbanística': [127, 166, 204]
  };
  const SIT_TXT = { 'Resolvida': C.verde, 'Não resolvida': C.ouro, 'Descartada': C.suave, 'Em andamento': C.azul2, 'Não urbanística': C.azul2 };
  const sitCor = s => SIT[s] || C.azul2;
  const sitTxt = s => SIT_TXT[s] || C.azul2;

  const W = 210, H = 297, M = 18, CW = W - 2 * M;
  const TOPO = 28, RODAPE = 281;

  /** Mantém apenas caracteres suportados pelas fontes padrão do PDF (Latin-1/WinAnsi). */
  const OK = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
  function san(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').replace(/[^\x20-\x7E -ÿ]/g, c => OK.includes(c) ? c : '').trim();
  }

  function setFill(doc, c) { doc.setFillColor(c[0], c[1], c[2]); }
  function setText(doc, c) { doc.setTextColor(c[0], c[1], c[2]); }

  /** Filete tricolor (verde, amarelo, azul) em terços da largura. */
  function filete(doc, y, h) {
    setFill(doc, C.verde); doc.rect(0, y, W / 3, h, 'F');
    setFill(doc, C.amarelo); doc.rect(W / 3, y, W / 3, h, 'F');
    setFill(doc, C.azul); doc.rect(2 * W / 3, y, W / 3, h, 'F');
  }

  /** Cabeçalho grande (página 1). Retorna o y onde o conteúdo começa. */
  function capa(doc, titulo) {
    doc.setFont('helvetica', 'bold');
    let fs = 24;
    doc.setFontSize(fs);
    let linhas = doc.splitTextToSize(titulo, CW - 30);
    while (linhas.length > 2 && fs > 14) { fs -= 2; doc.setFontSize(fs); linhas = doc.splitTextToSize(titulo, CW - 30); }
    const altura = Math.max(66, 50 + linhas.length * (fs * 0.42) + 8);
    setFill(doc, C.azul); doc.rect(0, 0, W, altura, 'F');
    // losango decorativo (detalhe geométrico, não é a marca)
    setFill(doc, C.azul2);
    doc.lines([[36, 36], [-36, 36], [-36, -36], [36, -36]], 176, -8, [1, 1], 'F', true);
    doc.addImage(window.LOGO_DATA_URL, 'PNG', M - 3, 8, 98, 98 / window.LOGO_RATIO);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); setText(doc, C.amarelo);
    doc.text('RELATÓRIO DE INDICAÇÕES LEGISLATIVAS', M, 45);
    doc.setFontSize(fs); setText(doc, C.branco);
    doc.text(linhas, M, 45 + fs * 0.42 + 3);
    filete(doc, altura, 1.8);
    return altura + 12;
  }

  /** Texto com trechos em negrito marcados por **...** e quebra de linha automática. */
  function paragrafo(doc, texto, x, y, w, fs, lh) {
    doc.setFontSize(fs);
    const palavras = [];
    texto.split(/(\*\*[^*]+\*\*)/).forEach(parte => {
      if (!parte) return;
      const b = parte.startsWith('**');
      const t = b ? parte.slice(2, -2) : parte;
      t.split(/(\s+)/).forEach(p => { if (p !== '') palavras.push({ t: p, b }); });
    });
    let linha = [], larg = 0;
    const linhas = [];
    const medir = p => { doc.setFont('helvetica', p.b ? 'bold' : 'normal'); return doc.getTextWidth(p.t); };
    palavras.forEach(p => {
      const esp = /^\s+$/.test(p.t);
      const wp = esp ? medir({ t: ' ', b: false }) : medir(p);
      if (!esp && larg + wp > w && linha.length) { linhas.push(linha); linha = []; larg = 0; }
      if (esp && !linha.length) return;
      linha.push(esp ? { t: ' ', b: false, w: wp } : { ...p, w: wp }); larg += wp;
    });
    if (linha.length) linhas.push(linha);
    setText(doc, C.texto);
    linhas.forEach((l, i) => {
      let cx = x;
      l.forEach(p => { doc.setFont('helvetica', p.b ? 'bold' : 'normal'); doc.text(p.t, cx, y + i * lh); cx += p.w; });
    });
    return y + linhas.length * lh;
  }

  /** Título de seção com barrinha amarela. */
  function secao(doc, y, titulo) {
    setFill(doc, C.amarelo); doc.rect(M, y - 4.6, 1.6, 6.4, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5); setText(doc, C.azul);
    doc.text(san(titulo), M + 4.5, y);
    return y + 5;
  }

  function nova(doc) { doc.addPage(); return TOPO; }
  function garantir(doc, y, h) { return y + h > RODAPE ? nova(doc) : y; }

  /** Cartões de indicadores. */
  function cartoes(doc, y, itens) {
    const gap = 5, n = itens.length, w = (CW - gap * (n - 1)) / n, h = 22;
    itens.forEach((it, i) => {
      const x = M + i * (w + gap);
      setFill(doc, it.fundo); doc.roundedRect(x, y, w, h, 1.5, 1.5, 'F');
      setFill(doc, it.cor); doc.rect(x, y, 1.1, h, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(22); setText(doc, it.corTxt || it.cor);
      doc.text(fmtNum(it.n).replace(/ /g, ' '), x + 6, y + 10.5);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); setText(doc, C.suave);
      doc.text(doc.splitTextToSize(san(it.rot), w - 8), x + 6, y + 16);
    });
    return y + h + 9;
  }

  /** Barra empilhada de situação + legenda. */
  function situacao(doc, y, sit, total) {
    y = garantir(doc, y, 24);
    y = secao(doc, y, 'Situação das indicações') + 3;
    let x = M;
    sit.forEach(s => {
      const w = CW * s.n / total;
      setFill(doc, sitCor(s.k)); doc.rect(x, y, w, 5, 'F'); x += w;
    });
    y += 11;
    let lx = M;
    doc.setFontSize(8); doc.setFont('helvetica', 'normal');
    sit.forEach(s => {
      const t = `${san(s.k)}: ${fmtNum(s.n)}`;
      setFill(doc, sitCor(s.k)); doc.circle(lx + 1.3, y - 1, 1.3, 'F');
      setText(doc, C.texto); doc.text(t, lx + 4, y);
      lx += 4 + doc.getTextWidth(t) + 9;
    });
    return y + 10;
  }

  /** Barras horizontais (rótulo | barra | valor). */
  function barras(doc, y, titulo, itens, cor, nota) {
    if (!itens.length) return y;
    const lh = 6.6;
    y = garantir(doc, y, 16 + itens.length * lh + (nota ? 5 : 0));
    y = secao(doc, y, titulo) + 4;
    const max = Math.max(...itens.map(i => i.n)), lw = 64, bx = M + lw + 2, bw = CW - lw - 2 - 12;
    itens.forEach(it => {
      if (y + lh > RODAPE) { y = nova(doc); }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); setText(doc, C.texto);
      const lab = doc.splitTextToSize(san(it.k), lw)[0];
      doc.text(lab, M, y + 2.7);
      setFill(doc, C.trilho); doc.roundedRect(bx, y, bw, 3.6, 1.2, 1.2, 'F');
      setFill(doc, it.cinza ? C.cinza : (it.rgb || cor));
      doc.roundedRect(bx, y, Math.max(1.8, bw * it.n / max), 3.6, 1.2, 1.2, 'F');
      doc.setFont('helvetica', 'bold'); setText(doc, C.azul);
      doc.text(fmtNum(it.n).replace(/ /g, ' '), W - M, y + 2.9, { align: 'right' });
      y += lh;
    });
    if (nota) { doc.setFont('helvetica', 'italic'); doc.setFontSize(7.5); setText(doc, C.suave); doc.text(san(nota), M, y + 1.5); y += 4; }
    return y + 7;
  }

  /** Top N + "Outros (k)". */
  function topN(contagem, n, rotOutros) {
    if (contagem.length <= n) return contagem;
    const top = contagem.slice(0, n), resto = contagem.slice(n);
    return top.concat([{ k: `${rotOutros} (${resto.length})`, n: resto.reduce((s, x) => s + x.n, 0), cinza: false }]);
  }

  /** Lista de nomes em português: "A, B e C". */
  function juntar(a) { return a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]; }

  function textoAbertura(lista, cfg, logr) {
    const R = window.Report, n = lista.length;
    const bairros = cfg.bairros.filter(b => b !== '__vazio').map(R.titulo);
    const regs = cfg.regioes.filter(x => x !== '__vazio');
    let local;
    if (!bairros.length && regs.length === 1) local = `Na **Região ${regs[0]}**`;
    else if (!bairros.length && regs.length > 1 && regs.length <= 4) local = `Nas regiões **${juntar(regs)}**`;
    else if (bairros.length === 1) local = `No bairro de **${bairros[0]}**`;
    else if (bairros.length > 1 && bairros.length <= 4) local = `Nos bairros de **${juntar(bairros)}**`;
    else if (bairros.length > 4) local = `Em **${bairros.length} bairros selecionados**`;
    else local = 'No município de **Niterói**';
    const datas = lista.map(r => R.dataRef(r, cfg.base)).filter(Boolean).sort();
    const periodo = datas.length ? `, entre **${fmtDate(datas[0])}** e **${fmtDate(datas[datas.length - 1])}** (${cfg.base === 'siscam' ? 'data de ingresso no SISCAM' : 'data de protocolo'})` : '';
    const verbo = n === 1 ? 'foi registrada' : 'foram registradas';
    const subs = cfg.subcats.filter(s => s !== '__vazio');
    const assunto = subs.length ? ` referentes a ${juntar(subs)}` : '';
    let t = `${local} ${verbo} **${fmtNum(n)} ${n === 1 ? 'indicação legislativa' : 'indicações legislativas'}**${assunto}${periodo}`;
    if (logr.length) t += `, distribuídas por **${fmtNum(logr.length)} ${logr.length === 1 ? 'logradouro' : 'logradouros'}**`;
    t += '.';
    const comSub = U.countBy(lista.filter(r => r.subcategoria), r => r.subcategoria);
    const nSub = lista.filter(r => r.subcategoria).length;
    if (comSub.length && !subs.length) {
      const nomes = comSub.slice(0, 3).map(x => x.k.toLowerCase());
      t += ` Entre as indicações classificadas por subcategoria, o assunto predominante é **${nomes[0]}**` +
        (nomes.length > 1 ? `, seguido por ${juntar(nomes.slice(1))}` : '') + '.';
      if (nSub < n) t += ` (${fmtNum(nSub)} de ${fmtNum(n)} possuem subcategoria informada.)`;
    }
    return t;
  }

  /** Gera o PDF. Retorna { doc, nome }. */
  function gerar(lista, cfg) {
    const { jsPDF } = window.jspdf;
    const R = window.Report;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const hoje = new Date();
    const hojeTxt = hoje.toLocaleDateString('pt-BR');
    const tituloRel = san(cfg.titulo) || san(R.tituloAuto(cfg));
    doc.setProperties({ title: `Indicações Legislativas – ${tituloRel}`, author: 'Gabinete do Vereador Allan Lyra', subject: 'Relatório de indicações legislativas' });

    // --- dados agregados ---
    const total = lista.length;
    const ORD = ['Resolvida', 'Não resolvida', 'Em andamento', 'Não urbanística', 'Descartada'];
    const pos = k => { const i = ORD.indexOf(k); return i < 0 ? 99 : i; };
    const sit = countBy(lista, r => r.situacao).sort((a, b) => pos(a.k) - pos(b.k) || b.n - a.n);
    const logrMap = new Map();
    lista.forEach(r => {
      const l = R.logradouro(r); if (!l) return;
      const k = U.norm(l); const o = logrMap.get(k) || { n: 0, formas: {} };
      o.n++; o.formas[l] = (o.formas[l] || 0) + 1; logrMap.set(k, o);
    });
    const logr = Array.from(logrMap.values()).map(o => ({ k: Object.entries(o.formas).sort((a, b) => b[1] - a[1])[0][0], n: o.n })).sort((a, b) => b.n - a.n || a.k.localeCompare(b.k, 'pt-BR'));
    const semEnd = lista.filter(r => !R.logradouro(r)).length;
    const nBairros = new Set(lista.map(r => r.bairro || '')).size;

    // --- página 1 ---
    let y = capa(doc, tituloRel);
    const abertura = cfg.abertura.trim() ? cfg.abertura.trim().replace(/\*\*/g, '') : textoAbertura(lista, cfg, logr);
    y = paragrafo(doc, san(abertura), M, y, CW, 10, 5.2) + 7;

    // cartões: total + até 3 situações (as menores são agrupadas em "Outras situações")
    const cards = [{ n: total, rot: total === 1 ? 'indicação registrada' : 'indicações registradas', cor: C.azul, fundo: [234, 240, 248] }];
    let ss = sit.slice();
    if (ss.length > 3) { const resto = ss.slice(2).reduce((a, x) => a + x.n, 0); ss = ss.slice(0, 2).concat([{ k: 'Outras situações', n: resto }]); }
    ss.forEach(s => {
      const cor = s.k === 'Outras situações' ? C.cinza : sitCor(s.k);
      const fundo = s.k === 'Resolvida' ? [228, 243, 234] : s.k === 'Não resolvida' ? [255, 245, 209] : [238, 240, 243];
      cards.push({ n: s.n, rot: s.k === 'Resolvida' ? (s.n === 1 ? 'resolvida' : 'resolvidas') : s.k === 'Não resolvida' ? (s.n === 1 ? 'não resolvida' : 'não resolvidas') : s.k.toLowerCase(), cor, corTxt: s.k === 'Não resolvida' ? C.azul : cor, fundo });
    });
    y = cartoes(doc, y, cards);

    if (cfg.secoes.situacao && sit.length) y = situacao(doc, y, sit, total);

    if (cfg.secoes.subcat) {
      const sub = countBy(lista, r => r.subcategoria || '\u0000');
      const informadas = sub.filter(x => x.k !== '\u0000');
      const vazias = sub.find(x => x.k === '\u0000');
      let itens = topN(informadas, 10, 'Outras');
      if (vazias) itens = itens.concat([{ k: 'Subcategoria não informada', n: vazias.n, cinza: true }]);
      y = barras(doc, y, 'Distribuição por subcategoria', itens, C.verde,
        vazias ? 'Subcategoria conforme o campo do Trello; “não informada” = cartões sem subcategoria preenchida.' : '');
    }
    const regsLista = countBy(lista.filter(r => r.regiao), r => r.regiao);
    if (cfg.secoes.regioes && regsLista.length > 1) {
      const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
      const itens = regsLista.map(x => {
        const nb = new Set(lista.filter(r => r.regiao === x.k && r.bairro).map(r => r.bairro)).size, tot = Schema.totalBairrosRegiao(x.k);
        return { k: tot ? `Região ${x.k} (${nb} de ${tot} bairros)` : x.k, n: x.n, rgb: hex(Schema.corRegiao(x.k)) };
      });
      const sb = lista.filter(r => !r.regiao).length;
      if (sb) itens.push({ k: 'Bairro não informado', n: sb, cinza: true });
      y = barras(doc, y, 'Indicações por região', itens, C.azul);
    }
    if (cfg.secoes.bairros && nBairros > 1) {
      const b = countBy(lista, r => r.bairro ? R.titulo(r.bairro) : '\u0000');
      const inf = b.filter(x => x.k !== '\u0000'), vz = b.find(x => x.k === '\u0000');
      let itens = topN(inf, 10, 'Outros bairros');
      if (vz) itens = itens.concat([{ k: 'Bairro não informado', n: vz.n, cinza: true }]);
      y = barras(doc, y, 'Indicações por bairro', itens, C.azul);
    }
    if (cfg.secoes.logradouros && logr.length) {
      let itens = topN(logr, 6, 'Outras vias');
      if (semEnd) itens = itens.concat([{ k: 'Sem endereço informado', n: semEnd, cinza: true }]);
      y = barras(doc, y, 'Indicações por logradouro', itens, C.azul);
    }

    // --- relação completa ---
    let fimTabela = y;
    if (cfg.secoes.tabela) {
      y = (y > RODAPE - 60) ? nova(doc) : y + 6;
      y = secao(doc, y + 2, 'Relação completa das indicações');
      const corpo = lista.map((r, i) => [
        cfg.colNum === 'controle' ? san(r.controle || r.numeroTitulo || '') : String(i + 1),
        san(r.processo) || '—',
        san(r.titulo),
        san(r.enderecoMaps) || '—',
        r.situacao
      ]);
      doc.autoTable({
        startY: y + 3,
        head: [['Nº', 'Nº Processo', 'Indicação', 'Endereço', 'Situação']],
        body: corpo,
        margin: { top: TOPO - 2, bottom: 18, left: M, right: M },
        styles: { font: 'helvetica', fontSize: 7.4, cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 }, textColor: C.texto, lineWidth: 0, valign: 'middle' },
        headStyles: { fillColor: C.azul, textColor: C.branco, fontStyle: 'bold', fontSize: 7.6 },
        alternateRowStyles: { fillColor: C.zebra },
        columnStyles: { 0: { cellWidth: 11 }, 1: { cellWidth: 22 }, 2: { cellWidth: 52 }, 3: { cellWidth: 61 }, 4: { cellWidth: 28, fontStyle: 'bold' } },
        didParseCell: d => { if (d.section === 'body' && d.column.index === 4) d.cell.styles.textColor = sitTxt(d.cell.raw); },
        rowPageBreak: 'avoid'
      });
      fimTabela = doc.lastAutoTable.finalY;
    }

    // --- notas ---
    const notas = [];
    const filtros = [];
    if (cfg.regioes.length) filtros.push('região: ' + juntar(cfg.regioes.map(x => x === '__vazio' ? 'sem bairro' : x)));
    if (cfg.bairros.length) filtros.push('bairro: ' + juntar(cfg.bairros.map(b => b === '__vazio' ? 'sem bairro' : R.titulo(b))));
    if (cfg.subcats.length) filtros.push('subcategoria: ' + juntar(cfg.subcats.map(s => s === '__vazio' ? 'sem subcategoria' : s)));
    if (cfg.situacoes.length) filtros.push('situação: ' + juntar(cfg.situacoes));
    if (cfg.de || cfg.ate) filtros.push(`${cfg.base === 'siscam' ? 'data de ingresso' : 'data de protocolo'}: ${cfg.de ? 'a partir de ' + fmtDate(cfg.de) : ''}${cfg.de && cfg.ate ? ' ' : ''}${cfg.ate ? 'até ' + fmtDate(cfg.ate) : ''}`);
    if (cfg.q.trim()) filtros.push(`palavra-chave “${cfg.q.trim()}”`);
    notas.push(filtros.length ? `Filtros aplicados — ${filtros.join('; ')}.` : 'Sem filtros: todas as indicações da base.');
    notas.push('A situação segue a lista em que o cartão está no Trello; a subcategoria e o bairro seguem os campos preenchidos no Trello; o logradouro é extraído do campo de endereço.');
    if (cfg.secoes.tabela && cfg.colNum === 'seq') notas.push('A coluna “Nº” é sequencial neste relatório.');
    const texto = san('Notas: ' + notas.map((n, i) => `(${i + 1}) ${n}`).join(' '));
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
    const ln = doc.splitTextToSize(texto, CW);
    let ny = (cfg.secoes.tabela ? fimTabela : y) + 6;
    if (ny + ln.length * 3.6 > RODAPE) ny = nova(doc);
    setText(doc, C.suave); doc.text(ln, M, ny);

    // --- cabeçalho corrido (págs. 2+) e rodapé (todas) ---
    const n = doc.getNumberOfPages();
    const logoW = 30, logoH = logoW / window.LOGO_RATIO;
    for (let p = 1; p <= n; p++) {
      doc.setPage(p);
      if (p > 1) {
        setFill(doc, C.azul); doc.rect(0, 0, W, 17, 'F');
        doc.addImage(window.LOGO_DATA_URL, 'PNG', M - 1, (17 - logoH) / 2, logoW, logoH);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); setText(doc, C.branco);
        doc.text(san(`Indicações Legislativas · ${tituloRel}`), W - M, 10, { align: 'right', maxWidth: 120 });
        filete(doc, 17, 1.4);
      }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); setText(doc, C.suave);
      doc.text(`Fonte: Trello do mandato (INDICAÇÕES LEGISLATIVAS) · Relatório gerado em ${hojeTxt}`, M, 288);
      doc.text(`Página ${p} de ${n}`, W - M, 288, { align: 'right' });
      filete(doc, H - 1.8, 1.8);
    }

    const slug = U.norm(tituloRel).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'indicacoes';
    const nome = `relatorio-indicacoes-${slug}-${hoje.toISOString().slice(0, 10)}.pdf`;
    return { doc, nome };
  }

  window.ReportPdf = { gerar, san };
})();
