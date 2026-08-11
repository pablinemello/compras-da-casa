// Cliente da API. A API é servida pelo próprio site (o mesmo Worker, em /api), então
// não há endereço externo, chave nem CORS: caminho relativo e pronto.
//
// A sessão viaja de duas formas: o token guardado no navegador (cabeçalho Authorization)
// e o cookie que o servidor grava. Quando o navegador limpa o armazenamento local — o
// Safari do iPhone faz isso sozinho depois de alguns dias — o cookie continua valendo,
// então a chamada vai sem cabeçalho e mesmo assim é reconhecida.

import { clearSession, getToken } from './session';
import type { Avoid, AvoidKind, ContentUnit, House, HouseState, Item, Me, Member, Price, Reminder } from './types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}, auth = true): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) {
    // Sem token local a chamada segue assim mesmo: o cookie de sessão responde por ela.
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(path, { ...options, headers, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'Sem conexão. Verifique a internet e tente de novo.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // O token deixou de valer (a pessoa saiu da casa em outro aparelho): limpa a
    // sessão para o app voltar sozinho à tela de entrada.
    if (response.status === 401) clearSession();
    throw new ApiError(response.status, (data as { error?: string }).error || 'Não deu certo. Tente de novo.');
  }
  return data as T;
}

type EntryResponse = { house: House; member: Me & { token: string } };

export const api = {
  criarCasa(houseName: string, memberName: string) {
    return request<EntryResponse>('/api/casas', {
      method: 'POST',
      body: JSON.stringify({ house_name: houseName, member_name: memberName }),
    }, false);
  },

  /** Entrar é por nome da casa + nome da pessoa, e a pessoa precisa já estar cadastrada. */
  entrar(houseName: string, memberName: string) {
    return request<EntryResponse>('/api/entrar', {
      method: 'POST',
      body: JSON.stringify({ house_name: houseName, member_name: memberName }),
    }, false);
  },

  /** O link de convite traz só o código; daqui sai o nome da casa para preencher a tela. */
  casaPorCodigo(code: string) {
    return request<{ name: string }>(`/api/casas/${encodeURIComponent(code)}`, {}, false);
  },

  adicionarPessoa(name: string) {
    return request<{ member: Member }>('/api/membros', { method: 'POST', body: JSON.stringify({ name }) });
  },

  removerPessoa(memberId: string) {
    return request<{ ok: true; eu_mesmo: boolean }>(`/api/membros/${memberId}`, { method: 'DELETE' });
  },

  /** "Ainda estou logado?" — responde pelo cookie, sem depender da cópia local. */
  sessao() {
    return request<{ dentro: boolean; house?: House; me?: Me }>('/api/sessao');
  },

  estado() {
    return request<HouseState>('/api/estado');
  },

  criarItem(input: { name: string; qty?: number; unit?: string; category?: string | null; note?: string | null }) {
    return request<{ item: Item }>('/api/itens', { method: 'POST', body: JSON.stringify(input) });
  },

  atualizarItem(itemId: string, input: Partial<Pick<Item, 'name' | 'qty' | 'unit' | 'category' | 'note'>> & {
    done?: boolean;
    price?: number | null;
    store?: string | null;
    content?: number | null;
    content_unit?: ContentUnit | null;
  }) {
    return request<{ item: Item; price: Price | null }>(`/api/itens/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  removerItem(itemId: string) {
    return request<{ ok: true }>(`/api/itens/${itemId}`, { method: 'DELETE' });
  },

  limparComprados() {
    return request<{ ok: true; removed: number }>('/api/itens/limpar', { method: 'POST', body: '{}' });
  },

  criarLembrete(input: {
    title: string;
    note?: string | null;
    due_at: number;
    repeat_kind?: string;
    repeat_every?: number;
    add_to_list?: boolean;
  }) {
    return request<{ reminder: Reminder }>('/api/lembretes', { method: 'POST', body: JSON.stringify(input) });
  },

  atualizarLembrete(reminderId: string, input: Record<string, unknown>) {
    return request<{ reminder: Reminder }>(`/api/lembretes/${reminderId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  adiarLembrete(reminderId: string, minutes: number) {
    return request<{ reminder: Reminder }>(`/api/lembretes/${reminderId}/adiar`, {
      method: 'POST',
      body: JSON.stringify({ minutes }),
    });
  },

  concluirLembrete(reminderId: string) {
    return request<{ reminder: Reminder; item: Item | null }>(`/api/lembretes/${reminderId}/concluir`, {
      method: 'POST',
      body: '{}',
    });
  },

  removerLembrete(reminderId: string) {
    return request<{ ok: true }>(`/api/lembretes/${reminderId}`, { method: 'DELETE' });
  },

  registrarPreco(input: {
    product: string; store: string; price: number; qty?: number; unit?: string;
    content?: number | null; content_unit?: ContentUnit | null;
  }) {
    return request<{ price: Price }>('/api/precos', { method: 'POST', body: JSON.stringify(input) });
  },

  removerPreco(priceId: string) {
    return request<{ ok: true }>(`/api/precos/${priceId}`, { method: 'DELETE' });
  },

  vetar(input: { name: string; kind: AvoidKind; reason?: string | null }) {
    return request<{ avoid: Avoid }>('/api/nao-comprar', { method: 'POST', body: JSON.stringify(input) });
  },

  atualizarVeto(avoidId: string, input: { name?: string; kind?: AvoidKind; reason?: string | null }) {
    return request<{ avoid: Avoid }>(`/api/nao-comprar/${avoidId}`, { method: 'PATCH', body: JSON.stringify(input) });
  },

  removerVeto(avoidId: string) {
    return request<{ ok: true }>(`/api/nao-comprar/${avoidId}`, { method: 'DELETE' });
  },

  sairDaCasa() {
    return request<{ ok: true }>('/api/sair', { method: 'DELETE' });
  },
};
