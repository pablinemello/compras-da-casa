// Sessão local do app de compras. Guardamos o token do membro (que é quem dá acesso
// à casa) e uma cópia dos dados da casa para a tela abrir instantânea, antes mesmo
// da primeira resposta da API. É separado do login do CRM de propósito: quem usa a
// lista de compras é a família, não o corretor.

import type { House, Me, Session } from './types';

const TOKEN_KEY = 'compras_token';
const HOUSE_KEY = 'compras_casa';
const MEMBER_KEY = 'compras_membro';

export function getSession(): Session | null {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const house = localStorage.getItem(HOUSE_KEY);
    const member = localStorage.getItem(MEMBER_KEY);
    if (!token || !house || !member) return null;
    return { token, house: JSON.parse(house) as House, member: JSON.parse(member) as Me };
  } catch {
    return null;
  }
}

export function setSession(token: string, house: House, member: Me): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(HOUSE_KEY, JSON.stringify(house));
  localStorage.setItem(MEMBER_KEY, JSON.stringify(member));
}

// Mantém a cópia local em dia quando a casa é renomeada ou o nome do membro muda.
export function updateSessionHouse(house: House, member: Me): void {
  localStorage.setItem(HOUSE_KEY, JSON.stringify(house));
  localStorage.setItem(MEMBER_KEY, JSON.stringify(member));
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(HOUSE_KEY);
  localStorage.removeItem(MEMBER_KEY);
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
