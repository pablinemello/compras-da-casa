# Compras da Casa

A lista de compras da casa, compartilhada: todo mundo vê e atualiza a mesma lista, os
lembretes aparecem em pop-up e os preços que a casa cadastra viram uma comparação
entre mercados.

Projeto independente — não depende de nenhum outro sistema.

## O que ele faz

**Uma casa, várias pessoas.** Quem cria a casa recebe um código de 6 caracteres e um
link de convite. Quem abre o link só escreve o nome e já está dentro: mesma lista,
mesmos lembretes, mesmos preços. Sem e-mail, sem senha, sem cadastro.

**Lista compartilhada.** Adicionar no topo, marcar com um toque, ver quem adicionou e
quem comprou. As telas se atualizam a cada 8 segundos, então duas pessoas no mercado
enxergam a mesma coisa.

**Lembretes em pop-up.** Quando vence, o aviso abre por cima de qualquer aba, com
*Concluir*, *1 hora* e *Amanhã*. Aceita repetição (a cada X dias/semanas/meses) e pode
jogar o item na lista ao concluir — bom para o que se repete: ração, café, produto de
limpeza. Com permissão do navegador, o aviso também aparece fora da aba.

**Comparação de preços.** Alimentada pelo que a casa cadastra: pela aba Preços ou
informando o valor na hora de marcar o item como comprado. Mostra o melhor mercado por
produto, se o preço subiu ou caiu desde o último registro e quanto a lista de hoje
sairia em cada mercado.

O ranking compara só os itens que têm preço em **todos** os mercados. Somar listas com
coberturas diferentes faria o mercado com menos preços cadastrados parecer o mais barato.

## Como roda

| Camada | O que é |
|---|---|
| Site | React + Vite + Tailwind, publicado no Cloudflare Pages |
| API | Cloudflare Pages Functions em `functions/api/` — mesmo endereço do site, sem CORS |
| Banco | Cloudflare D1 (`casa-compras-db`), ligado pela binding `DB` do `wrangler.toml` |

Uma pessoa = um token opaco guardado no navegador dela, enviado em
`Authorization: Bearer`. O token resolve o membro e, por consequência, a casa — nenhuma
rota aceita o id da casa vindo do cliente, então ninguém alcança a casa de outra pessoa.

## Rodando na sua máquina

```bash
npm install

# 1) cria as tabelas no banco LOCAL de teste
npm run db:local

# 2) sobe a API (Pages Functions + D1 local) em :8788
npm run dev:api

# 3) em outro terminal, sobe o site em :5173 (já com proxy do /api para o :8788)
npm run dev
```

## Publicando

O deploy é automático a cada push na `main` (workflow `.github/workflows/deploy.yml`).
O repositório precisa de dois segredos em *Settings → Secrets and variables → Actions*:

- `CLOUDFLARE_API_TOKEN` — token com permissão de editar Cloudflare Pages
- `CLOUDFLARE_ACCOUNT_ID` — id da conta Cloudflare

Na primeira vez, crie o projeto de Pages com o nome `compras-da-casa` (é o `name` do
`wrangler.toml`) e aplique o schema no banco de produção:

```bash
npm run db:remoto
npm run deploy      # ou deixe o push na main fazer isso
```

## Estrutura

```
functions/api/[[rota]].js   API inteira (casas, itens, lembretes, preços)
schema.sql                  Tabelas do D1
src/lib/                    Cliente da API, sessão, notificações e a comparação de preços
src/pages/                  Telas: entrada, lista, lembretes, preços, casa e o pop-up
wrangler.toml               Nome do projeto Pages e a ligação com o banco
```

## Limite conhecido

O pop-up depende do app estar aberto (aba em primeiro ou segundo plano). Avisar com o
app completamente fechado exigiria Web Push com VAPID e um agendador no servidor.
