-- Aba "Não comprar": empresas e produtos que a casa decidiu não comprar mais, com o
-- motivo. Já aplicada em produção. É adição pura — nenhuma tabela existente muda.
--
-- name_key guarda o nome normalizado (sem acento, minúsculo, espaços colapsados) para
-- que a lista de compras consiga reconhecer o que está vetado ao digitar o item.

CREATE TABLE IF NOT EXISTS avoid (
  id TEXT PRIMARY KEY,
  house_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'produto',       -- produto | empresa
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  reason TEXT,                                -- por que a casa parou de comprar
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_avoid_house ON avoid(house_id);
-- O mesmo nome não precisa aparecer duas vezes na lista da casa.
CREATE UNIQUE INDEX IF NOT EXISTS idx_avoid_house_name ON avoid(house_id, name_key);
