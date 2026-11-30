/**
 * utils.js — funções utilitárias compartilhadas (texto, datas, formatação, DOM).
 */
(function () {
  const U = {};

  /** Escapa HTML para uso seguro em innerHTML. */
  U.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  };

  /** Normaliza texto para busca: minúsculas, sem acentos, espaços simples. */
  U.norm = function (s) {
    return String(s == null ? '' : s)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  };

  /** Número com separador de milhar pt-BR. */
  U.fmtNum = n => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('pt-BR');

  /**
   * Converte textos de data para ISO "YYYY-MM-DDTHH:mm:ss" (horário local, sem fuso).
   * Aceita: 2026-08-20 16:12:00 | 20/08/2026 | 20/08/2026 16:12 | 2026-08-20.
   * Retorna '' se vazio e null se inválido.
   */
  U.parseDate = function (v) {
    const s = String(v == null ? '' : v).trim();
    if (!s) return '';
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    let y, mo, d, h = 0, mi = 0, se = 0;
    if (m) { [y, mo, d] = [m[1], m[2], m[3]]; h = m[4] || 0; mi = m[5] || 0; se = m[6] || 0; }
    else {
      m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
      if (!m) return null;
      d = m[1]; mo = m[2]; y = m[3].length === 2 ? '20' + m[3] : m[3];
      h = m[4] || 0; mi = m[5] || 0; se = m[6] || 0;
    }
    const p = x => String(x).padStart(2, '0');
    const dt = new Date(+y, +mo - 1, +d);
    if (dt.getFullYear() !== +y || dt.getMonth() !== +mo - 1 || dt.getDate() !== +d) return null;
    return `${y}-${p(mo)}-${p(d)}T${p(h)}:${p(mi)}:${p(se)}`;
  };

  /** ISO -> dd/mm/aaaa (ou com hora). */
  U.fmtDate = function (iso, withTime) {
    if (!iso) return '—';
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if (!m) return iso;
    let r = `${m[3]}/${m[2]}/${m[1]}`;
    if (withTime && m[4]) r += ` ${m[4]}:${m[5]}`;
    return r;
  };

  U.fmtDateTimeNow = iso => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };

  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  U.mesLabel = ym => { const [y, m] = ym.split('-'); return `${MESES[+m - 1]}/${y.slice(2)}`; };

  /** Atalho para querySelector. */
  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /** Debounce simples. */
  U.debounce = function (fn, ms) {
    let t; return function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); };
  };

  /** Hash rápido (djb2) de string — usado para detectar alterações em registros. */
  U.hash = function (s) {
    let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  };

  /** Baixa um texto como arquivo. */
  U.download = function (filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  /** Agrupa e conta por chave. Retorna [{k, n}] ordenado por n desc. */
  U.countBy = function (arr, keyFn) {
    const m = new Map();
    for (const x of arr) { const k = keyFn(x); m.set(k, (m.get(k) || 0) + 1); }
    return Array.from(m, ([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n || String(a.k).localeCompare(String(b.k), 'pt-BR'));
  };

  /** Toast de mensagem rápida. */
  U.toast = function (msg, type) {
    const el = document.createElement('div');
    el.className = 'toast toast-' + (type || 'info');
    el.textContent = msg;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 3800);
  };

  window.U = U;
})();
