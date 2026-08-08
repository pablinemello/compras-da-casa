-- Passa a entrada de "código da casa" para "nome da casa + nome da pessoa".
-- Já aplicada no banco de produção; fica versionada para reproduzir o passo.
--
-- Para o login por nome funcionar, o nome precisa identificar sem ambiguidade: uma casa
-- por nome, e uma pessoa por nome dentro da casa. O banco tinha duplicatas porque, no
-- modelo antigo, cada entrada pelo código criava uma pessoa nova — quem perdia a sessão
-- e entrava de novo virava outro "Arthur". Consolidamos antes de criar os índices.
--
-- Itens, lembretes e preços guardam o AUTOR PELO NOME (created_by/done_by são texto),
-- não pelo id da pessoa, então remover as linhas duplicadas não desliga nada da lista.

ALTER TABLE houses ADD COLUMN name_key TEXT;
ALTER TABLE members ADD COLUMN name_key TEXT;

-- lower(trim(...)) reproduz a normalização do servidor para nomes sem acento, que é o
-- caso dos dados existentes. Nomes acentuados criados daqui em diante já nascem com a
-- chave calculada pelo próprio Worker.
UPDATE houses SET name_key = lower(trim(name)) WHERE name_key IS NULL;
UPDATE members SET name_key = lower(trim(name)) WHERE name_key IS NULL;

-- De cada grupo de pessoas com o mesmo nome na mesma casa, mantém a de acesso mais
-- recente (a sessão que provavelmente está aberta no celular de alguém).
DELETE FROM members
WHERE id NOT IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (
      PARTITION BY house_id, name_key ORDER BY last_seen_at DESC, created_at ASC
    ) AS posicao
    FROM members
  )
  WHERE posicao = 1
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_houses_name_key ON houses(name_key);
CREATE UNIQUE INDEX IF NOT EXISTS idx_members_house_name ON members(house_id, name_key);
