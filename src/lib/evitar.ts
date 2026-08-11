// Reconhece, pelo nome digitado na lista, o que a casa marcou como "não comprar".
// É o que transforma a aba numa proteção de verdade: sem isso, a decisão de não comprar
// mais uma marca ficaria só anotada num canto que ninguém abre na hora da compra.

import { chaveNormalizada } from './precos';
import type { Avoid } from './types';

/**
 * Devolve o veto que casa com o nome, ou null. A comparação é por trecho porque o alvo
 * costuma ser parte do item: veta-se "Nestlé" e escreve-se "Leite Ninho Nestlé".
 * A direção importa — o NOME DO ITEM tem que conter o termo vetado, nunca o contrário,
 * senão vetar "Sabão em pó da marca X" faria qualquer "sabão" cair na armadilha.
 */
export function vetoPara(nome: string, avoid: Avoid[]): Avoid | null {
  const chave = chaveNormalizada(nome);
  if (!chave) return null;

  let achado: Avoid | null = null;
  for (const veto of avoid) {
    if (!veto.name_key) continue;
    // Termos curtos ("oi", "sal") só valem exatos: como trecho pegariam meia lista.
    const casa = veto.name_key.length >= 4 ? chave.includes(veto.name_key) : chave === veto.name_key;
    if (!casa) continue;
    // Entre dois vetos que casam, mostra o mais específico (o nome mais longo).
    if (!achado || veto.name_key.length > achado.name_key.length) achado = veto;
  }
  return achado;
}
