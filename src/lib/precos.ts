// Comparação de preços a partir do que a casa cadastra — não há tabela de produtos
// nem catálogo de mercado. Cada registro é "produto X custou R$ Y (por qty/unidade)
// no mercado Z", e daí sai tudo: melhor preço por produto, variação e quanto a lista
// atual sairia em cada mercado.

import type { ContentUnit, Item, Price } from './types';

/**
 * Base de comparação: volume vira litro, peso vira quilo, e o que vem contado fica em
 * unidade — 30 ovos por R$ 20,00 é R$ 0,67 o ovo, o único jeito de comparar com a
 * bandeja de 12.
 */
export type BaseMedida = 'L' | 'kg' | 'un';

/** Em que base cada unidade de conteúdo cai. */
export function baseDaUnidade(unidade: ContentUnit): BaseMedida {
  if (unidade === 'ml' || unidade === 'L') return 'L';
  if (unidade === 'g' || unidade === 'kg') return 'kg';
  return 'un';
}

/** Por quanto dividir o conteúdo para chegar na base (ml e g vêm em milésimos). */
function fatorDaUnidade(unidade: ContentUnit): number {
  return unidade === 'ml' || unidade === 'g' ? 1000 : 1;
}

/** Nome por extenso da base, para as frases da tela ("dá R$ 0,67 por unidade"). */
export const NOME_DA_BASE: Record<BaseMedida, string> = {
  L: 'litro',
  kg: 'quilo',
  un: 'unidade',
};

/**
 * Preço por litro/quilo/unidade a partir dos campos crus do formulário. Fica aqui, e
 * não dentro de cada tela, porque os dois formulários que registram preço mostram a
 * mesma prévia — e uma conta dessas duplicada é uma conta que diverge com o tempo.
 */
export function calcularPorMedida(
  preco: number, quantidade: number, conteudo: number, unidade: ContentUnit,
): { valor: number; base: BaseMedida } | null {
  if (!(preco > 0) || !(conteudo > 0)) return null;
  const embalagens = quantidade > 0 ? quantidade : 1;
  const total = (conteudo / fatorDaUnidade(unidade)) * embalagens;
  if (!(total > 0)) return null;
  return { valor: preco / total, base: baseDaUnidade(unidade) };
}

/**
 * Quanto o registro traz no total, na base de comparação — conteúdo da embalagem vezes
 * o número de embalagens. É o denominador do "preço por litro/quilo", que é o único
 * jeito honesto de comparar 900 ml contra 1 L, ou 400 g contra 1 kg.
 * Devolve null quando o conteúdo não foi informado (o registro segue valendo pelo preço
 * da embalagem, só não entra na conta por medida).
 */
export function medidaTotal(price: Price): { valor: number; base: BaseMedida } | null {
  if (!price.content || price.content <= 0 || !price.content_unit) return null;
  const embalagens = price.qty > 0 ? price.qty : 1;
  return {
    valor: (price.content / fatorDaUnidade(price.content_unit)) * embalagens,
    base: baseDaUnidade(price.content_unit),
  };
}

/** Preço por litro/quilo/unidade de um registro, ou null se o conteúdo não foi informado. */
export function precoPorMedida(price: Price): { valor: number; base: BaseMedida } | null {
  if (!price.content || price.content <= 0 || !price.content_unit) return null;
  return calcularPorMedida(price.price, price.qty, price.content, price.content_unit);
}

