/* Compras da Casa — Worker único: serve o site (assets estáticos do dist/) e a API
   em /api no MESMO endereço, então não há serviço separado nem CORS no meio.

   Os arquivos estáticos são entregues pela própria plataforma antes do código rodar;
   este Worker só é chamado no que não é arquivo: as rotas /api e os caminhos do app
   (como /entrar/CODIGO), que devolvem o index.html para o React assumir dali.

   Autenticação: cada pessoa que entra na casa ganha um token opaco guardado no
   navegador dela e enviado em "Authorization: Bearer <token>". O token resolve o
   membro e, por consequência, a casa — nenhuma rota aceita house_id vindo do cliente,
   então ninguém alcança a casa de outra pessoa sem o token.

   Datas: sempre epoch em milissegundos (INTEGER), para não haver dúvida de fuso. */

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8' };

// Tetos por casa — evitam que um erro de loop no cliente encha o banco.
const LIMITS = { members: 30, items: 400, reminders: 100, prices: 4000, avoid: 300 };

// Alfabeto sem caracteres ambíguos (0/O, 1/I) — o código é ditado por voz/WhatsApp.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/* Sessão: além do token que o app guarda no navegador, o servidor grava um cookie
   com o mesmo token. É o cookie que faz a pessoa continuar dentro por meses — o
   armazenamento local do site é apagado sozinho por alguns navegadores (o Safari do
   iPhone limpa depois de alguns dias sem visita), e um cookie posto pelo servidor
   sobrevive a essa limpeza. 400 dias é o teto que os navegadores aceitam hoje.
   SameSite=Lax faz o cookie não acompanhar POST/PATCH/DELETE vindos de outro site. */
const COOKIE_NOME = 'compras_token';
const COOKIE_DIAS = 400;

function cookieDeSessao(token, seguro) {
  const base = `${COOKIE_NOME}=${token}; Path=/; Max-Age=${COOKIE_DIAS * 24 * 60 * 60}; HttpOnly; SameSite=Lax`;
  return seguro ? `${base}; Secure` : base;
}

function cookieApagado(seguro) {
  const base = `${COOKIE_NOME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`;
  return seguro ? `${base}; Secure` : base;
}

function tokenDoCookie(request) {
  const cru = request.headers.get('Cookie') || '';
  const achado = cru.match(new RegExp(`(?:^|;\\s*)${COOKIE_NOME}=([a-f0-9]{64})`, 'i'));
  return achado ? achado[1] : null;
}

// Em http (desenvolvimento) o cookie não pode levar Secure, senão o navegador descarta.
function conexaoSegura(request) {
  return new URL(request.url).protocol === 'https:';
}

function json(data, status = 200, cookie) {
  const headers = cookie ? { ...JSON_HEADERS, 'Set-Cookie': cookie } : JSON_HEADERS;
  return new Response(JSON.stringify(data), { status, headers });
}

function fail(status, message) {
  return json({ error: message }, status);
}

function id() {
  return crypto.randomUUID();
}

function token() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function houseCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

// "Leite Ninho 400g " e "leite ninho 400G" viram a mesma chave — é o que permite
// comparar o preço do mesmo produto entre mercados sem obrigar cadastro prévio.
function normalizeKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function text(value, max) {
  const s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  return s.slice(0, max);
}

function optionalText(value, max) {
  const s = text(value, max);
  return s === '' ? null : s;
}

function positiveNumber(value, fallback, max) {
  const n = typeof value === 'number' ? value : parseFloat(String(value).replace(',', '.'));
  if (!isFinite(n) || n <= 0) return fallback;
  return Math.min(n, max);
}

function timestamp(value) {
  const n = typeof value === 'number' ? value : parseInt(String(value), 10);
  if (!isFinite(n) || n <= 0) return null;
  return n;
}

