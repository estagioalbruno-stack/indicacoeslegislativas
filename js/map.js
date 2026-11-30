/**
 * map.js — página "Mapa".
 *
 * O mapa é incorporado por iframe. A URL fica em UM só lugar: js/config.js -> mapaIframeUrl.
 * Não há URL padrão: enquanto o campo estiver vazio, a página mostra instruções.
 *
 * Preparação para o futuro: Map.coordenadas() devolve as indicações que têm latitude/longitude
 * (colunas "Latitude"/"Longitude" da planilha). Hoje essas colunas estão vazias na exportação,
 * então o mapa próprio (Leaflet) ainda não é possível sem geocodificar os endereços.
 */
(function () {
  const { $, esc } = U;

  const MapaPage = {
    coordenadas() {
      return Repo.registros.filter(r => r.lat !== '' && r.lng !== '' && !isNaN(parseFloat(r.lat)) && !isNaN(parseFloat(r.lng)))
        .map(r => ({ id: r.id, titulo: r.titulo, bairro: r.bairro, lat: parseFloat(r.lat), lng: parseFloat(r.lng) }));
    },

    init() {
      const url = (APP_CONFIG.mapaIframeUrl || '').trim();
      const root = $('#page-mapa');
      const corpo = url
        ? `<div class="map-frame" id="map-frame"><iframe src="${esc(url)}" title="Mapa das indicações legislativas" loading="lazy" allowfullscreen referrerpolicy="no-referrer-when-downgrade"></iframe></div>`
        : `<div class="map-placeholder">
             <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>
             <h3>Mapa ainda não configurado</h3>
             <p>Para exibir o mapa do Google My Maps aqui, abra o arquivo <code>js/config.js</code> e preencha <code>mapaIframeUrl</code> com a URL de incorporação do seu mapa:</p>
             <pre>mapaIframeUrl: 'https://www.google.com/maps/d/embed?mid=SEU_ID_DO_MAPA'</pre>
             <p class="muted">No Google My Maps: <em>Compartilhar</em> → torne o mapa público ou “qualquer pessoa com o link” → menu ⋮ → <em>Incorporar no meu site</em> → copie apenas o endereço do atributo <code>src</code>.</p>
           </div>`;
      root.innerHTML = `
        <header class="page-head">
          <div><h1>Mapa das indicações</h1><p class="lede">Visualização geográfica das indicações legislativas do mandato.</p></div>
          ${url ? '<button class="btn btn-primary" id="map-full" type="button">Ampliar mapa</button>' : ''}
        </header>
        <section class="card map-card">${corpo}</section>`;
      const b = $('#map-full');
      if (b) b.addEventListener('click', () => {
        const el = $('#map-frame');
        if (el.requestFullscreen) el.requestFullscreen(); else window.open(url, '_blank', 'noopener');
      });
    }
  };

  window.MapaPage = MapaPage;
})();
