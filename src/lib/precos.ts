// Comparação de preços a partir do que a casa cadastra — não há tabela de produtos
// nem catálogo de mercado. Cada registro é "produto X custou R$ Y (por qty/unidade)
// no mercado Z", e daí sai tudo: melhor preço por produto, variação e quanto a lista
// atual sairia em cada mercado.

import type { Item, Price } from './types';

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
  /** Quanto se economiza por unidade comprando no mercado mais barato. */
  savings: number;
  savingsPct: number;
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
      stores.push({
        store: latest.store,
        storeKey: latest.store_key,
        price: latest.price,
        qty,
        unit: latest.unit,
        unitPrice: latest.price / qty,
        at: latest.created_at,
        by: latest.created_by,
        previousUnitPrice: previous ? previous.price / (previous.qty > 0 ? previous.qty : 1) : null,
      });
    });

    stores.sort((a, b) => a.unitPrice - b.unitPrice);
    const best = stores[0];
    const worst = stores[stores.length - 1];

    summaries.push({
      key,
      product: ordered[0].product,
      stores,
      best,
      worst,
      savings: worst.unitPrice - best.unitPrice,
      savingsPct: worst.unitPrice > 0 ? ((worst.unitPrice - best.unitPrice) / worst.unitPrice) * 100 : 0,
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
