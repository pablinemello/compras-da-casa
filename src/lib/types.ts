// Tipos do app "Compras da Casa". Todas as datas são epoch em milissegundos —
// é o que o Worker grava (INTEGER), então não há ambiguidade de fuso horário.

export type House = { id: string; name: string; code: string };

export type Me = { id: string; name: string };

export type Member = {
  id: string;
  name: string;
  created_at: number;
  last_seen_at: number;
};

export type Item = {
  id: string;
  house_id: string;
  name: string;
  qty: number;
  unit: string;
  category: string | null;
  note: string | null;
  done: 0 | 1;
  done_at: number | null;
  done_by: string | null;
  created_by: string | null;
  created_at: number;
  updated_at: number;
};

export type RepeatKind = 'none' | 'dias' | 'semanas' | 'meses';

export type Reminder = {
  id: string;
  house_id: string;
  title: string;
  note: string | null;
  due_at: number;
  repeat_kind: RepeatKind;
  repeat_every: number;
  active: 0 | 1;
  add_to_list: 0 | 1;
  created_by: string | null;
  created_at: number;
  updated_at: number;
};

export type Price = {
  id: string;
  house_id: string;
  product: string;
  product_key: string;
  store: string;
  store_key: string;
  price: number;
  /** Quantas embalagens foram compradas por esse preço. */
  qty: number;
  unit: string;
  /** Quanto vem na embalagem (900, 1, 500...). Opcional. */
  content: number | null;
  /** Unidade do conteúdo — é o que permite o preço por litro/quilo. */
  content_unit: ContentUnit | null;
  created_by: string | null;
  created_at: number;
};

export type AvoidKind = 'produto' | 'empresa';

/** Empresa ou produto que a casa decidiu não comprar mais, e o porquê. */
export type Avoid = {
  id: string;
  house_id: string;
  kind: AvoidKind;
  name: string;
  name_key: string;
  reason: string | null;
  created_by: string | null;
  created_at: number;
  updated_at: number;
};

export type HouseState = {
  house: House;
  me: Me;
  members: Member[];
  items: Item[];
  reminders: Reminder[];
  prices: Price[];
  avoid: Avoid[];
};

export type Session = {
  /** null quando a cópia local sumiu e quem sustenta a sessão é o cookie do servidor. */
  token: string | null;
  house: House;
  member: Me;
};

export const REPEAT_LABELS: Record<RepeatKind, string> = {
  none: 'Não repete',
  dias: 'A cada X dias',
  semanas: 'A cada X semanas',
  meses: 'A cada X meses',
};

// Unidades comuns de supermercado — usadas nos selects de item e de preço.
export const UNITS = ['un', 'kg', 'g', 'L', 'ml', 'pct', 'cx', 'dz'];

// Unidades de conteúdo da embalagem: viram litro, quilo ou unidade na comparação.
// "un" cobre o que vem contado em vez de pesado — 30 ovos, 20 sacos, 12 rolos.
export type ContentUnit = 'ml' | 'L' | 'g' | 'kg' | 'un';
export const CONTENT_UNITS: ContentUnit[] = ['ml', 'L', 'g', 'kg', 'un'];

export const CATEGORIES = [
  'Hortifruti',
  'Açougue',
  'Padaria',
  'Laticínios',
  'Mercearia',
  'Bebidas',
  'Limpeza',
  'Higiene',
  'Pet',
  'Outros',
];
