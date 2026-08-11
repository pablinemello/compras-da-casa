// Lista de compras da casa. É a tela que fica aberta dentro do mercado, então tudo
// aqui é pensado para o dedão: adicionar rápido no topo, marcar com um toque e um
// atalho para registrar quanto custou (o que alimenta a comparação de preços).

import { useMemo, useState } from 'react';
import { Ban, Check, Loader2, Pencil, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { chaveNormalizada, formatarPreco, mercadosConhecidos, resumirProdutos } from '@/lib/precos';
import { vetoPara } from '@/lib/evitar';
import { CATEGORIES, CONTENT_UNITS, UNITS, type ContentUnit, type HouseState, type Item } from '@/lib/types';

type Props = {
  state: HouseState;
  recarregar: () => void;
  onErro: (mensagem: string) => void;
};

export default function Lista({ state, recarregar, onErro }: Props) {
  const [novo, setNovo] = useState('');
  const [qtd, setQtd] = useState('1');
  const [unidade, setUnidade] = useState('un');
  const [categoria, setCategoria] = useState('');
  const [detalhes, setDetalhes] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [comprando, setComprando] = useState<Item | null>(null);
  const [editando, setEditando] = useState<Item | null>(null);

  const pendentes = state.items.filter((item) => !item.done);
  // Aviso enquanto a pessoa digita: a decisão de não comprar aparece antes da compra,
  // não depois. Não bloqueia — a casa pode ter mudado de ideia.
  const vetoDoNovo = useMemo(() => vetoPara(novo, state.avoid), [novo, state.avoid]);
  const comprados = state.items.filter((item) => item.done);

  // Melhor preço conhecido por produto — mostrado ao lado do item como referência.
  const melhorPreco = useMemo(() => {
    const mapa = new Map<string, { valor: number; mercado: string }>();
    for (const resumo of resumirProdutos(state.prices)) {
      mapa.set(resumo.key, { valor: resumo.best.unitPrice, mercado: resumo.best.store });
    }
    return mapa;
  }, [state.prices]);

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

  async function adicionar(event: React.FormEvent) {
    event.preventDefault();
    const nome = novo.trim();
    if (!nome) return;
    setSalvando(true);
    try {
      await api.criarItem({
        name: nome,
        qty: parseFloat(qtd.replace(',', '.')) || 1,
        unit: unidade,
        category: categoria || null,
      });
      setNovo('');
      setQtd('1');
      setCategoria('');
      setDetalhes(false);
      recarregar();
    } catch (err) {
      onErro(err instanceof ApiError ? err.message : 'Não consegui adicionar o item.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Adicionar item */}
      <form onSubmit={adicionar} className="card p-3">
        <div className="flex gap-2">
          <input
            className="input flex-1"
            placeholder="O que está faltando?"
            value={novo}
            onChange={(e) => setNovo(e.target.value)}
            maxLength={80}
            autoComplete="off"
          />
          <button
            type="submit"
            disabled={salvando || !novo.trim()}
            className="shrink-0 w-11 h-[38px] inline-flex items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 transition-colors"
            aria-label="Adicionar item"
          >
            {salvando ? <Loader2 size={18} className="animate-spin" /> : <Plus size={20} />}
          </button>
        </div>

        {vetoDoNovo && (
          <div className="flex items-start gap-2 mt-2 p-2.5 rounded-lg bg-red-50 border border-red-100">
            <Ban size={15} className="shrink-0 mt-0.5 text-red-600" />
            <p className="text-xs text-red-800 leading-snug">
              <strong>{vetoDoNovo.name}</strong> está na lista de não comprar
              {vetoDoNovo.reason ? `: ${vetoDoNovo.reason}` : '.'}
            </p>
          </div>
        )}

        {detalhes ? (
          <div className="grid grid-cols-3 gap-2 mt-2">
            <input
              className="input"
              value={qtd}
              onChange={(e) => setQtd(e.target.value)}
              inputMode="decimal"
              aria-label="Quantidade"
            />
            <select className="select" value={unidade} onChange={(e) => setUnidade(e.target.value)} aria-label="Unidade">
              {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
            <select className="select" value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoria">
              <option value="">Categoria</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setDetalhes(true)}
            className="mt-2 text-xs font-semibold text-zinc-400 hover:text-zinc-600 transition-colors"
          >
            + quantidade e categoria
          </button>
        )}
      </form>

      {/* Pendentes */}
      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <h2 className="section-title mb-0">
            Faltam {pendentes.length > 0 && <span className="text-zinc-600">({pendentes.length})</span>}
          </h2>
        </div>

        {pendentes.length === 0 ? (
          <div className="card p-8 text-center">
            <ShoppingCart size={28} className="mx-auto text-zinc-300" />
            <p className="mt-2 text-sm font-semibold text-zinc-700">Lista vazia</p>
            <p className="text-xs text-zinc-400 mt-0.5">Adicione o que está faltando aí em cima.</p>
          </div>
        ) : (
          <ul className="card divide-y divide-zinc-100 overflow-hidden">
            {pendentes.map((item) => {
              const melhor = melhorPreco.get(chaveNormalizada(item.name));
              const veto = vetoPara(item.name, state.avoid);
              return (
                <li key={item.id} className="flex items-start gap-3 p-3">
                  <button
                    type="button"
                    onClick={() => setComprando(item)}
                    disabled={ocupado === item.id}
                    className="mt-0.5 w-6 h-6 shrink-0 rounded-full border-2 border-zinc-300 hover:border-emerald-500 hover:bg-emerald-50 transition-colors flex items-center justify-center"
                    aria-label={`Marcar ${item.name} como comprado`}
                  >
                    {ocupado === item.id && <Loader2 size={12} className="animate-spin text-zinc-400" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-semibold text-zinc-900 text-[15px] break-words">{item.name}</span>
                      <span className="shrink-0 text-xs font-semibold text-zinc-400">
                        {item.qty % 1 === 0 ? item.qty : item.qty.toFixed(2)} {item.unit}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                      {item.category && <span className="badge-gray">{item.category}</span>}
                      {melhor && (
                        <span className="text-[11px] text-emerald-700 font-medium">
                          {formatarPreco(melhor.valor)} no {melhor.mercado}
                        </span>
                      )}
                      {item.note && <span className="text-[11px] text-zinc-400 break-words">{item.note}</span>}
                      {item.created_by && (
                        <span className="text-[11px] text-zinc-300">por {item.created_by}</span>
                      )}
                    </div>
                    {veto && (
                      <p className="flex items-start gap-1.5 mt-1 text-[11px] text-red-700 leading-snug">
                        <Ban size={12} className="shrink-0 mt-0.5" />
                        <span>
                          Não comprar <strong>{veto.name}</strong>
                          {veto.reason ? ` — ${veto.reason}` : ''}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 gap-0.5">
                    <button
                      type="button"
                      onClick={() => setEditando(item)}
                      className="p-1.5 rounded-lg text-zinc-300 hover:bg-zinc-100 hover:text-zinc-600 transition-colors"
                      aria-label={`Editar ${item.name}`}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => executar(item.id, () => api.removerItem(item.id))}
                      className="p-1.5 rounded-lg text-zinc-300 hover:bg-red-50 hover:text-red-600 transition-colors"
                      aria-label={`Remover ${item.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Comprados */}
      {comprados.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2 px-1">
            <h2 className="section-title mb-0">No carrinho ({comprados.length})</h2>
            <button
              type="button"
              onClick={() => executar('limpar', () => api.limparComprados())}
              className="text-xs font-semibold text-zinc-400 hover:text-red-600 transition-colors"
            >
              {ocupado === 'limpar' ? 'Limpando...' : 'Limpar'}
            </button>
          </div>
          <ul className="card divide-y divide-zinc-100 overflow-hidden">
            {comprados.map((item) => (
              <li key={item.id} className="flex items-center gap-3 p-3">
                <button
                  type="button"
                  onClick={() => executar(item.id, () => api.atualizarItem(item.id, { done: false }))}
                  className="w-6 h-6 shrink-0 rounded-full bg-emerald-600 text-white flex items-center justify-center"
                  aria-label={`Desmarcar ${item.name}`}
                >
                  {ocupado === item.id ? <Loader2 size={12} className="animate-spin" /> : <Check size={14} />}
                </button>
                <div className="min-w-0 flex-1">
                  <span className="text-[15px] text-zinc-400 line-through break-words">{item.name}</span>
                  {item.done_by && <span className="ml-2 text-[11px] text-zinc-300">por {item.done_by}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => executar(item.id, () => api.removerItem(item.id))}
                  className="p-1.5 rounded-lg text-zinc-300 hover:bg-red-50 hover:text-red-600 transition-colors"
                  aria-label={`Remover ${item.name}`}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {comprando && (
        <DialogComprado
          item={comprando}
          mercados={mercadosConhecidos(state.prices)}
          onFechar={() => setComprando(null)}
          onConfirmar={async (preco, mercado, conteudo, unidadeConteudo) => {
            const item = comprando;
            setComprando(null);
            await executar(item.id, () => api.atualizarItem(item.id, {
              done: true,
              price: preco,
              store: mercado,
              content: conteudo,
              content_unit: unidadeConteudo,
            }));
          }}
        />
      )}

      {editando && (
        <DialogEditarItem
          item={editando}
          onFechar={() => setEditando(null)}
          onSalvar={async (dados) => {
            const item = editando;
            setEditando(null);
            await executar(item.id, () => api.atualizarItem(item.id, dados));
          }}
        />
      )}
    </div>
  );
}

/* Ao marcar como comprado, perguntamos o preço na hora — é o único momento em que a
   pessoa está com a nota na mão. Registrar é opcional: "Só marcar" segue direto. */
function DialogComprado({ item, mercados, onFechar, onConfirmar }: {
  item: Item;
  mercados: string[];
  onFechar: () => void;
  onConfirmar: (
    preco: number | null, mercado: string | null,
    conteudo: number | null, unidadeConteudo: ContentUnit | null,
  ) => void;
}) {
  const [preco, setPreco] = useState('');
  const [mercado, setMercado] = useState(mercados[0] || '');
  const [conteudo, setConteudo] = useState('');
  const [unidadeConteudo, setUnidadeConteudo] = useState<ContentUnit>('ml');

  const valor = parseFloat(preco.replace(',', '.'));
  const podeRegistrar = isFinite(valor) && valor > 0 && mercado.trim().length > 0;

  const medida = parseFloat(conteudo.replace(',', '.'));
  const temMedida = isFinite(medida) && medida > 0;
  const emBase = temMedida
    ? (unidadeConteudo === 'ml' || unidadeConteudo === 'g' ? medida / 1000 : medida) * (item.qty > 0 ? item.qty : 1)
    : 0;
  const base = unidadeConteudo === 'ml' || unidadeConteudo === 'L' ? 'L' : 'kg';
  const porMedida = temMedida && emBase > 0 && isFinite(valor) && valor > 0 ? valor / emBase : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onFechar} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">No carrinho</p>
            <h2 className="text-lg font-bold text-zinc-900 leading-snug break-words">{item.name}</h2>
            <p className="text-xs text-zinc-400 mt-0.5">Quanto custou? (opcional, mas ajuda a comparar)</p>
          </div>
          <button type="button" onClick={onFechar} className="p-1.5 -mr-1 rounded-lg text-zinc-400 hover:bg-zinc-100" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label className="label" htmlFor="preco-item">Preço pago (R$)</label>
            <input
              id="preco-item"
              className="input text-lg font-semibold"
              placeholder="0,00"
              value={preco}
              onChange={(e) => setPreco(e.target.value)}
              inputMode="decimal"
              autoFocus
            />
            <p className="mt-1 text-[11px] text-zinc-400">
              Valor total de {item.qty % 1 === 0 ? item.qty : item.qty.toFixed(2)} {item.unit}.
            </p>
          </div>
          <div>
            <label className="label" htmlFor="mercado-item">Mercado</label>
            <input
              id="mercado-item"
              className="input"
              placeholder="Ex.: Angeloni"
              value={mercado}
              onChange={(e) => setMercado(e.target.value)}
              list="mercados-conhecidos"
              maxLength={40}
              autoComplete="off"
            />
            <datalist id="mercados-conhecidos">
              {mercados.map((nome) => <option key={nome} value={nome} />)}
            </datalist>
          </div>

          <div>
            <label className="label" htmlFor="conteudo-item">
              Conteúdo <span className="font-normal normal-case tracking-normal text-zinc-400">(opcional)</span>
            </label>
            <div className="flex gap-2">
              <input
                id="conteudo-item"
                className="input flex-1"
                placeholder="Ex.: 900"
                value={conteudo}
                onChange={(e) => setConteudo(e.target.value)}
                inputMode="decimal"
              />
              <select
                className="select w-24 shrink-0"
                value={unidadeConteudo}
                onChange={(e) => setUnidadeConteudo(e.target.value as ContentUnit)}
                aria-label="Unidade do conteúdo"
              >
                {CONTENT_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            {porMedida != null && (
              <p className="mt-1.5 text-xs text-emerald-700 bg-emerald-50 rounded-lg px-2.5 py-1.5">
                Dá <strong>{formatarPreco(porMedida)} por {base}</strong> — é assim que a comparação fica justa.
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <button
            type="button"
            disabled={!podeRegistrar}
            onClick={() => onConfirmar(valor, mercado.trim(), temMedida ? medida : null, temMedida ? unidadeConteudo : null)}
            className="w-full py-3 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 disabled:opacity-40 transition-colors"
          >
            Salvar preço e marcar
          </button>
          <button
            type="button"
            onClick={() => onConfirmar(null, null, null, null)}
            className="w-full py-2.5 rounded-xl border border-zinc-300 text-zinc-700 font-semibold text-sm hover:bg-zinc-50 transition-colors"
          >
            Só marcar como comprado
          </button>
        </div>
      </div>
    </div>
  );
}

function DialogEditarItem({ item, onFechar, onSalvar }: {
  item: Item;
  onFechar: () => void;
  onSalvar: (dados: { name: string; qty: number; unit: string; category: string | null; note: string | null }) => void;
}) {
  const [name, setName] = useState(item.name);
  const [qty, setQty] = useState(String(item.qty));
  const [unit, setUnit] = useState(item.unit);
  const [category, setCategory] = useState(item.category || '');
  const [note, setNote] = useState(item.note || '');

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onFechar} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-zinc-900">Editar item</h2>
          <button type="button" onClick={onFechar} className="p-1.5 -mr-1 rounded-lg text-zinc-400 hover:bg-zinc-100" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="label" htmlFor="editar-nome">Item</label>
            <input id="editar-nome" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="label" htmlFor="editar-qtd">Qtd</label>
              <input id="editar-qtd" className="input" value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" />
            </div>
            <div>
              <label className="label" htmlFor="editar-unidade">Unidade</label>
              <select id="editar-unidade" className="select" value={unit} onChange={(e) => setUnit(e.target.value)}>
                {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="editar-categoria">Categoria</label>
              <select id="editar-categoria" className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">—</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="editar-obs">Observação</label>
            <input
              id="editar-obs"
              className="input"
              placeholder="Ex.: da marca X, sem lactose"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={140}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={!name.trim()}
          onClick={() => onSalvar({
            name: name.trim(),
            qty: parseFloat(qty.replace(',', '.')) || 1,
            unit,
            category: category || null,
            note: note.trim() || null,
          })}
          className="mt-5 w-full py-3 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 disabled:opacity-40 transition-colors"
        >
          Salvar
        </button>
      </div>
    </div>
  );
}