/* Próxima ocorrência de um lembrete recorrente: avança a partir do vencimento até
   passar de "now", para que concluir com atraso não gere uma fila de disparos
   atrasados. A conta é em UTC — o Brasil não tem mais horário de verão, então o
   horário local do lembrete se mantém. */
function nextDueAt(dueAt, kind, every, now) {
  const step = Math.max(1, Math.min(365, every || 1));
  let next = dueAt;
  let guard = 0;
  while (next <= now && guard < 500) {
    const d = new Date(next);
    if (kind === 'dias') d.setUTCDate(d.getUTCDate() + step);
    else if (kind === 'semanas') d.setUTCDate(d.getUTCDate() + step * 7);
    else if (kind === 'meses') d.setUTCMonth(d.getUTCMonth() + step);
    else return null;
    next = d.getTime();
    guard += 1;
  }
  return next > now ? next : null;
}

async function countRows(db, table, houseId) {
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE house_id = ?`).bind(houseId).first();
  return row ? row.n : 0;
}

/* Resolve o membro pelo token: primeiro o cabeçalho Authorization (o app manda quando
   ainda tem a cópia local), senão o cookie de sessão. Retorna null se nenhum vale. */
async function authenticate(request, db) {
  const header = request.headers.get('Authorization') || '';
  const doHeader = header.match(/^Bearer\s+([a-f0-9]{64})$/i);
  const token = doHeader ? doHeader[1] : tokenDoCookie(request);
  if (!token) return null;
  const member = await db
    .prepare('SELECT m.*, h.name AS house_name, h.code AS house_code FROM members m JOIN houses h ON h.id = m.house_id WHERE m.token = ?')
    .bind(token)
    .first();
  return member || null;
}

async function readBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : {};
  } catch {
    return {};
  }
}

/* ---------------------------------------------------------------- casa / membros */

async function createHouse(body, db, seguro) {
  const houseName = text(body.house_name, 60);
  const memberName = text(body.member_name, 40);
  if (!houseName) return fail(400, 'Informe o nome da casa.');
  if (!memberName) return fail(400, 'Informe o seu nome.');

  // O nome da casa é a "identidade" no login, então não pode repetir.
  const houseKey = normalizeKey(houseName);
  const existente = await db.prepare('SELECT id FROM houses WHERE name_key = ?').bind(houseKey).first();
  if (existente) return fail(409, 'Já existe uma casa com esse nome. Escolha outro.');

  const now = Date.now();
  const houseId = id();

  // Colisão de código é improvável (32^6), mas a coluna é UNIQUE: tentamos algumas vezes.
  let code = null;
  for (let attempt = 0; attempt < 5 && !code; attempt += 1) {
    const candidate = houseCode();
    try {
      await db.prepare('INSERT INTO houses (id, name, name_key, code, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(houseId, houseName, houseKey, candidate, now).run();
      code = candidate;
    } catch (err) {
      if (!String(err).includes('UNIQUE')) throw err;
    }
  }
  if (!code) return fail(500, 'Não consegui criar a casa. Tente de novo.');

  const memberToken = token();
  const memberId = id();
  await db.prepare('INSERT INTO members (id, house_id, name, name_key, token, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(memberId, houseId, memberName, normalizeKey(memberName), memberToken, now, now).run();

  return json({
    house: { id: houseId, name: houseName, code },
    member: { id: memberId, name: memberName, token: memberToken },
  }, 201, cookieDeSessao(memberToken, seguro));
}

/* Entrar: nome da casa + nome da pessoa, e a pessoa precisa já estar cadastrada na
   casa. É o que dá sentido a excluir alguém — antes, qualquer um com o código entrava
   digitando um nome novo, e cada entrada criava uma pessoa a mais. */
async function loginHouse(body, db, seguro) {
  const houseName = text(body.house_name, 60);
  const memberName = text(body.member_name, 40);
  if (!houseName) return fail(400, 'Informe o nome da casa.');
  if (!memberName) return fail(400, 'Informe o seu nome.');

  const house = await db.prepare('SELECT * FROM houses WHERE name_key = ?').bind(normalizeKey(houseName)).first();
  if (!house) return fail(404, 'Não encontrei essa casa. Confira o nome com quem já usa.');

  const member = await db.prepare('SELECT * FROM members WHERE house_id = ? AND name_key = ?')
    .bind(house.id, normalizeKey(memberName)).first();
  if (!member) {
    return fail(404, `${memberName} ainda não está na casa ${house.name}. Peça para alguém de lá adicionar você.`);
  }

  await db.prepare('UPDATE members SET last_seen_at = ? WHERE id = ?').bind(Date.now(), member.id).run();

  return json({
    house: { id: house.id, name: house.name, code: house.code },
    member: { id: member.id, name: member.name, token: member.token },
  }, 200, cookieDeSessao(member.token, seguro));
}

/* O link de convite carrega só o código da casa, e ele serve apenas para preencher o
   nome da casa na tela de entrada — não dá acesso a nada por si só. */
async function houseByCode(code, db) {
  const house = await db.prepare('SELECT name FROM houses WHERE code = ?')
    .bind(text(code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '')).first();
  if (!house) return fail(404, 'Casa não encontrada.');
  return json({ name: house.name });
}

async function createMember(body, member, db) {
  const name = text(body.name, 40);
  if (!name) return fail(400, 'Informe o nome da pessoa.');
  if (await countRows(db, 'members', member.house_id) >= LIMITS.members) {
    return fail(400, 'Esta casa já atingiu o limite de pessoas.');
  }

  const nameKey = normalizeKey(name);
  const existente = await db.prepare('SELECT id FROM members WHERE house_id = ? AND name_key = ?')
    .bind(member.house_id, nameKey).first();
  if (existente) return fail(409, `Já existe alguém chamado ${name} nesta casa.`);

  const now = Date.now();
  const novoId = id();
  await db.prepare('INSERT INTO members (id, house_id, name, name_key, token, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(novoId, member.house_id, name, nameKey, token(), now, now).run();

  const criado = await db.prepare('SELECT id, name, created_at, last_seen_at FROM members WHERE id = ?').bind(novoId).first();
  return json({ member: criado }, 201);
}

/* Excluir alguém encerra a sessão dessa pessoa na hora (o token dela deixa de resolver).
   Excluir a si mesmo é permitido e equivale a sair da casa de vez. */
async function deleteMember(memberId, member, db, seguro) {
  const alvo = await db.prepare('SELECT * FROM members WHERE id = ? AND house_id = ?')
    .bind(memberId, member.house_id).first();
  if (!alvo) return fail(404, 'Pessoa não encontrada nesta casa.');

  const total = await countRows(db, 'members', member.house_id);
  if (total <= 1) return fail(400, 'A casa precisa de pelo menos uma pessoa.');

  await db.prepare('DELETE FROM members WHERE id = ?').bind(memberId).run();

  const euMesmo = alvo.id === member.id;
  return json({ ok: true, eu_mesmo: euMesmo }, 200, euMesmo ? cookieApagado(seguro) : undefined);
}

/* Estado completo da casa numa chamada só: o app faz polling deste endpoint, então
   quem está no mercado vê o que a outra pessoa marcou em poucos segundos. */
async function houseState(member, db) {
  const houseId = member.house_id;
  const [members, items, reminders, prices, avoid] = await Promise.all([
    db.prepare('SELECT id, name, created_at, last_seen_at FROM members WHERE house_id = ? ORDER BY created_at').bind(houseId).all(),
    db.prepare('SELECT * FROM items WHERE house_id = ? ORDER BY done, created_at DESC').bind(houseId).all(),
    db.prepare('SELECT * FROM reminders WHERE house_id = ? ORDER BY active DESC, due_at').bind(houseId).all(),
    db.prepare('SELECT * FROM prices WHERE house_id = ? ORDER BY created_at DESC LIMIT 1000').bind(houseId).all(),
    db.prepare('SELECT * FROM avoid WHERE house_id = ? ORDER BY created_at DESC').bind(houseId).all(),
  ]);

  return json({
    house: { id: houseId, name: member.house_name, code: member.house_code },
    me: { id: member.id, name: member.name },
    members: members.results || [],
    items: items.results || [],
    reminders: reminders.results || [],
    prices: prices.results || [],
    avoid: avoid.results || [],
  });
}

/* ------------------------------------------------------------------------ itens */

async function createItem(body, member, db) {
  const name = text(body.name, 80);
  if (!name) return fail(400, 'Informe o nome do item.');
  if (await countRows(db, 'items', member.house_id) >= LIMITS.items) {
    return fail(400, 'A lista está cheia. Apague itens já comprados antes de adicionar mais.');
  }

  const now = Date.now();
  const item = {
    id: id(),
    qty: positiveNumber(body.qty, 1, 9999),
    unit: text(body.unit, 10) || 'un',
    category: optionalText(body.category, 30),
    note: optionalText(body.note, 140),
  };

  await db.prepare(
    `INSERT INTO items (id, house_id, name, qty, unit, category, note, done, done_at, done_by, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?, ?)`
  ).bind(item.id, member.house_id, name, item.qty, item.unit, item.category, item.note, member.name, now, now).run();

  const criado = await db.prepare('SELECT * FROM items WHERE id = ?').bind(item.id).first();
  return json({ item: criado }, 201);
}

async function updateItem(itemId, body, member, db) {
  const current = await db.prepare('SELECT * FROM items WHERE id = ? AND house_id = ?').bind(itemId, member.house_id).first();
  if (!current) return fail(404, 'Item não encontrado.');

  const now = Date.now();
  const name = body.name === undefined ? current.name : text(body.name, 80) || current.name;
  const qty = body.qty === undefined ? current.qty : positiveNumber(body.qty, current.qty, 9999);
  const unit = body.unit === undefined ? current.unit : text(body.unit, 10) || current.unit;
  const category = body.category === undefined ? current.category : optionalText(body.category, 30);
  const note = body.note === undefined ? current.note : optionalText(body.note, 140);

  let done = current.done;
  let doneAt = current.done_at;
  let doneBy = current.done_by;
  if (body.done !== undefined) {
    done = body.done ? 1 : 0;
    doneAt = done ? now : null;
    doneBy = done ? member.name : null;
  }

  await db.prepare(
    `UPDATE items SET name = ?, qty = ?, unit = ?, category = ?, note = ?, done = ?, done_at = ?, done_by = ?, updated_at = ?
     WHERE id = ? AND house_id = ?`
  ).bind(name, qty, unit, category, note, done, doneAt, doneBy, now, itemId, member.house_id).run();

  // Marcar como comprado junto com preço/mercado alimenta a comparação sem exigir um
  // segundo cadastro: é o momento em que a pessoa está com a nota na mão.
  let price = null;
  const priceValue = body.price === undefined || body.price === null || body.price === ''
    ? null
    : positiveNumber(body.price, 0, 999999);
  const storeName = text(body.store, 40);
  if (done && priceValue && storeName) {
    price = await insertPrice({
      product: name, store: storeName, price: priceValue, qty, unit,
      content: body.content, content_unit: text(body.content_unit, 4),
    }, member, db);
  }

  const item = await db.prepare('SELECT * FROM items WHERE id = ?').bind(itemId).first();
  return json({ item, price });
}

async function deleteItem(itemId, member, db) {
  await db.prepare('DELETE FROM items WHERE id = ? AND house_id = ?').bind(itemId, member.house_id).run();
  return json({ ok: true });
}

async function clearDoneItems(member, db) {
  const result = await db.prepare('DELETE FROM items WHERE house_id = ? AND done = 1').bind(member.house_id).run();
  return json({ ok: true, removed: result.meta ? result.meta.changes : 0 });
}

/* -------------------------------------------------------------------- lembretes */

function reminderFromBody(body, current, member) {
  const kindRaw = body.repeat_kind === undefined && current ? current.repeat_kind : text(body.repeat_kind, 10);
  return {
    title: body.title === undefined && current ? current.title : text(body.title, 80),
    note: body.note === undefined && current ? current.note : optionalText(body.note, 140),
    due_at: body.due_at === undefined && current ? current.due_at : timestamp(body.due_at),
    repeat_kind: ['none', 'dias', 'semanas', 'meses'].includes(kindRaw) ? kindRaw : 'none',
    repeat_every: Math.round(positiveNumber(
      body.repeat_every === undefined && current ? current.repeat_every : body.repeat_every, 1, 365
    )),
    add_to_list: body.add_to_list === undefined && current ? current.add_to_list : (body.add_to_list ? 1 : 0),
    active: body.active === undefined && current ? current.active : (body.active === undefined ? 1 : (body.active ? 1 : 0)),
    created_by: current ? current.created_by : member.name,
    updated_at: Date.now(),
  };
}

async function createReminder(body, member, db) {
  const data = reminderFromBody(body, null, member);
  if (!data.title) return fail(400, 'Informe o que você quer ser lembrado.');
  if (!data.due_at) return fail(400, 'Informe a data e a hora do lembrete.');
  if (await countRows(db, 'reminders', member.house_id) >= LIMITS.reminders) {
    return fail(400, 'Você já tem lembretes demais. Apague algum antes de criar outro.');
  }

  const now = Date.now();
  const reminderId = id();
  await db.prepare(
    `INSERT INTO reminders (id, house_id, title, note, due_at, repeat_kind, repeat_every, active, add_to_list, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
  ).bind(
    reminderId, member.house_id, data.title, data.note, data.due_at,
    data.repeat_kind, data.repeat_every, data.add_to_list, data.created_by, now, now
  ).run();

  const reminder = await db.prepare('SELECT * FROM reminders WHERE id = ?').bind(reminderId).first();
  return json({ reminder }, 201);
}

