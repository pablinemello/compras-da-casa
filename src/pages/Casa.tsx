// Tela da casa: quem mora nela (cadastrar e excluir pessoas), o convite e a saída
// deste aparelho.
//
// Cadastrar é o que dá acesso: só entra quem já está nesta lista, digitando o nome da
// casa e o próprio nome. Excluir alguém derruba a sessão dessa pessoa na hora.

import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { BellRing, Check, Copy, Loader2, LogOut, Plus, Share2, Trash2, UserPlus, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { clearSession } from '@/lib/session';
import { permissaoNotificacao, pedirPermissaoNotificacao } from '@/lib/notificacoes';
import type { HouseState } from '@/lib/types';

type Props = {
  state: HouseState;
  recarregar: () => void;
  onSaiu: () => void;
  onErro: (mensagem: string) => void;
};

export default function Casa({ state, recarregar, onSaiu, onErro }: Props) {
  const [copiado, setCopiado] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [novaPessoa, setNovaPessoa] = useState('');
  const [permissao, setPermissao] = useState(() => permissaoNotificacao());

  const linkConvite = `${window.location.origin}/entrar/${state.house.code}`;
  const mensagem = `Entra na nossa lista de compras!\n\n${linkConvite}\n\nCasa: ${state.house.name}\nSeu nome: o que eu cadastrei para você no app.`;

  async function adicionar(event: React.FormEvent) {
    event.preventDefault();
    const nome = novaPessoa.trim();
    if (!nome) return;
    setOcupado('nova-pessoa');
    try {
      await api.adicionarPessoa(nome);
      setNovaPessoa('');
      setAdicionando(false);
      recarregar();
    } catch (err) {
      onErro(err instanceof ApiError ? err.message : 'Não consegui adicionar a pessoa.');
    } finally {
      setOcupado(null);
    }
  }

  async function excluir(membroId: string, nome: string) {
    const euMesmo = membroId === state.me.id;
    const pergunta = euMesmo
      ? 'Excluir você mesmo da casa? Você vai sair e só volta se alguém te cadastrar de novo.'
      : `Excluir ${nome} da casa? A pessoa perde o acesso na hora.`;
    if (!window.confirm(pergunta)) return;

    setOcupado(membroId);
    try {
      const resposta = await api.removerPessoa(membroId);
      if (resposta.eu_mesmo) {
        clearSession();
        onSaiu();
        return;
      }
      recarregar();
    } catch (err) {
      onErro(err instanceof ApiError ? err.message : 'Não consegui excluir.');
    } finally {
      setOcupado(null);
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(linkConvite);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      onErro('Não consegui copiar. Copie o link na mão mesmo.');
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
    if (!window.confirm('Sair neste aparelho? Você continua na casa e pode entrar de novo com o seu nome.')) return;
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
        <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">Casa</p>
        <p className="mt-1 text-2xl font-extrabold text-zinc-900 break-words">{state.house.name}</p>
        <p className="mt-2 text-sm text-zinc-500 leading-snug">
          Para entrar, cada pessoa digita <strong>{state.house.name}</strong> e o próprio nome —
          desde que esteja cadastrada aqui embaixo.
        </p>

        <div className="grid grid-cols-2 gap-2 mt-4">
          <button type="button" onClick={compartilhar} className="btn-principal !py-2.5">
            <Share2 size={15} /> Convidar
          </button>
          <button type="button" onClick={copiar} className="btn-secundario">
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
        <div className="flex items-center justify-between mb-2 px-1">
          <h2 className="section-title mb-0">Pessoas da casa ({state.members.length})</h2>
          {!adicionando && (
            <button
              type="button"
              onClick={() => setAdicionando(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition-colors"
            >
              <Plus size={13} /> Adicionar
            </button>
          )}
        </div>

        {adicionando && (
          <form onSubmit={adicionar} className="card p-3 mb-2">
            <label className="label" htmlFor="nova-pessoa">Nome da pessoa</label>
            <div className="flex gap-2">
              <input
                id="nova-pessoa"
                className="input flex-1"
                placeholder="Como ela vai digitar ao entrar"
                value={novaPessoa}
                onChange={(e) => setNovaPessoa(e.target.value)}
                maxLength={40}
                autoFocus
                autoComplete="off"
              />
              <button
                type="submit"
                disabled={ocupado === 'nova-pessoa' || !novaPessoa.trim()}
                className="shrink-0 w-11 inline-flex items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 transition-colors"
                aria-label="Salvar pessoa"
              >
                {ocupado === 'nova-pessoa' ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={17} />}
              </button>
              <button
                type="button"
                onClick={() => { setAdicionando(false); setNovaPessoa(''); }}
                className="shrink-0 w-9 inline-flex items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 transition-colors"
                aria-label="Cancelar"
              >
                <X size={17} />
              </button>
            </div>
          </form>
        )}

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
              {state.members.length > 1 && (
                <button
                  type="button"
                  disabled={ocupado === membro.id}
                  onClick={() => excluir(membro.id, membro.name)}
                  className="p-1.5 rounded-lg text-zinc-300 hover:bg-red-50 hover:text-red-600 transition-colors"
                  aria-label={`Excluir ${membro.name}`}
                >
                  {ocupado === membro.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                </button>
              )}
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
        className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl border border-zinc-300 text-zinc-600 font-semibold text-sm hover:bg-zinc-50 disabled:opacity-40 transition-colors"
      >
        <LogOut size={15} /> Sair neste aparelho
      </button>
    </div>
  );
}
