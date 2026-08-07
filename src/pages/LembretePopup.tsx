// O pop-up de lembrete. Fica montado o app inteiro: a cada 15s reavalia quais
// lembretes venceram (due_at <= agora e ativos) e abre o modal por cima de qualquer
// aba. Quem tem permissão de notificação também recebe o aviso fora da aba.

import { useEffect, useRef, useState } from 'react';
import { AlarmClock, Check, Clock, X } from 'lucide-react';
import type { Reminder } from '@/lib/types';
import { notificar } from '@/lib/notificacoes';

type Props = {
  reminders: Reminder[];
  onConcluir: (reminder: Reminder) => void;
  onAdiar: (reminder: Reminder, minutos: number) => void;
};

function quandoVenceu(dueAt: number): string {
  const minutos = Math.floor((Date.now() - dueAt) / 60_000);
  if (minutos < 1) return 'agora';
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas}h`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? 'ontem' : `há ${dias} dias`;
}

export function LembretePopup({ reminders, onConcluir, onAdiar }: Props) {
  const [agora, setAgora] = useState(() => Date.now());
  // Fechar no "X" silencia só aquela ocorrência (id + horário), nesta sessão. Adiar
  // e concluir são as ações que mexem no servidor e valem para a casa toda.
  const [silenciados, setSilenciados] = useState<string[]>([]);
  const jaNotificados = useRef<Set<string>>(new Set());

  useEffect(() => {
    const timer = setInterval(() => setAgora(Date.now()), 15_000);
    // Voltar para a aba reavalia na hora, sem esperar o próximo ciclo.
    const aoVoltar = () => setAgora(Date.now());
    document.addEventListener('visibilitychange', aoVoltar);
    window.addEventListener('focus', aoVoltar);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', aoVoltar);
      window.removeEventListener('focus', aoVoltar);
    };
  }, []);

  const vencidos = reminders
    .filter((reminder) => reminder.active && reminder.due_at <= agora)
    .filter((reminder) => !silenciados.includes(`${reminder.id}:${reminder.due_at}`))
    .sort((a, b) => a.due_at - b.due_at);

  useEffect(() => {
    for (const reminder of vencidos) {
      const chave = `${reminder.id}:${reminder.due_at}`;
      if (jaNotificados.current.has(chave)) continue;
      jaNotificados.current.add(chave);
      notificar('Lembrete de compras', reminder.title, chave);
    }
  }, [vencidos]);

  const atual = vencidos[0];
  if (!atual) return null;

  const restantes = vencidos.length - 1;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden animate-[fadeIn_150ms_ease-out]">
        <div className="flex items-start gap-3 p-5 pb-4">
          <div className="w-11 h-11 shrink-0 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <AlarmClock size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
              Lembrete · venceu {quandoVenceu(atual.due_at)}
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-zinc-900 leading-snug break-words">{atual.title}</h2>
            {atual.note && <p className="mt-1 text-sm text-zinc-500 break-words">{atual.note}</p>}
            {!!atual.add_to_list && (
              <p className="mt-2 text-xs text-emerald-700 bg-emerald-50 rounded-lg px-2 py-1 inline-block">
                Ao concluir, entra na lista de compras
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSilenciados((atuais) => [...atuais, `${atual.id}:${atual.due_at}`])}
            className="p-1.5 -mr-1 -mt-1 rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 transition-colors"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 pb-5 space-y-2">
          <button
            type="button"
            onClick={() => onConcluir(atual)}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 transition-colors"
          >
            <Check size={16} /> Concluir
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onAdiar(atual, 60)}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-zinc-300 text-zinc-700 font-semibold text-sm hover:bg-zinc-50 transition-colors"
            >
              <Clock size={14} /> 1 hora
            </button>
            <button
              type="button"
              onClick={() => onAdiar(atual, 60 * 24)}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-zinc-300 text-zinc-700 font-semibold text-sm hover:bg-zinc-50 transition-colors"
            >
              <Clock size={14} /> Amanhã
            </button>
          </div>
          {restantes > 0 && (
            <p className="text-center text-xs text-zinc-400 pt-1">
              +{restantes} {restantes === 1 ? 'outro lembrete esperando' : 'outros lembretes esperando'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
