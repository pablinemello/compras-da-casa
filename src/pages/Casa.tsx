// Tela da casa: o código de convite (que é o que faz várias pessoas caírem na MESMA
// lista), quem já está dentro e o botão de sair.

import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { BellRing, Check, Copy, LogOut, Share2, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { clearSession } from '@/lib/session';
import { permissaoNotificacao, pedirPermissaoNotificacao } from '@/lib/notificacoes';
import type { HouseState } from '@/lib/types';

type Props = {
  state: HouseState;
  onSaiu: () => void;
  onErro: (mensagem: string) => void;
};

export default function Casa({ state, onSaiu, onErro }: Props) {
  const [copiado, setCopiado] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [permissao, setPermissao] = useState(() => permissaoNotificacao());

  const linkConvite = `${window.location.origin}/entrar/${state.house.code}`;
  const mensagem = `Entra na nossa lista de compras "${state.house.name}"!\n\nCódigo: ${state.house.code}\n${linkConvite}`;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(linkConvite);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      onErro('Não consegui copiar. Copie o código na mão mesmo.');
    }
  }

  async function compartilhar() {
    // navigator.share abre a folha nativa do celular (WhatsApp, mensagens...). No
    // desktop quase nunca existe, então caímos no WhatsApp Web.
    if (navigator.share) {
      try {
        await navigator.share({ title: state.house.name, text: mensagem });
        return;
      } catch {
        return; // usuário cancelou — não é erro
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(mensagem)}`, '_blank', 'noopener');
  }

  async function sair() {
    if (!window.confirm('Sair da casa? Você vai precisar do código para entrar de novo.')) return;
    setSaindo(true);
    try {
      await api.sairDaCasa();
    } catch {
      // Mesmo se a chamada falhar, limpamos a sessão local — o importante é sair daqui.
    } finally {
      clearSession();
      setSaindo(false);
      onSaiu();
    }
  }

  return (
    <div className="space-y-5">
      <div className="card p-5 text-center">
        <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">Código da casa</p>
        <p className="mt-2 text-4xl font-extrabold tracking-[0.25em] text-zinc-900">{state.house.code}</p>
        <p className="mt-2 text-sm text-zinc-500 leading-snug">
          Quem digitar esse código entra na mesma lista, nos mesmos lembretes e nos mesmos preços.
        </p>

        <div className="grid grid-cols-2 gap-2 mt-4">
          <button
            type="button"
            onClick={compartilhar}
            className="inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 transition-colors"
          >
            <Share2 size={15} /> Convidar
          </button>
          <button
            type="button"
            onClick={copiar}
            className="inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-zinc-300 text-zinc-700 font-semibold text-sm hover:bg-zinc-50 transition-colors"
          >
            {copiado ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
            {copiado ? 'Copiado!' : 'Copiar link'}
          </button>
        </div>
      </div>

      {permissao === 'default' && (
        <button
          type="button"
          onClick={async () => setPermissao(await pedirPermissaoNotificacao())}
          className="w-full card p-3 flex items-center gap-3 text-left hover:bg-zinc-50 transition-colors"
        >
          <div className="w-9 h-9 shrink-0 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <BellRing size={17} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-900">Ativar aviso do celular</p>
            <p className="text-xs text-zinc-500">Os lembretes aparecem mesmo com o app em segundo plano.</p>
          </div>
        </button>
      )}

      <div>
        <h2 className="section-title px-1">Na casa ({state.members.length})</h2>
        <ul className="card divide-y divide-zinc-100 overflow-hidden">
          {state.members.map((membro) => (
            <li key={membro.id} className="flex items-center gap-3 p-3">
              <div className="w-9 h-9 shrink-0 rounded-full bg-zinc-100 text-zinc-500 flex items-center justify-center font-bold text-sm uppercase">
                {membro.name.slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-zinc-900 text-sm break-words">
                  {membro.name}
                  {membro.id === state.me.id && <span className="ml-2 badge-gray">você</span>}
                </p>
                <p className="text-xs text-zinc-400">
                  visto {formatDistanceToNow(new Date(membro.last_seen_at), { addSuffix: true, locale: ptBR })}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h2 className="section-title px-1">Resumo</h2>
        <div className="grid grid-cols-3 gap-2">
          <div className="card p-3 text-center">
            <p className="text-xl font-bold text-zinc-900">{state.items.filter((i) => !i.done).length}</p>
            <p className="text-[11px] text-zinc-400 leading-tight">itens na lista</p>
          </div>
          <div className="card p-3 text-center">
            <p className="text-xl font-bold text-zinc-900">{state.reminders.filter((r) => r.active).length}</p>
            <p className="text-[11px] text-zinc-400 leading-tight">lembretes ativos</p>
          </div>
          <div className="card p-3 text-center">
            <p className="text-xl font-bold text-zinc-900">{state.prices.length}</p>
            <p className="text-[11px] text-zinc-400 leading-tight">preços cadastrados</p>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={sair}
        disabled={saindo}
        className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl border border-zinc-300 text-zinc-600 font-semibold text-sm hover:bg-red-50 hover:text-red-600 hover:border-red-200 disabled:opacity-40 transition-colors"
      >
        <LogOut size={15} /> Sair desta casa
      </button>

      <p className="text-center text-xs text-zinc-300 flex items-center justify-center gap-1.5">
        <Users size={12} /> {state.house.name}
      </p>
    </div>
  );
}
