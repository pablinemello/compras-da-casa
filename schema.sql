-- Schema do app "Compras da Casa" (banco D1 casa-compras-db).
-- Já aplicado no banco de produção; fica versionado aqui para recriar o banco do zero:
--   npx wrangler d1 execute casa-compras-db --remote --file=worker-compras/schema.sql
-- Todas as datas são epoch em milissegundos (INTEGER) para não haver dúvida de fuso.

CREATE TABLE IF NOT EXISTS houses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,                     -- nome normalizado: é por ele que se entra
  code TEXT NOT NULL UNIQUE,                  -- token curto do link de convite
  created_at INTEGER NOT NULL
);
-- Duas casas com o mesmo nome tornariam o login ambíguo.
CREATE UNIQUE INDEX IF NOT EXISTS idx_houses_name_key ON houses(name_key);

CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  house_id TEXT NOT NULL,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,                     -- nome normalizado: é por ele que se entra
  token TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_members_house ON members(house_id);
-- Dois "Arthur" na mesma casa tornariam o login ambíguo.
CREATE UNIQUE INDEX IF NOT EXISTS idx_members_house_name ON members(house_id, name_key);

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  house_id TEXT NOT NULL,
  name TEXT NOT NULL,
  qty REAL NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'un',
  category TEXT,
  note TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  done_at INTEGER,
  done_by TEXT,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_items_house ON items(house_id, done);

CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY,
  house_id TEXT NOT NULL,
  title TEXT NOT NULL,
  note TEXT,
  due_at INTEGER NOT NULL,
  repeat_kind TEXT NOT NULL DEFAULT 'none',   -- none | dias | semanas | meses
  repeat_every INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  add_to_list INTEGER NOT NULL DEFAULT 0,     -- ao concluir, joga o item na lista
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reminders_house ON reminders(house_id, active, due_at);

CREATE TABLE IF NOT EXISTS prices (
  id TEXT PRIMARY KEY,
  house_id TEXT NOT NULL,
  product TEXT NOT NULL,
  product_key TEXT NOT NULL,                  -- nome normalizado (sem acento/caixa)
  store TEXT NOT NULL,
  store_key TEXT NOT NULL,
  price REAL NOT NULL,
  qty REAL NOT NULL DEFAULT 1,                -- quantas embalagens
  unit TEXT NOT NULL DEFAULT 'un',
  content REAL,                               -- quanto vem na embalagem (900, 1, 500...)
  content_unit TEXT,                          -- ml | L | g | kg | un — dá o preço por litro/quilo/unidade
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_prices_house ON prices(house_id, product_key, created_at);

-- Empresas e produtos que a casa decidiu não comprar mais.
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
