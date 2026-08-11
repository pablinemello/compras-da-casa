// Casca do app: decide entre a tela de entrada e as abas, mantém o estado da casa
// atualizado e deixa o pop-up de lembrete montado o tempo todo (para ele poder abrir
// esteja o usuário em qualquer aba).
//
// Não há biblioteca de rotas: o app tem uma tela só. O único caminho que importa é o
// link de convite, /entrar/CODIGO, que é lido direto do endereço.

import { useEffect, useState } from 'react';
import { AlarmClock, AlertCircle, Ban, Home, Loader2, ShoppingBasket, Tag, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { getSession, setSession, updateSessionHouse } from '@/lib/session';
import { useEstado } from '@/lib/useEstado';
import Entrar from '@/pages/Entrar';
import Lista from '@/pages/Lista';
import Lembretes from '@/pages/Lembretes';
import Precos from '@/pages/Precos';
import NaoComprar from '@/pages/NaoComprar';
import Casa from '@/pages/Casa';
import { LembretePopup } from '@/pages/LembretePopup';

type Aba = 'lista' | 'lembretes' | 'precos' | 'evitar' | 'casa';

const ABAS: { id: Aba; label: string; icone: typeof Home }[] = [
  { id: 'lista', label: 'Lista', icone: ShoppingBasket },
  { id: 'lembretes', label: 'Lembretes', icone: AlarmClock },
  { id: 'precos', label: 'Preços', icone: Tag },
  { id: 'evitar', label: 'Não comprar', icone: Ban },
  { id: 'casa', label: 'Casa', icone: Home },
];

/** Lê o código do convite em /entrar/ABC123 (aceita minúsculas e barra no fim). */
function codigoDoConvite(): string | undefined {
  const partes = window.location.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
  if (partes.length === 2 && partes[0].toLowerCase() === 'entrar') {
    const codigo = partes[1].toUpperCase().replace(/[^A-Z0-9]/g, '');
    return codigo || undefined;
  }
  return undefined;
}

export default function App() {
  const [sessao, setSessao] = useState(() => getSession());
  // Sem cópia local, ainda pode haver o cookie de sessão: perguntamos ao servidor antes
  // de mandar a pessoa para a tela de entrada.
  const [restaurando, setRestaurando] = useState(() => getSession() === null);
  const [aba, setAba] = useState<Aba>('lista');
  const [erro, setErro] = useState<string | null>(null);

  const { estado, carregando, sincronizando, expirou, recarregar } = useEstado(!!sessao);

  useEffect(() => {
    if (!restaurando) return;
    let cancelado = false;
    api.sessao()
      .then((resposta) => {
        if (cancelado || !resposta.dentro || !resposta.house || !resposta.me) return;
        // Token fica null: quem autentica daqui em diante é o cookie.
        setSession(null, resposta.house, resposta.me);
        setSessao(getSession());
      })
      .catch(() => { /* sem rede ou sem cookie — cai na tela de entrada */ })
      .finally(() => { if (!cancelado) setRestaurando(false); });
    return () => { cancelado = true; };
  }, [restaurando]);

  // Token vencido (a pessoa saiu da casa em outro aparelho): volta para a entrada.
  useEffect(() => {
    if (expirou) setSessao(null);
  }, [expirou]);

  // Mantém a cópia local em dia (o nome da casa ou do membro pode ter mudado).
  useEffect(() => {
    if (estado) updateSessionHouse(estado.house, estado.me);
  }, [estado]);

  // Depois de entrar pelo convite, tira o código do endereço: recarregar a página
  // não deve mandar a pessoa de volta para a tela de entrada.
  useEffect(() => {
    if (sessao && window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
    }
  }, [sessao]);

  useEffect(() => {
    if (!erro) return;
    const timer = setTimeout(() => setErro(null), 5000);
    return () => clearTimeout(timer);
  }, [erro]);

  if (restaurando) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <Loader2 size={26} className="animate-spin text-emerald-600" />
      </div>
    );
  }

  if (!sessao) {
    return <Entrar codigoConvite={codigoDoConvite()} onEntrou={() => setSessao(getSession())} />;
  }

  if (carregando || !estado) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <Loader2 size={26} className="animate-spin text-emerald-600" />
        <p className="text-sm text-zinc-400">Carregando a casa...</p>
      </div>
    );
  }

  const vencidos = estado.reminders.filter((r) => r.active && r.due_at <= Date.now()).length;

  async function acaoLembrete(acao: Promise<unknown>) {
    try {
      await acao;
      recarregar();
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : 'Não deu certo. Tente de novo.');
    }
  }

  return (
    <div className="min-h-screen pb-20 sm:pb-6">
      <header className="sticky top-0 z-30 bg-emerald-600 text-white">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 shrink-0 rounded-xl bg-white/15 flex items-center justify-center">
            <ShoppingBasket size={19} />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-bold leading-tight truncate">{estado.house.name}</h1>
            <p className="text-[11px] text-emerald-100 leading-tight">
              {estado.members.length} {estado.members.length === 1 ? 'pessoa' : 'pessoas'} na casa
            </p>
          </div>
          {sincronizando && <Loader2 size={15} className="animate-spin text-emerald-100 shrink-0" />}
        </div>

        {/* Abas no topo (desktop) — no celular ficam na barra de baixo. */}
        <nav className="hidden sm:block border-t border-white/10">
          <div className="max-w-2xl mx-auto px-2 flex">
            {ABAS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setAba(item.id)}
                className={`relative flex items-center gap-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                  aba === item.id ? 'text-white' : 'text-emerald-100 hover:text-white'
                }`}
              >
                <item.icone size={16} />
                {item.label}
                {item.id === 'lembretes' && vencidos > 0 && (
                  <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-amber-950 text-[10px] font-bold flex items-center justify-center">
                    {vencidos}
                  </span>
                )}
                {aba === item.id && <span className="absolute left-3 right-3 bottom-0 h-0.5 bg-white rounded-full" />}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-5">
        {aba === 'lista' && <Lista state={estado} recarregar={recarregar} onErro={setErro} />}
        {aba === 'lembretes' && <Lembretes state={estado} recarregar={recarregar} onErro={setErro} />}
        {aba === 'precos' && <Precos state={estado} recarregar={recarregar} onErro={setErro} />}
        {aba === 'evitar' && <NaoComprar state={estado} recarregar={recarregar} onErro={setErro} />}
        {aba === 'casa' && (
          <Casa state={estado} recarregar={recarregar} onSaiu={() => setSessao(null)} onErro={setErro} />
        )}
      </main>

      {/* Barra inferior (celular) */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-zinc-200 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {ABAS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setAba(item.id)}
              className={`relative flex flex-col items-center gap-0.5 py-2.5 px-0.5 text-[10px] leading-tight text-center font-semibold transition-colors ${
                aba === item.id ? 'text-emerald-600' : 'text-zinc-400'
              }`}
            >
              <item.icone size={20} />
              {item.label}
              {item.id === 'lembretes' && vencidos > 0 && (
                <span className="absolute top-1 right-[14%] min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {vencidos}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {erro && (
        <div className="fixed bottom-20 sm:bottom-6 inset-x-0 z-50 px-4 flex justify-center">
          <div className="flex items-start gap-2 max-w-sm w-full bg-zinc-900 text-white rounded-xl px-3 py-2.5 shadow-xl">
            <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
            <p className="text-sm flex-1 leading-snug">{erro}</p>
            <button type="button" onClick={() => setErro(null)} className="shrink-0 text-zinc-400 hover:text-white" aria-label="Fechar aviso">
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      <LembretePopup
        reminders={estado.reminders}
        onConcluir={(reminder) => acaoLembrete(api.concluirLembrete(reminder.id))}
        onAdiar={(reminder, minutos) => acaoLembrete(api.adiarLembrete(reminder.id, minutos))}
      />
    </div>
  );
}