async function updateReminder(reminderId, body, member, db) {
  const current = await db.prepare('SELECT * FROM reminders WHERE id = ? AND house_id = ?').bind(reminderId, member.house_id).first();
  if (!current) return fail(404, 'Lembrete não encontrado.');

  const data = reminderFromBody(body, current, member);
  if (!data.title) return fail(400, 'Informe o que você quer ser lembrado.');
  if (!data.due_at) return fail(400, 'Informe a data e a hora do lembrete.');

  await db.prepare(
    `UPDATE reminders SET title = ?, note = ?, due_at = ?, repeat_kind = ?, repeat_every = ?, active = ?, add_to_list = ?, updated_at = ?
     WHERE id = ? AND house_id = ?`
  ).bind(
    data.title, data.note, data.due_at, data.repeat_kind, data.repeat_every,
    data.active, data.add_to_list, data.updated_at, reminderId, member.house_id
  ).run();

  const reminder = await db.prepare('SELECT * FROM reminders WHERE id = ?').bind(reminderId).first();
  return json({ reminder });
}

async function snoozeReminder(reminderId, body, member, db) {
  const current = await db.prepare('SELECT id FROM reminders WHERE id = ? AND house_id = ?').bind(reminderId, member.house_id).first();
  if (!current) return fail(404, 'Lembrete não encontrado.');

  const minutes = Math.round(positiveNumber(body.minutes, 60, 60 * 24 * 30));
  await db.prepare('UPDATE reminders SET due_at = ?, active = 1, updated_at = ? WHERE id = ?')
    .bind(Date.now() + minutes * 60_000, Date.now(), reminderId).run();

  const reminder = await db.prepare('SELECT * FROM reminders WHERE id = ?').bind(reminderId).first();
  return json({ reminder });
}

