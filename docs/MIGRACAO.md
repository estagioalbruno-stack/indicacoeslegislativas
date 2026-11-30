# Migração para HostGator (PHP + MySQL)

## O que já está preparado

| Componente | Situação |
|---|---|
| `repository.js` | Único ponto de acesso a dados; a interface nunca usa IndexedDB diretamente. |
| `db-indexeddb.js` / `db-api.js` | Mesmo contrato (`init, getAll, bulkPut, clear, getMeta, setMeta, addLog, getLogs`). Basta ativar `storage: 'api'`. |
| `schema.js` / `import.js` | Normalização e detecção de novos/alterados rodam no navegador e independem do banco. |
| `docs/schema.sql` | Tabelas MySQL equivalentes ao modelo. |

## Endpoints PHP esperados (pasta `/api`)

| Método e rota | Função |
|---|---|
| `GET ping.php` | verifica sessão/conexão |
| `GET indicacoes.php` | lista todos os registros (JSON, mesmo formato do modelo em `schema.js`) |
| `POST indicacoes.php` `{registros:[…]}` | upsert por `id` (`INSERT … ON DUPLICATE KEY UPDATE`) |
| `DELETE indicacoes.php` | limpa a base (apenas administrador) |
| `GET/PUT meta.php` | metadados (`headers`, `ultimaAtualizacao`) |
| `GET/POST importacoes.php` | histórico de importações |

## Passos

1. Criar o banco no cPanel e executar `docs/schema.sql`.
2. Implementar os endpoints com PDO e **autenticação real** (sessão + senha com `password_hash`, HTTPS, CSRF). Escrita (importar/limpar) só para administradores; leitura conforme a política de transparência desejada.
3. Em `js/config.js`: `storage: 'api'`, `apiBaseUrl: 'https://seudominio.com.br/api'`.
4. Importar o CSV pela área Administração (o ID do cartão continua sendo a chave de deduplicação).
5. Opcional: mover filtro e busca para o servidor (`LIKE`/`FULLTEXT`) se a base crescer para dezenas de milhares de linhas; hoje tudo é filtrado em memória, sem problema com milhares.

## Observações

- O campo `raw` (todas as colunas originais) é guardado como JSON para nunca perder informação; os campos derivados têm colunas próprias para consulta rápida.
- O mapa pode deixar de ser iframe quando houver latitude/longitude (`MapaPage.coordenadas()` já filtra os registros geocodificados; Leaflet pode ser acrescentado em `vendor/`).
