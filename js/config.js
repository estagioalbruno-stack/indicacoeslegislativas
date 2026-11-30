/**
 * config.js — ÚNICO lugar para ajustes de configuração da plataforma.
 * Carregado antes de todos os outros scripts.
 */
window.APP_CONFIG = {
  /** Nome exibido na interface. */
  nomePlataforma: 'Inteligência Legislativa',
  mandato: 'Vereador Allan Lyra',
  casa: 'Câmara Municipal de Niterói',

  /**
   * ENDEREÇO DO MAPA (iframe do Google My Maps).
   * Cole aqui a URL de incorporação (embed) do seu mapa, por exemplo:
   *   'https://www.google.com/maps/d/embed?mid=SEU_ID_DO_MAPA'
   * Enquanto estiver vazio, a página "Mapa" mostra instruções de configuração.
   */
  mapaIframeUrl: 'https://www.google.com/maps/d/embed?mid=1VQ-2nweXycVPQkgKV2UFouYiorDQ6dQ&ehbc=2E312F',

  /**
   * Adaptador de armazenamento.
   *  - 'indexeddb': dados no navegador (versão estática / GitHub Pages).
   *  - 'api': dados em banco centralizado via PHP + MySQL (futuro, ver docs/MIGRACAO.md).
   */
  storage: 'indexeddb',
  apiBaseUrl: '/api', // usado apenas quando storage === 'api'

  /**
   * Listas do Trello que NÃO são indicações (cartões de controle/modelos).
   * Linhas dessas listas são ignoradas na importação e informadas no relatório.
   */
  listasIgnoradas: ['ESTATÍSTICAS', 'OUTROS'],

  /** Rótulo da lista do Trello -> situação exibida. Listas novas aparecem como estão no Trello. */
  situacaoRotulos: {
    'RESOLVIDAS': 'Resolvida',
    'NÃO RESOLVIDAS': 'Não resolvida',
    'EM ANDAMENTO': 'Em andamento',
    'INDICAÇÕES DESCARTADAS': 'Descartada',
    'INDICAÇÕES NÃO URBANÍSTICAS': 'Não urbanística'
  },

  /** Cores por situação (variáveis CSS equivalentes em style.css). */
  situacaoCores: {
    'Resolvida': '#1E8A4F',
    'Não resolvida': '#003366',
    'Em andamento': '#F2B705',
    'Descartada': '#9AA5B1',
    'Não urbanística': '#5B8DB8'
  }
};