/* Concluir: recorrente reagenda para a próxima ocorrência; avulso é desativado (fica
   no histórico e pode ser reativado). Se o lembrete pede, o item entra na lista. */
async function completeReminder(reminderId, member, db) {
  const current = await db.prepare('SELECT * FROM reminders WHERE id = ? AND house_id = ?').bind(reminderId, member.house_id).first();
  if (!current) return fail(404, 'Lembrete não encontrado.');

  const now = Date.now();
  let item = null;
  if (current.add_to_list) {
    const already = await db.prepare('SELECT id FROM items WHERE house_id = ? AND done = 0 AND lower(name) = lower(?)')
      .bind(member.house_id, current.title).first();
    if (!already && await countRows(db, 'items', member.house_id) < LIMITS.items) {
      const itemId = id();
      await db.prepare(
        `INSERT INTO items (id, house_id, name, qty, unit, category, note, done, done_at, done_by, created_by, created_at, updated_at)
         VALUES (?, ?, ?, 1, 'un', NULL, ?, 0, NULL, NULL, ?, ?, ?)`
      ).bind(itemId, member.house_id, current.title, 'Veio de um lembrete', member.name, now, now).run();
      item = await db.prepare('SELECT * FROM items WHERE id = ?').bind(itemId).first();
    }
  }

  const next = nextDueAt(current.due_at, current.repeat_kind, current.repeat_every, now);
  if (next) await db.prepare('UPDATE reminders SET due_at = ?, active = 1, updated_at = ? WHERE id = ?').bind(next, now, reminderId).run();
  else await db.prepare('UPDATE reminders SET active = 0, updated_at = ? WHERE id = ?').bind(now, reminderId).run();

  const reminder = await db.prepare('SELECT * FROM reminders WHERE id = ?').bind(reminderId).first();
  return json({ reminder, item });
}

