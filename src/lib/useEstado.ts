// Carrega o estado da casa e mantém atualizado. É o que faz duas pessoas no mercado
// verem a mesma lista: uma chamada só (/api/estado) a cada 8s, mais um recarregamento
// imediato ao voltar para a aba. Sem WebSocket — para uma lista de casa, o custo de
// manter conexão aberta não se paga.

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';
import type { HouseState } from './types';

const INTERVALO_MS = 8_000;

type Retorno = {
  estado: HouseState | null;
  carregando: boolean;
  sincronizando: boolean;
  /** Preenchido quando o token perdeu a validade — o app volta para a tela de entrada. */
  expirou: boolean;
  recarregar: () => void;
};

export function useEstado(ativo: boolean): Retorno {
  const [estado, setEstado] = useState<HouseState | null>(null);
  const [carregando, setCarregando] = useState(ativo);
  const [sincronizando, setSincronizando] = useState(false);
  const [expirou, setExpirou] = useState(false);
  // Evita que respostas de duas buscas simultâneas se atropelem.
  const buscando = useRef(false);

  const buscar = useCallback(async () => {
    if (!ativo || buscando.current) return;
    buscando.current = true;
    setSincronizando(true);
    try {
      setEstado(await api.estado());
      setExpirou(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setExpirou(true);
      // Falha de rede momentânea não limpa a tela: o próximo ciclo tenta de novo.
    } finally {
      buscando.current = false;
      setSincronizando(false);
      setCarregando(false);
    }
  }, [ativo]);

  useEffect(() => {
    if (!ativo) {
      setEstado(null);
      setCarregando(false);
      return;
    }
    setCarregando(true);
    buscar();
    const timer = setInterval(buscar, INTERVALO_MS);
    const aoVoltar = () => { if (document.visibilityState === 'visible') buscar(); };
    document.addEventListener('visibilitychange', aoVoltar);
    window.addEventListener('focus', buscar);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', aoVoltar);
      window.removeEventListener('focus', buscar);
    };
  }, [ativo, buscar]);

  return { estado, carregando, sincronizando, expirou, recarregar: buscar };
}
