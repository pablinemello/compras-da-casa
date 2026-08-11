-- Conteúdo da embalagem no registro de preço, para comparar por litro/quilo.
-- Já aplicada em produção. Adição pura: as colunas aceitam vazio, e todo preço já
-- cadastrado continua valendo como está (só não entra na conta por medida).
--
-- Sem isso, "R$ 10,00 o pacote" parecia mais barato que "R$ 12,00 o pacote" mesmo quando
-- o primeiro tinha 900 g e o segundo 1 kg.

ALTER TABLE prices ADD COLUMN content REAL;        -- quanto vem na embalagem (900, 1, 500...)
ALTER TABLE prices ADD COLUMN content_unit TEXT;   -- ml | L | g | kg
