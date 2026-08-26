# Compras da Casa

A lista de compras da casa, compartilhada: todo mundo vê e atualiza a mesma lista, os
lembretes aparecem em pop-up e os preços que a casa cadastra viram uma comparação
entre mercados.

Projeto independente — não depende de nenhum outro sistema.

## O que ele faz

**Uma casa, várias pessoas.** Entra-se com **nome da casa + nome da pessoa**, sem senha.
Só entra quem já está cadastrado na casa: quem criou a casa cadastra as outras pessoas na
aba Casa, e pode excluir quem sair de lá — excluir derruba o acesso na hora.

O link de convite carrega um código curto que serve só para preencher o nome da casa na
tela de entrada; ele não dá acesso a nada sozinho.

**Lista compartilhada.** Adicionar no topo, marcar com um toque, ver quem adicionou e
quem comprou. As telas se atualizam a cada 8 segundos, então duas pessoas no mercado
enxergam a mesma coisa.

**Lembretes em pop-up.** Quando vence, o aviso abre por cima de qualquer aba, com
*Concluir*, *1 hora* e *Amanhã*. Aceita repetição (a cada X dias/semanas/meses) e pode
jogar o item na lista ao concluir — bom para o que se repete: ração, café, produto de
limpeza. Com permissão do navegador, o aviso também aparece fora da aba.

**Não comprar.** Uma aba para registrar empresas e produtos que a casa decidiu não
comprar mais, com o motivo. Não fica só anotado: quando alguém digita um item que contém
um desses nomes, o aviso aparece na hora — antes de adicionar — e a linha do item na lista
fica marcada com o motivo. O reconhecimento é por trecho do nome ("Marca Ruim" pega "Leite
da Marca Ruim"); termos com menos de 4 letras só valem exatos, para não dar alarme falso.

**Comparação de preços.** Alimentada pelo que a casa cadastra: pela aba Preços ou
informando o valor na hora de marcar o item como comprado. Mostra o melhor mercado por
produto, se o preço subiu ou caiu desde o último registro e quanto a lista de hoje
sairia em cada mercado.

Ao registrar um preço dá para informar o **conteúdo da embalagem** (900 ml, 1 kg, 500 g,
30 un). Com ele, a comparação passa a ser **por litro, quilo ou unidade** — é o que revela
que 900 ml por R$ 10,00 sai mais caro que 1 L por R$ 10,50, e que a caixa de 30 ovos por
R$ 20,00 (R$ 0,67 cada) ganha da bandeja de 12 por R$ 9,00 (R$ 0,75 cada). O campo é opcional: sem ele, a comparação
segue pelo preço da embalagem, e a tela avisa quando falta o conteúdo em algum mercado.
Para comparar tamanhos diferentes do mesmo produto, escreva o produto **sem o tamanho no
nome** e informe o conteúdo no campo.

O ranking da lista compara só os itens que têm preço em **todos** os mercados. Somar listas
com coberturas diferentes faria o mercado com menos preços cadastrados parecer o mais barato.

## Como roda

| Camada | O que é |
|---|---|
| Site | React + Vite + Tailwind, servido como assets estáticos do Worker |
| API | O mesmo Worker (`worker/index.js`), em `/api` — mesmo endereço do site, sem CORS |
| Banco | Cloudflare D1 (`casa-compras-db`), ligado pela binding `DB` do `wrangler.toml` |

Uma pessoa = um token opaco, guardado no navegador dela e também num cookie gravado pelo
servidor (`HttpOnly`, `SameSite=Lax`, 400 dias). O cookie é o que mantém a pessoa logada:
alguns navegadores limpam o armazenamento local sozinhos — o Safari do iPhone faz isso
depois de alguns dias sem visita — e o cookie sobrevive a essa limpeza.

O token resolve o membro e, por consequência, a casa. Nenhuma rota aceita o id da casa
vindo do cliente, então ninguém alcança a casa de outra pessoa.

Sem senha, quem souber o nome da casa e o nome de alguém cadastrado consegue entrar. Para
uma lista de compras da família isso é o equilíbrio certo entre atrito e proteção; se um
dia precisar de mais, o caminho natural é um PIN por casa.

## Rodando na sua máquina

```bash
npm install

# 1) cria as tabelas no banco LOCAL de teste
npm run db:local

# 2) sobe o Worker (site + API + D1 local) em :8788
npm run dev:api

# 3) em outro terminal, sobe o site em :5173 (já com proxy do /api para o :8788)
npm run dev
```

## Publicando

O deploy é automático a cada push na `main` (workflow `.github/workflows/deploy.yml`).
O repositório precisa de dois segredos em *Settings → Secrets and variables → Actions*:

- `CLOUDFLARE_API_TOKEN` — token com permissão de editar Workers e D1
- `CLOUDFLARE_ACCOUNT_ID` — id da conta Cloudflare

O schema do banco de produção já está aplicado. Para recriá-lo do zero, ou para publicar
da sua máquina:

```bash
npm run db:remoto
npm run deploy      # ou deixe o push na main fazer isso
```

## Estrutura

```
worker/index.js             Worker: serve o site e a API (casas, pessoas, itens, lembretes, preços, não comprar)
schema.sql                  Tabelas do D1
migrations/                 Mudanças de schema já aplicadas em produção
src/lib/                    Cliente da API, sessão, notificações e a comparação de preços
src/pages/                  Telas: entrada, lista, lembretes, preços, casa e o pop-up
wrangler.toml               Nome do Worker, pasta dos assets e a ligação com o banco
```

## Limite conhecido

O pop-up depende do app estar aberto (aba em primeiro ou segundo plano). Avisar com o
app completamente fechado exigiria Web Push com VAPID e um agendador no servidor.
