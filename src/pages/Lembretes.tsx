// Lembretes da casa. Todo mundo vê os mesmos lembretes e qualquer um pode concluir
// ou adiar — quando um deles vence, o pop-up abre para quem estiver com o app aberto.

import { useState } from 'react';
import { format, isSameDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlarmClock, Bell, BellRing, Check, Clock, Loader2, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { permissaoNotificacao, pedirPermissaoNotificacao } from '@/lib/notificacoes';
import { REPEAT_LABELS, type HouseState, type Reminder, type RepeatKind } from '@/lib/types';

type Props = {
  state: HouseState;
  recarregar: () => void;
  onErro: (mensagem: string) => void;
};

/** Epoch ms -> valor de <input type="datetime-local"> no fuso do aparelho. */
function paraInputLocal(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function amanhaDeManha(): number {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
}

function descreverQuando(dueAt: number): string {
  const data = new Date(dueAt);
  const hoje = new Date();
  if (isSameDay(data, hoje)) return `Hoje às ${format(data, 'HH:mm')}`;
  const amanha = new Date();
  amanha.setDate(amanha.getDate() + 1);
  if (isSameDay(data, amanha)) return `Amanhã às ${format(data, 'HH:mm')}`;
  return format(data, "dd 'de' MMM 'às' HH:mm", { locale: ptBR });
}

function descreverRepeticao(reminder: Reminder): string | null {
  if (reminder.repeat_kind === 'none') return null;
  const n = reminder.repeat_every;
  if (reminder.repeat_kind === 'dias') return n === 1 ? 'Todo dia' : `A cada ${n} dias`;
  if (reminder.repeat_kind === 'semanas') return n === 1 ? 'Toda semana' : `A cada ${n} semanas`;
  return n === 1 ? 'Todo mês' : `A cada ${n} meses`;
}

export default function Lembretes({ state, recarregar, onErro }: Props) {
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<Reminder | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [permissao, setPermissao] = useState(() => permissaoNotificacao());

  const ativos = state.reminders.filter((r) => r.active).sort((a, b) => a.due_at - b.due_at);
  const inativos = state.reminders.filter((r) => !r.active).sort((a, b) => b.due_at - a.due_at);
  const agora = Date.now();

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

  return (
    <div className="space-y-5">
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
            <p className="text-xs text-zinc-500">Assim o lembrete aparece mesmo com o app em segundo plano.</p>
          </div>
        </button>
      )}

      <button
        type="button"
        onClick={() => setCriando(true)}
        className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 transition-colors"
      >
        <Plus size={17} /> Novo lembrete
      </button>

      <div>
        <h2 className="section-title px-1">Programados {ativos.length > 0 && `(${ativos.length})`}</h2>
        {ativos.length === 0 ? (
          <div className="card p-8 text-center">
            <AlarmClock size={28} className="mx-auto text-zinc-300" />
            <p className="mt-2 text-sm font-semibold text-zinc-700">Nenhum lembrete</p>
            <p className="text-xs text-zinc-400 mt-0.5">
              Crie um para "comprar ração", "pagar o gás" ou a feira da semana.
            </p>
          </div>
        ) : (
          <ul className="card divide-y divide-zinc-100 overflow-hidden">
            {ativos.map((reminder) => {
              const vencido = reminder.due_at <= agora;
              const repeticao = descreverRepeticao(reminder);
              return (
                <li key={reminder.id} className="p-3">
                  <div className="flex items-start gap-3">
                    <div className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${
                      vencido ? 'bg-amber-100 text-amber-700' : 'bg-zinc-100 text-zinc-500'
                    }`}>
                      {vencido ? <BellRing size={17} /> : <Bell size={17} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-zinc-900 text-[15px] break-words">{reminder.title}</p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                        <span className={`text-xs font-medium ${vencido ? 'text-amber-600' : 'text-zinc-500'}`}>
                          {descreverQuando(reminder.due_at)}
                        </span>
                        {repeticao && <span className="badge-gray">{repeticao}</span>}
                        {!!reminder.add_to_list && <span className="badge-green">vai para a lista</span>}
                      </div>
                      {reminder.note && <p className="text-xs text-zinc-400 mt-1 break-words">{reminder.note}</p>}
                    </div>
                    <div className="flex shrink-0 gap-0.5">
                      <button
                        type="button"
                        onClick={() => setEditando(reminder)}
                        className="p-1.5 rounded-lg text-zinc-300 hover:bg-zinc-100 hover:text-zinc-600 transition-colors"
                        aria-label={`Editar ${reminder.title}`}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => executar(reminder.id, () => api.removerLembrete(reminder.id))}
                        className="p-1.5 rounded-lg text-zinc-300 hover:bg-red-50 hover:text-red-600 transition-colors"
                        aria-label={`Remover ${reminder.title}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {vencido && (
                    <div className="flex gap-2 mt-3 pl-12">
                      <button
                        type="button"
                        disabled={ocupado === reminder.id}
                        onClick={() => executar(reminder.id, () => api.concluirLembrete(reminder.id))}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-40 transition-colors"
                      >
                        {ocupado === reminder.id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                        Concluir
                      </button>
                      <button
                        type="button"
                        disabled={ocupado === reminder.id}
                        onClick={() => executar(reminder.id, () => api.adiarLembrete(reminder.id, 60))}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 text-zinc-700 text-xs font-semibold hover:bg-zinc-50 transition-colors"
                      >
                        <Clock size={13} /> 1 hora
                      </button>
                      <button
                        type="button"
                        disabled={ocupado === reminder.id}
                        onClick={() => executar(reminder.id, () => api.adiarLembrete(reminder.id, 60 * 24))}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 text-zinc-700 text-xs font-semibold hover:bg-zinc-50 transition-colors"
                      >
                        <Clock size={13} /> Amanhã
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {inativos.length > 0 && (
        <div>
          <h2 className="section-title px-1">Concluídos</h2>
          <ul className="card divide-y divide-zinc-100 overflow-hidden">
            {inativos.slice(0, 15).map((reminder) => (
              <li key={reminder.id} className="flex items-center gap-3 p-3">
                <div className="w-9 h-9 shrink-0 rounded-xl bg-zinc-100 text-zinc-300 flex items-center justify-center">
                  <Check size={17} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] text-zinc-400 break-words">{reminder.title}</p>
                  <p className="text-xs text-zinc-300">{descreverQuando(reminder.due_at)}</p>
                </div>
                <button
                  type="button"
                  disabled={ocupado === reminder.id}
                  onClick={() => executar(reminder.id, () => api.atualizarLembrete(reminder.id, {
                    active: true,
                    due_at: amanhaDeManha(),
                  }))}
                  className="p-1.5 rounded-lg text-zinc-300 hover:bg-zinc-100 hover:text-zinc-600 transition-colors"
                  aria-label={`Reativar ${reminder.title}`}
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => executar(reminder.id, () => api.removerLembrete(reminder.id))}
                  className="p-1.5 rounded-lg text-zinc-300 hover:bg-red-50 hover:text-red-600 transition-colors"
                  aria-label={`Remover ${reminder.title}`}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(criando || editando) && (
        <DialogLembrete
          reminder={editando}
          onFechar={() => { setCriando(false); setEditando(null); }}
          onSalvar={async (dados) => {
            const alvo = editando;
            setCriando(false);
            setEditando(null);
            await executar('form', () => (alvo
              ? api.atualizarLembrete(alvo.id, dados)
              : api.criarLembrete(dados)));
          }}
        />
      )}
    </div>
  );
}

function DialogLembrete({ reminder, onFechar, onSalvar }: {
  reminder: Reminder | null;
  onFechar: () => void;
  onSalvar: (dados: {
    title: string;
    note: string | null;
    due_at: number;
    repeat_kind: RepeatKind;
    repeat_every: number;
    add_to_list: boolean;
  }) => void;
}) {
  const [title, setTitle] = useState(reminder?.title || '');
  const [note, setNote] = useState(reminder?.note || '');
  const [quando, setQuando] = useState(() => paraInputLocal(reminder?.due_at || amanhaDeManha()));
  const [repeatKind, setRepeatKind] = useState<RepeatKind>(reminder?.repeat_kind || 'none');
  const [repeatEvery, setRepeatEvery] = useState(String(reminder?.repeat_every || 1));
  const [addToList, setAddToList] = useState(!!reminder?.add_to_list);

  const dueAt = new Date(quando).getTime();
  const valido = title.trim().length > 0 && isFinite(dueAt);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onFechar} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-zinc-900">{reminder ? 'Editar lembrete' : 'Novo lembrete'}</h2>
          <button type="button" onClick={onFechar} className="p-1.5 -mr-1 rounded-lg text-zinc-400 hover:bg-zinc-100" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="label" htmlFor="lembrete-titulo">Lembrar de</label>
            <input
              id="lembrete-titulo"
              className="input"
              placeholder="Ex.: Comprar ração do Thor"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              autoFocus
            />
          </div>

          <div>
            <label className="label" htmlFor="lembrete-quando">Quando avisar</label>
            <input
              id="lembrete-quando"
              type="datetime-local"
              className="input"
              value={quando}
              onChange={(e) => setQuando(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="lembrete-repeticao">Repetir</label>
              <select
                id="lembrete-repeticao"
                className="select"
                value={repeatKind}
                onChange={(e) => setRepeatKind(e.target.value as RepeatKind)}
              >
                {(Object.keys(REPEAT_LABELS) as RepeatKind[]).map((kind) => (
                  <option key={kind} value={kind}>{REPEAT_LABELS[kind]}</option>
                ))}
              </select>
            </div>
            {repeatKind !== 'none' && (
              <div>
                <label className="label" htmlFor="lembrete-intervalo">A cada</label>
                <input
                  id="lembrete-intervalo"
                  className="input"
                  value={repeatEvery}
                  onChange={(e) => setRepeatEvery(e.target.value.replace(/\D/g, '').slice(0, 3))}
                  inputMode="numeric"
                />
              </div>
            )}
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-50 cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5 w-4 h-4 accent-emerald-600"
              checked={addToList}
              onChange={(e) => setAddToList(e.target.checked)}
            />
            <span className="text-sm text-zinc-700 leading-snug">
              Ao concluir, jogar na lista de compras
              <span className="block text-xs text-zinc-400">Bom para o que se repete: ração, café, produto de limpeza.</span>
            </span>
          </label>

          <div>
            <label className="label" htmlFor="lembrete-obs">Observação</label>
            <input
              id="lembrete-obs"
              className="input"
              placeholder="Opcional"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={140}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={!valido}
          onClick={() => onSalvar({
            title: title.trim(),
            note: note.trim() || null,
            due_at: dueAt,
            repeat_kind: repeatKind,
            repeat_every: Math.max(1, parseInt(repeatEvery, 10) || 1),
            add_to_list: addToList,
          })}
          className="mt-5 w-full py-3 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 disabled:opacity-40 transition-colors"
        >
          {reminder ? 'Salvar' : 'Criar lembrete'}
        </button>
      </div>
    </div>
  );
}
