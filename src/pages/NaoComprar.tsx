// Aba "Não comprar": empresas e produtos que a casa decidiu não comprar mais, com o
// motivo registrado — para a decisão não depender de quem lembra dela no corredor do
// mercado. O que estiver aqui vira aviso automático na lista de compras.

import { useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Ban, Building2, Loader2, Package, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import type { Avoid, AvoidKind, HouseState } from '@/lib/types';

type Props = {
  state: HouseState;
  recarregar: () => void;
  onErro: (mensagem: string) => void;
};

export default function NaoComprar({ state, recarregar, onErro }: Props) {
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<Avoid | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const empresas = state.avoid.filter((v) => v.kind === 'empresa');
  const produtos = state.avoid.filter((v) => v.kind === 'produto');

  async function executar(chave: string, acao: () => Promise<unknown>) {
    setOcupado(chave);
    try {
      await acao();
      recarregar();
    } catch (err) {
      onErro(err instanceof ApiError ? err.message : 'Não deu certo. Tente de novo.');
    } finally {
      setOcupado(null);
    }
  }

  function lista(titulo: string, registros: Avoid[], Icone: typeof Package) {
    if (registros.length === 0) return null;
    return (
      <div>
        <h2 className="section-title px-1">{titulo} ({registros.length})</h2>
        <ul className="card divide-y divide-zinc-100 overflow-hidden">
          {registros.map((veto) => (
            <li key={veto.id} className="flex items-start gap-3 p-3">
              <div className="w-9 h-9 shrink-0 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                <Icone size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-zinc-900 text-[15px] break-words">{veto.name}</p>
                {veto.reason && <p className="text-sm text-zinc-500 mt-0.5 break-words">{veto.reason}</p>}
                <p className="text-[11px] text-zinc-300 mt-1">
                  {veto.created_by ? `${veto.created_by} · ` : ''}
                  {format(new Date(veto.created_at), "dd 'de' MMM 'de' yyyy", { locale: ptBR })}
                </p>
              </div>
              <div className="flex shrink-0 gap-0.5">
                <button
                  type="button"
                  onClick={() => setEditando(veto)}
                  className="p-1.5 rounded-lg text-zinc-300 hover:bg-zinc-100 hover:text-zinc-600 transition-colors"
                  aria-label={`Editar ${veto.name}`}
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  disabled={ocupado === veto.id}
                  onClick={() => executar(veto.id, () => api.removerVeto(veto.id))}
                  className="p-1.5 rounded-lg text-zinc-300 hover:bg-red-50 hover:text-red-600 transition-colors"
                  aria-label={`Tirar ${veto.name} da lista`}
                >
                  {ocupado === veto.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <button type="button" onClick={() => setCriando(true)} className="btn-principal">
        <Plus size={17} /> Adicionar à lista
      </button>

      {state.avoid.length === 0 ? (
        <div className="card p-8 text-center">
          <Ban size={28} className="mx-auto text-zinc-300" />
          <p className="mt-2 text-sm font-semibold text-zinc-700">Nada por aqui</p>
          <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
            Registre empresas e produtos que a casa não quer mais comprar, com o motivo.
            Quando alguém colocar um deles na lista, o app avisa.
          </p>
        </div>
      ) : (
        <>
          <p className="text-xs text-zinc-400 px-1 leading-relaxed">
            Se alguém adicionar um destes à lista de compras, aparece um aviso lá — com o motivo.
          </p>
          {lista('Empresas', empresas, Building2)}
          {lista('Produtos', produtos, Package)}
        </>
      )}

      {(criando || editando) && (
        <DialogVeto
          veto={editando}
          onFechar={() => { setCriando(false); setEditando(null); }}
          onSalvar={async (dados) => {
            const alvo = editando;
            setCriando(false);
            setEditando(null);
            await executar('form', () => (alvo ? api.atualizarVeto(alvo.id, dados) : api.vetar(dados)));
          }}
        />
      )}
    </div>
  );
}

function DialogVeto({ veto, onFechar, onSalvar }: {
  veto: Avoid | null;
  onFechar: () => void;
  onSalvar: (dados: { name: string; kind: AvoidKind; reason: string | null }) => void;
}) {
  const [kind, setKind] = useState<AvoidKind>(veto?.kind || 'produto');
  const [name, setName] = useState(veto?.name || '');
  const [reason, setReason] = useState(veto?.reason || '');

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onFechar} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-zinc-900">{veto ? 'Editar' : 'Não comprar mais'}</h2>
          <button type="button" onClick={onFechar} className="p-1.5 -mr-1 rounded-lg text-zinc-400 hover:bg-zinc-100" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-xl">
            <button
              type="button"
              onClick={() => setKind('produto')}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition-all ${
                kind === 'produto' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
              }`}
            >
              <Package size={15} /> Produto
            </button>
            <button
              type="button"
              onClick={() => setKind('empresa')}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition-all ${
                kind === 'empresa' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
              }`}
            >
              <Building2 size={15} /> Empresa
            </button>
          </div>

          <div>
            <label className="label" htmlFor="veto-nome">
              {kind === 'empresa' ? 'Empresa ou marca' : 'Produto'}
            </label>
            <input
              id="veto-nome"
              className="input"
              placeholder={kind === 'empresa' ? 'Ex.: Marca X' : 'Ex.: Biscoito recheado da marca X'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              autoFocus
              autoComplete="off"
            />
            <p className="mt-1 text-[11px] text-zinc-400">
              O aviso na lista aparece quando o item contiver este nome — então escreva como
              vocês costumam escrever na hora de anotar.
            </p>
          </div>

          <div>
            <label className="label" htmlFor="veto-motivo">Motivo</label>
            <textarea
              id="veto-motivo"
              className="input min-h-[80px] resize-y"
              placeholder="Ex.: veio estragado duas vezes; atendimento não resolveu"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={!name.trim()}
          onClick={() => onSalvar({ name: name.trim(), kind, reason: reason.trim() || null })}
          className="btn-principal mt-5"
        >
          {veto ? 'Salvar' : 'Adicionar à lista'}
        </button>
      </div>
    </div>
  );
}
