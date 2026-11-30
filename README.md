# Plataforma de Indicações Legislativas — Vereador Allan Lyra

Aplicação web estática (HTML, CSS e JavaScript puro) para consultar, pesquisar e analisar as indicações legislativas do mandato, alimentada por CSV exportado do Trello (Power-Up Amazing Fields).

## Estrutura de arquivos

```
index.html
css/style.css            variáveis de cor no topo (:root)
assets/logo.png          logomarca oficial (sem alterações), favicon.svg
vendor/                  Chart.js 4, PapaParse 5, jsPDF e AutoTable (locais, sem CDN)
js/
  config.js              ÚNICO lugar de configuração (URL do mapa, adaptador de dados…)
  utils.js               funções auxiliares
  schema.js              modelo de dados e normalização do CSV
  db-indexeddb.js        adaptador de armazenamento local (IndexedDB)
  db-api.js              adaptador preparado para PHP/MySQL (inativo)
  repository.js          camada de acesso a dados usada por toda a interface
  import.js              lógica de importação, exportação e inconsistências
  search.js              pesquisa, filtros, tabela e detalhamento
  charts.js              gráficos (Chart.js) e página Estatísticas
  map.js                 página Mapa (iframe)
  report.js              página Relatórios (filtros e configuração)
  report-pdf.js          montagem do PDF (jsPDF + AutoTable)
  logo-data.js           logomarca embutida para uso nos PDFs
  admin.js               interface da Administração
  app.js                 navegação e Visão geral
docs/MIGRACAO.md         plano de migração para HostGator (PHP + MySQL)
docs/schema.sql          esquema MySQL correspondente
```

## Executar localmente

Abra `index.html` direto no navegador (duplo clique) **ou**, para simular melhor o GitHub Pages:

```
cd plataforma-indicacoes
python3 -m http.server 8000     # depois acesse http://localhost:8000
```

## Publicar no GitHub Pages

1. Crie um repositório no GitHub e envie todo o conteúdo desta pasta (o `index.html` deve ficar na raiz).
2. Em **Settings → Pages**, em *Build and deployment*, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.
3. Aguarde alguns minutos; o endereço será `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.

Todos os caminhos são relativos e as bibliotecas estão na pasta `vendor/`, então funciona em subpasta sem ajustes.

## Usar em vários computadores (base publicada)

Os dados importados ficam no navegador de quem importou. Para todos verem a mesma base:
1. Importe o CSV em **Administração** e clique em **Gerar arquivo para publicar** (baixa `indicacoes.json`; por padrão sem a coluna Members).
2. No GitHub, entre na pasta `data` do repositório → **Add file → Upload files** → envie `indicacoes.json` → **Commit changes**.
3. Em 1–2 minutos, qualquer computador que abrir o site carrega a base sozinho (Ctrl+F5 se não atualizar).

Se um navegador tiver importações locais ainda não publicadas e sair uma base publicada mais nova, a plataforma mostra um aviso e deixa escolher entre usar a publicada ou manter os dados locais. Em repositório público, o arquivo também é público.

## Regiões do município

As cinco regiões e seus bairros ficam em `js/config.js` (`regioes`). A região de cada indicação é derivada do bairro ao carregar a base, então alterar a lista vale sem reimportar o CSV. Ela aparece nos filtros da Pesquisa, das Estatísticas e dos Relatórios, no detalhe da indicação e nos gráficos. Bairro informado que não conste em nenhuma região aparece como “Não classificada” e é listado em Administração → Inconsistências. Muriqui consta em Pendotiba e em Leste na lista fornecida; fica em Pendotiba (a primeira).

## Relatórios em PDF

Em **Relatórios**, filtre por bairro (vários), subcategoria (várias), situação, período (data de protocolo ou de ingresso no SISCAM) e palavra-chave; escolha quais seções entram, o título, o texto de abertura (ou deixe o automático) e a ordem da relação. O PDF (A4, no modelo do mandato, sem mapa) é gerado no navegador, com pré-visualização e download.

## Configurar o mapa

Em `js/config.js`, preencha `mapaIframeUrl` com a URL de incorporação do seu Google My Maps (`https://www.google.com/maps/d/embed?mid=...`). O mapa precisa estar público ou com link compartilhável. Enquanto estiver vazio, a página Mapa mostra as instruções.

## Atualizar os dados (CSV do Trello)

1. No Trello, exporte pelo Amazing Fields (mesmo formato do arquivo de exemplo). **Não edite a planilha.**
2. Em **Administração**, arraste o CSV.
3. Confira o resumo: novos, atualizados (com o que mudou campo a campo), sem alteração, ignorados e erros.
4. Clique em **Confirmar importação**. Indicadores, pesquisa e gráficos atualizam sozinhos.

Regras: cada registro é identificado pelo **link do cartão do Trello** (único e estável); reimportar o mesmo arquivo não duplica nada; registros que existem na base mas não estão no arquivo são **mantidos**; as 3 listas de controle ("ESTATÍSTICAS") e o cartão "OUTROS/TEMPLATE" são ignorados (configurável em `listasIgnoradas`). Todas as 26 colunas originais são preservadas e voltam na exportação.

## Limitações da versão estática

- Os dados importados ficam no navegador de quem importou; para compartilhar, publique o arquivo `data/indicacoes.json` (ver acima). Limpar dados do site apaga a cópia local (exporte CSV como backup).
- **Não há login** nem controle de acesso, e a plataforma não simula um. Qualquer pessoa com o link vê a interface (a base só existe no navegador de quem importou).
- O CSV não traz **região** nem **população/votos por bairro** (esses dados do Looker Studio vinham de outras fontes).
- As colunas Latitude/Longitude/Address/Location vêm **vazias** do Trello; por isso o mapa é por iframe. Um mapa próprio exigiria geocodificar `ENDEREÇO MAPS`.

## Pronto para migrar para PHP + MySQL

Toda a interface fala apenas com `Repo` (`repository.js`). Trocar o armazenamento é implementar o mesmo contrato do adaptador (`db-api.js` já tem o esqueleto) e mudar `storage: 'api'` em `config.js`. Detalhes e SQL em `docs/MIGRACAO.md`.