// Mesma normalização do Worker: "Leite Ninho 400g" e "leite ninho 400G" são o mesmo
// produto. Precisa ficar igual dos dois lados para o agrupamento bater.
export function chaveNormalizada(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export type StorePrice = {
  store: string;
  storeKey: string;
  price: number;
  qty: number;
  unit: string;
  unitPrice: number;
  /** Conteúdo informado da embalagem, quando houver ("900 ml", "1 kg"). */
  content: number | null;
  contentUnit: string | null;
  /** Preço por litro/quilo — null quando o conteúdo não foi informado. */
  perMeasure: number | null;
  measureBase: BaseMedida | null;
  at: number;
  by: string | null;
  /** Preço unitário do registro anterior no MESMO mercado — mostra se subiu ou caiu. */
  previousUnitPrice: number | null;
};

export type ProductSummary = {
  key: string;
  product: string;
  stores: StorePrice[];
  best: StorePrice;
  worst: StorePrice;
  /** Quanto se economiza comprando no mercado mais barato, na métrica usada abaixo. */
  savings: number;
  savingsPct: number;
  /**
   * true quando TODOS os mercados informaram conteúdo na mesma base — só aí a ordenação
   * usa o preço por litro/quilo. Com um registro sem conteúdo, comparar por medida
   * misturaria coisas diferentes, então cai para o preço da embalagem.
   */
  porMedida: boolean;
  measureBase: BaseMedida | null;
  records: number;
  lastAt: number;
};

/** Consolida o histórico bruto em um resumo por produto (mais recente de cada mercado). */
export function resumirProdutos(prices: Price[]): ProductSummary[] {
  const byProduct = new Map<string, Price[]>();
  for (const price of prices) {
    const list = byProduct.get(price.product_key);
    if (list) list.push(price);
    else byProduct.set(price.product_key, [price]);
  }

  const summaries: ProductSummary[] = [];
  byProduct.forEach((records, key) => {
    const ordered = [...records].sort((a, b) => b.created_at - a.created_at);

    const byStore = new Map<string, Price[]>();
    for (const record of ordered) {
      const list = byStore.get(record.store_key);
      if (list) list.push(record);
      else byStore.set(record.store_key, [record]);
    }

    const stores: StorePrice[] = [];
    byStore.forEach((storeRecords) => {
      const latest = storeRecords[0];
      const previous = storeRecords[1] || null;
      const qty = latest.qty > 0 ? latest.qty : 1;
      const porMedida = precoPorMedida(latest);
      stores.push({
        store: latest.store,
        storeKey: latest.store_key,
        price: latest.price,
        qty,
        unit: latest.unit,
        unitPrice: latest.price / qty,
        content: latest.content,
        contentUnit: latest.content_unit,
        perMeasure: porMedida ? porMedida.valor : null,
        measureBase: porMedida ? porMedida.base : null,
        at: latest.created_at,
        by: latest.created_by,
        previousUnitPrice: previous ? previous.price / (previous.qty > 0 ? previous.qty : 1) : null,
      });
    });

    // Comparar por medida só é honesto se todo mundo informou o conteúdo na mesma base —
    // não dá para pôr "R$/L", "R$/kg" e "R$/un" na mesma fila.
    const bases = new Set(stores.map((s) => s.measureBase));
    const porMedida = stores.every((s) => s.perMeasure != null) && bases.size === 1;
    const base = porMedida ? (stores[0].measureBase as BaseMedida) : null;
    const valor = (s: StorePrice) => (porMedida ? (s.perMeasure as number) : s.unitPrice);

    stores.sort((a, b) => valor(a) - valor(b));
    const best = stores[0];
    const worst = stores[stores.length - 1];

    summaries.push({
      key,
      product: ordered[0].product,
      stores,
      best,
      worst,
      savings: valor(worst) - valor(best),
      savingsPct: valor(worst) > 0 ? ((valor(worst) - valor(best)) / valor(worst)) * 100 : 0,
      porMedida,
      measureBase: base,
      records: ordered.length,
      lastAt: ordered[0].created_at,
    });
  });

  return summaries.sort((a, b) => b.lastAt - a.lastAt);
}

export type ItemEstimate = {
  item: Item;
  /** null quando esse mercado nunca teve preço registrado para o produto. */
  estimate: number | null;
  /** true quando a unidade do preço é diferente da unidade do item (conta aproximada). */
  approximate: boolean;
};

export type StoreEstimate = {
  store: string;
  storeKey: string;
  /** Soma dos itens da lista que TÊM preço neste mercado. */
  total: number;
  covered: number;
  missing: string[];
  /** Soma considerando só a cesta comparável (itens com preço em todos os mercados). */
  comparableTotal: number;
  items: ItemEstimate[];
};

export type Comparison = {
  stores: StoreEstimate[];
  /** Itens com preço conhecido em TODOS os mercados — a única comparação justa. */
  comparableItems: Item[];
  best: StoreEstimate | null;
  /** Diferença entre o mercado mais caro e o mais barato na cesta comparável. */
  savings: number;
  /** Itens da lista sem nenhum preço cadastrado em mercado nenhum. */
  unpriced: Item[];
};

/**
 * Estima quanto a lista pendente sairia em cada mercado, usando o preço mais recente
 * de cada produto naquele mercado. Mercados têm coberturas diferentes, então o ranking
 * usa a "cesta comparável" (itens presentes em todos) — comparar somas de listas
 * diferentes daria vantagem falsa a quem tem menos preços cadastrados.
 */
export function compararMercados(items: Item[], prices: Price[]): Comparison {
  const pending = items.filter((item) => !item.done);

  // Preço mais recente por (produto, mercado).
  const latest = new Map<string, Price>();
  const storeNames = new Map<string, string>();
  for (const price of prices) {
    storeNames.set(price.store_key, price.store);
    const key = `${price.product_key}|${price.store_key}`;
    const current = latest.get(key);
    if (!current || price.created_at > current.created_at) latest.set(key, price);
  }

  const storeKeys = [...storeNames.keys()];
  if (pending.length === 0 || storeKeys.length === 0) {
    return { stores: [], comparableItems: [], best: null, savings: 0, unpriced: pending };
  }

  const estimateFor = (item: Item, storeKey: string): ItemEstimate => {
    const price = latest.get(`${chaveNormalizada(item.name)}|${storeKey}`);
    if (!price) return { item, estimate: null, approximate: false };
    const unitPrice = price.price / (price.qty > 0 ? price.qty : 1);
    return {
      item,
      estimate: unitPrice * (item.qty > 0 ? item.qty : 1),
      approximate: price.unit !== item.unit,
    };
  };

  const stores: StoreEstimate[] = storeKeys.map((storeKey) => {
    const estimates = pending.map((item) => estimateFor(item, storeKey));
    const priced = estimates.filter((e) => e.estimate != null);
    return {
      store: storeNames.get(storeKey) as string,
      storeKey,
      total: priced.reduce((sum, e) => sum + (e.estimate as number), 0),
      covered: priced.length,
      missing: estimates.filter((e) => e.estimate == null).map((e) => e.item.name),
      comparableTotal: 0,
      items: estimates,
    };
  }).filter((store) => store.covered > 0);

  const comparableItems = pending.filter((item) =>
    stores.length > 0 && stores.every((store) => latest.has(`${chaveNormalizada(item.name)}|${store.storeKey}`))
  );

  for (const store of stores) {
    store.comparableTotal = comparableItems.reduce((sum, item) => {
      const estimate = estimateFor(item, store.storeKey).estimate;
      return sum + (estimate || 0);
    }, 0);
  }

  // Com cesta comparável, o ranking é por ela. Sem cesta (mercados sem produto em
  // comum), ordena por cobertura e depois pelo total — e a tela avisa a limitação.
  const ranked = [...stores].sort((a, b) => (
    comparableItems.length > 0
      ? a.comparableTotal - b.comparableTotal
      : (b.covered - a.covered) || (a.total - b.total)
  ));

  const savings = comparableItems.length > 0 && ranked.length > 1
    ? ranked[ranked.length - 1].comparableTotal - ranked[0].comparableTotal
    : 0;

  const unpriced = pending.filter((item) =>
    !stores.some((store) => latest.has(`${chaveNormalizada(item.name)}|${store.storeKey}`))
  );

  return {
    stores: ranked,
    comparableItems,
    best: ranked[0] || null,
    savings,
    unpriced,
  };
}

/** Mercados já usados pela casa, do mais frequente para o menos — alimenta os selects. */
export function mercadosConhecidos(prices: Price[]): string[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const price of prices) {
    const current = counts.get(price.store_key);
    if (current) current.count += 1;
    else counts.set(price.store_key, { name: price.store, count: 1 });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).map((entry) => entry.name);
}

/** Produtos já cadastrados, do mais recente para o mais antigo (autocomplete). */
export function produtosConhecidos(prices: Price[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const price of [...prices].sort((a, b) => b.created_at - a.created_at)) {
    if (seen.has(price.product_key)) continue;
    seen.add(price.product_key);
    names.push(price.product);
  }
  return names;
}

export function formatarPreco(value: number | null | undefined): string {
  if (value == null || !isFinite(value)) return '—';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}
