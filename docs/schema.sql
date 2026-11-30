-- Esquema MySQL (utf8mb4) equivalente ao modelo de js/schema.js
CREATE TABLE indicacoes (
  id               VARCHAR(64)  NOT NULL PRIMARY KEY,   -- código do cartão do Trello (trello.com/c/<id>)
  id_tipo          VARCHAR(10)  NOT NULL DEFAULT 'trello',
  card_link        VARCHAR(255),
  nome             TEXT,
  titulo           TEXT,
  lista            VARCHAR(80),
  situacao         VARCHAR(60),
  controle         VARCHAR(20),                          -- NÃO é único (repete entre listas)
  numero_titulo    VARCHAR(20),
  siscam           VARCHAR(30),
  data_siscam      DATETIME NULL,
  processo         VARCHAR(30),
  protocolo        VARCHAR(30),
  data_protocolo   DATETIME NULL,
  progresso        DECIMAL(5,1) NULL,
  subcategoria     VARCHAR(80),
  bairro           VARCHAR(80),
  endereco_maps    VARCHAR(300),
  fiscalizacoes    JSON,
  membros          JSON,
  urgente          TINYINT(1) DEFAULT 0,
  labels           VARCHAR(120),
  prazo            DATETIME NULL,
  prazo_concluido  TINYINT(1) DEFAULT 0,
  inicio           DATETIME NULL,
  descricao        MEDIUMTEXT,
  ementa           MEDIUMTEXT,
  lat              VARCHAR(30),
  lng              VARCHAR(30),
  ano              SMALLINT NULL,
  mes              CHAR(7) NULL,
  raw              JSON NOT NULL,                        -- todas as colunas originais do CSV
  hash             VARCHAR(20) NOT NULL,
  criado_em        DATETIME NOT NULL,
  atualizado_em    DATETIME NOT NULL,
  KEY idx_ano (ano), KEY idx_bairro (bairro), KEY idx_situacao (situacao),
  KEY idx_siscam (siscam), KEY idx_data (data_siscam),
  FULLTEXT KEY ft_busca (nome, ementa, endereco_maps)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE meta (chave VARCHAR(60) PRIMARY KEY, valor JSON) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE importacoes (
  id INT AUTO_INCREMENT PRIMARY KEY, data DATETIME NOT NULL, arquivo VARCHAR(255),
  total_linhas INT, novos INT, atualizados INT, ignorados INT, erros INT, total_apos INT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
