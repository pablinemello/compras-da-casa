// Sessão local do app. Guardamos o token do membro (que é quem dá acesso à casa) e uma
// cópia dos dados da casa, para a tela abrir instantânea antes da primeira resposta.
//
// Esta cópia é conveniência, não a fonte da verdade: alguns navegadores apagam o
// armazenamento local por conta própria. Quem garante continuar dentro é o cookie de
// sessão gravado pelo servidor — por isso a sessão pode existir sem token aqui, com a
// casa recuperada da API (ver restaurarSessao).

import type { House, Me, Session } from './types';

const TOKEN_KEY = 'compras_token';
const HOUSE_KEY = 'compras_casa';
const MEMBER_KEY = 'compras_membro';

export function getSession(): Session | null {
  try {
    const house = localStorage.getItem(HOUSE_KEY);
    const member = localStorage.getItem(MEMBER_KEY);
    if (!house || !member) return null;
    return {
      token: localStorage.getItem(TOKEN_KEY),
      house: JSON.parse(house) as House,
      member: JSON.parse(member) as Me,
    };
  } catch {
    return null;
  }
}

export function setSession(token: string | null, house: House, member: Me): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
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