async function deleteReminder(reminderId, member, db) {
  await db.prepare('DELETE FROM reminders WHERE id = ? AND house_id = ?').bind(reminderId, member.house_id).run();
  return json({ ok: true });
}

/* ----------------------------------------------------------------- não comprar */

async function createAvoid(body, member, db) {
  const name = text(body.name, 60);
  if (!name) return fail(400, 'Informe o produto ou a empresa.');
  if (await countRows(db, 'avoid', member.house_id) >= LIMITS.avoid) {
    return fail(400, 'A lista de não comprar está cheia.');
  }

  const nameKey = normalizeKey(name);
  const existente = await db.prepare('SELECT id FROM avoid WHERE house_id = ? AND name_key = ?')
    .bind(member.house_id, nameKey).first();
  if (existente) return fail(409, `${name} já está na lista de não comprar.`);

  const now = Date.now();
  const avoidId = id();
  await db.prepare(
    `INSERT INTO avoid (id, house_id, kind, name, name_key, reason, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    avoidId, member.house_id, body.kind === 'empresa' ? 'empresa' : 'produto',
    name, nameKey, optionalText(body.reason, 300), member.name, now, now
  ).run();

  const criado = await db.prepare('SELECT * FROM avoid WHERE id = ?').bind(avoidId).first();
  return json({ avoid: criado }, 201);
}

async function updateAvoid(avoidId, body, member, db) {
  const atual = await db.prepare('SELECT * FROM avoid WHERE id = ? AND house_id = ?')
    .bind(avoidId, member.house_id).first();
  if (!atual) return fail(404, 'Registro não encontrado.');

  const name = body.name === undefined ? atual.name : text(body.name, 60) || atual.name;
  const nameKey = normalizeKey(name);
  if (nameKey !== atual.name_key) {
    const outro = await db.prepare('SELECT id FROM avoid WHERE house_id = ? AND name_key = ? AND id <> ?')
      .bind(member.house_id, nameKey, avoidId).first();
    if (outro) return fail(409, `${name} já está na lista de não comprar.`);
  }

  const kind = body.kind === undefined ? atual.kind : (body.kind === 'empresa' ? 'empresa' : 'produto');
  const reason = body.reason === undefined ? atual.reason : optionalText(body.reason, 300);

  await db.prepare('UPDATE avoid SET kind = ?, name = ?, name_key = ?, reason = ?, updated_at = ? WHERE id = ? AND house_id = ?')
    .bind(kind, name, nameKey, reason, Date.now(), avoidId, member.house_id).run();

  const atualizado = await db.prepare('SELECT * FROM avoid WHERE id = ?').bind(avoidId).first();
  return json({ avoid: atualizado });
}

async function deleteAvoid(avoidId, member, db) {
  await db.prepare('DELETE FROM avoid WHERE id = ? AND house_id = ?').bind(avoidId, member.house_id).run();
  return json({ ok: true });
}

/* ---------------------------------------------------------------------- preços */

// Unidades de conteúdo aceitas — viram litro, quilo ou unidade na comparação. "un"
// cobre o que vem contado em vez de pesado: 30 ovos, 20 sacos, 12 rolos.
const CONTENT_UNITS = ['ml', 'L', 'g', 'kg', 'un'];

async function insertPrice(data, member, db) {
  const priceId = id();
  // Conteúdo é opcional e só entra em par: sem a unidade, o número não diz nada.
  const contentUnit = CONTENT_UNITS.includes(data.content_unit) ? data.content_unit : null;
  const content = contentUnit ? positiveNumber(data.content, 0, 100000) || null : null;

  await db.prepare(
    `INSERT INTO prices (id, house_id, product, product_key, store, store_key, price, qty, unit, content, content_unit, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    priceId, member.house_id, data.product, normalizeKey(data.product),
    data.store, normalizeKey(data.store), data.price, data.qty, data.unit,
    content, content ? contentUnit : null, member.name, Date.now()
  ).run();
  return db.prepare('SELECT * FROM prices WHERE id = ?').bind(priceId).first();
}

async function createPrice(body, member, db) {
  const product = text(body.product, 80);
  const store = text(body.store, 40);
  const price = positiveNumber(body.price, 0, 999999);
  if (!product) return fail(400, 'Informe o produto.');
  if (!store) return fail(400, 'Informe o mercado.');
  if (!price) return fail(400, 'Informe um preço válido.');

  if (await countRows(db, 'prices', member.house_id) >= LIMITS.prices) {
    // Histórico cheio: descarta os registros mais antigos para o app continuar usável.
    await db.prepare(
      'DELETE FROM prices WHERE id IN (SELECT id FROM prices WHERE house_id = ? ORDER BY created_at LIMIT 200)'
    ).bind(member.house_id).run();
  }

  const row = await insertPrice({
    product, store, price,
    qty: positiveNumber(body.qty, 1, 9999),
    unit: text(body.unit, 10) || 'un',
    content: body.content,
    content_unit: text(body.content_unit, 4),
  }, member, db);

  return json({ price: row }, 201);
}

async function deletePrice(priceId, member, db) {
  await db.prepare('DELETE FROM prices WHERE id = ? AND house_id = ?').bind(priceId, member.house_id).run();
  return json({ ok: true });
}

/* --------------------------------------------------------------------- roteador */

async function api(request, env) {
  const db = env.DB;
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  const parts = path.split('/').filter(Boolean); // ['api', 'itens', ':id', 'acao']
  const resource = parts[1];
  const resourceId = parts[2];
  const action = parts[3];

  if (!db) return fail(500, 'Banco não configurado neste ambiente.');
  if (!resource) return json({ ok: true, service: 'compras-da-casa' });

  const seguro = conexaoSegura(request);

  try {
    // Rotas abertas: criar a casa, entrar nela e ler o nome da casa de um convite.
    if (request.method === 'POST' && resource === 'casas' && !resourceId) {
      return await createHouse(await readBody(request), db, seguro);
    }
    if (request.method === 'POST' && resource === 'entrar') {
      return await loginHouse(await readBody(request), db, seguro);
    }
    if (request.method === 'GET' && resource === 'casas' && resourceId) {
      return await houseByCode(resourceId, db);
    }

    /* "Ainda estou logado?" — o app pergunta isso ao abrir, porque não consegue ler o
       cookie de sessão (ele é HttpOnly de propósito). Responde 200 nos dois casos: não
       estar logado é resposta legítima aqui, não erro. */
    if (request.method === 'GET' && resource === 'sessao') {
      const atual = await authenticate(request, db);
      if (!atual) return json({ dentro: false });
      return json({
        dentro: true,
        house: { id: atual.house_id, name: atual.house_name, code: atual.house_code },
        me: { id: atual.id, name: atual.name },
      });
    }

    const member = await authenticate(request, db);
    if (!member) return fail(401, 'Sessão expirada. Entre na casa novamente.');
    await db.prepare('UPDATE members SET last_seen_at = ? WHERE id = ?').bind(Date.now(), member.id).run();

    const body = request.method === 'GET' || request.method === 'DELETE' ? {} : await readBody(request);

    if (request.method === 'GET' && resource === 'estado') return await houseState(member, db);

    if (resource === 'itens') {
      if (request.method === 'POST' && resourceId === 'limpar') return await clearDoneItems(member, db);
      if (request.method === 'POST' && !resourceId) return await createItem(body, member, db);
      if (request.method === 'PATCH' && resourceId) return await updateItem(resourceId, body, member, db);
      if (request.method === 'DELETE' && resourceId) return await deleteItem(resourceId, member, db);
    }

    if (resource === 'lembretes') {
      if (request.method === 'POST' && !resourceId) return await createReminder(body, member, db);
      if (request.method === 'POST' && resourceId && action === 'adiar') return await snoozeReminder(resourceId, body, member, db);
      if (request.method === 'POST' && resourceId && action === 'concluir') return await completeReminder(resourceId, member, db);
      if (request.method === 'PATCH' && resourceId) return await updateReminder(resourceId, body, member, db);
      if (request.method === 'DELETE' && resourceId) return await deleteReminder(resourceId, member, db);
    }

    if (resource === 'precos') {
      if (request.method === 'POST' && !resourceId) return await createPrice(body, member, db);
      if (request.method === 'DELETE' && resourceId) return await deletePrice(resourceId, member, db);
    }

    if (resource === 'nao-comprar') {
      if (request.method === 'POST' && !resourceId) return await createAvoid(body, member, db);
      if (request.method === 'PATCH' && resourceId) return await updateAvoid(resourceId, body, member, db);
      if (request.method === 'DELETE' && resourceId) return await deleteAvoid(resourceId, member, db);
    }

    if (resource === 'membros') {
      if (request.method === 'POST' && !resourceId) return await createMember(body, member, db);
      if (request.method === 'DELETE' && resourceId) return await deleteMember(resourceId, member, db, seguro);
    }

    // Sair é só encerrar a sessão neste aparelho — a pessoa continua na casa e pode
    // entrar de novo com o nome. Quem some da casa é quem for excluído em /membros.
    if (request.method === 'DELETE' && resource === 'sair') {
      return json({ ok: true }, 200, cookieApagado(seguro));
    }

    return fail(404, 'Rota não encontrada.');
  } catch (err) {
    console.error('compras-da-casa', path, err && err.stack ? err.stack : err);
    return fail(500, 'Erro no servidor. Tente de novo em instantes.');
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return api(request, env);

    // Chegou aqui porque não é arquivo estático: é uma rota do app (/entrar/CODIGO).
    // Devolvemos o index.html com o status certo para o React assumir a navegação.
    const index = await env.ASSETS.fetch(new Request(new URL('/', url), request));
    return new Response(index.body, {
      status: 200,
      headers: index.headers,
    });
  },
};
