// Comparação de preços — tudo sai do que a casa cadastrou (não há tabela pronta de
// produtos). Duas leituras: quanto a lista de hoje sairia em cada mercado e, produto
// a produto, onde está mais barato e se subiu ou caiu desde o último registro.

import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowDown, ArrowUp, ChevronDown, Loader2, Plus, Store, Tag, Trash2, TrendingDown, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import {
  compararMercados, formatarPreco, mercadosConhecidos, produtosConhecidos, resumirProdutos,
} from '@/lib/precos';
import { CONTENT_UNITS, UNITS, type ContentUnit, type HouseState } from '@/lib/types';

type Props = {
  state: HouseState;
  recarregar: () => void;
  onErro: (mensagem: string) => void;
};

export default function Precos({ state, recarregar, onErro }: Props) {
  const [registrando, setRegistrando] = useState(false);
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const comparacao = useMemo(() => compararMercados(state.items, state.prices), [state.items, state.prices]);
  const produtos = useMemo(() => resumirProdutos(state.prices), [state.prices]);
  const pendentes = state.items.filter((item) => !item.done).length;

  const filtrados = busca.trim()
    ? produtos.filter((p) => p.product.toLowerCase().includes(busca.trim().toLowerCase()))
    : produtos;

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
      <button
        type="button"
        onClick={() => setRegistrando(true)}
        className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 transition-colors"
      >
        <Plus size={17} /> Registrar preço
      </button>

      {/* Onde a lista de hoje sai mais barata */}
      <div>
        <h2 className="section-title px-1">Sua lista por mercado</h2>
        {comparacao.stores.length === 0 ? (
          <div className="card p-8 text-center">
            <Store size={28} className="mx-auto text-zinc-300" />
            <p className="mt-2 text-sm font-semibold text-zinc-700">Ainda não dá para comparar</p>
            <p className="text-xs text-zinc-400 mt-0.5">
              Registre o preço de alguns itens em dois mercados diferentes e a comparação aparece aqui.
            </p>
          </div>
        ) : (
          <div className="card p-4 space-y-3">
            {comparacao.savings > 0 && comparacao.best && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                <TrendingDown size={18} className="shrink-0 mt-0.5 text-emerald-600" />
                <p className="text-sm text-emerald-900 leading-snug">
                  Comprando no <strong>{comparacao.best.store}</strong> você economiza{' '}
                  <strong>{formatarPreco(comparacao.savings)}</strong> em relação ao mercado mais caro
                  {comparacao.comparableItems.length > 0 && (
                    <span className="text-emerald-700">
                      {' '}(comparando os {comparacao.comparableItems.length}{' '}
                      {comparacao.comparableItems.length === 1 ? 'item que tem preço' : 'itens que têm preço'} em todos).
                    </span>
                  )}
                </p>
              </div>
            )}

            <ul className="space-y-2">
              {comparacao.stores.map((store, index) => (
                <li
                  key={store.storeKey}
                  className={`flex items-center gap-3 p-3 rounded-xl border ${
                    index === 0 ? 'border-emerald-200 bg-emerald-50/50' : 'border-zinc-200'
                  }`}
                >
                  <div className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-xs font-bold ${
                    index === 0 ? 'bg-emerald-600 text-white' : 'bg-zinc-100 text-zinc-500'
                  }`}>
                    {index + 1}º
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-zinc-900 text-sm break-words">{store.store}</p>
                    <p className="text-xs text-zinc-400">
                      {store.covered} de {pendentes} itens da lista com preço aqui
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-bold text-zinc-900">{formatarPreco(store.total)}</p>
                    {store.missing.length > 0 && <p className="text-[10px] text-zinc-400">parcial</p>}
                  </div>
                </li>
              ))}
            </ul>

            {comparacao.comparableItems.length === 0 && comparacao.stores.length > 1 && (
              <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2 leading-snug">
                Os mercados não têm nenhum item em comum ainda, então os totais acima cobrem
                listas diferentes — o ranking só fica justo quando o mesmo produto tem preço nos dois.
              </p>
            )}

            {comparacao.unpriced.length > 0 && (
              <p className="text-xs text-zinc-400 leading-snug">
                Sem preço em lugar nenhum: {comparacao.unpriced.slice(0, 6).map((i) => i.name).join(', ')}
                {comparacao.unpriced.length > 6 && ` e mais ${comparacao.unpriced.length - 6}`}.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Preços por produto */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2 px-1">
          <h2 className="section-title mb-0">Preços cadastrados</h2>
          {produtos.length > 4 && (
            <input
              className="input py-1 text-xs max-w-[45%]"
              placeholder="Buscar produto"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          )}
        </div>

        {produtos.length === 0 ? (
          <div className="card p-8 text-center">
            <Tag size={28} className="mx-auto text-zinc-300" />
            <p className="mt-2 text-sm font-semibold text-zinc-700">Nenhum preço ainda</p>
            <p className="text-xs text-zinc-400 mt-0.5">
              Registre aqui ou informe o preço ao marcar um item como comprado na lista.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {filtrados.map((produto) => {
              const expandido = aberto === produto.key;
              const historico = state.prices
                .filter((p) => p.product_key === produto.key)
                .sort((a, b) => b.created_at - a.created_at);

              return (
                <li key={produto.key} className="card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setAberto(expandido ? null : produto.key)}
                    className="w-full flex items-center gap-3 p-3 text-left hover:bg-zinc-50 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-zinc-900 text-[15px] break-words">{produto.product}</p>
                      <p className="text-xs text-zinc-400">
                        {produto.stores.length} {produto.stores.length === 1 ? 'mercado' : 'mercados'} ·{' '}
                        {produto.records} {produto.records === 1 ? 'registro' : 'registros'}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold text-emerald-700">
                        {formatarPreco(produto.porMedida ? (produto.best.perMeasure as number) : produto.best.unitPrice)}
                        {produto.porMedida && (
                          <span className="text-[11px] font-semibold text-emerald-600">/{produto.measureBase}</span>
                        )}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate max-w-[110px]">{produto.best.store}</p>
                    </div>
                    <ChevronDown
                      size={16}
                      className={`shrink-0 text-zinc-300 transition-transform ${expandido ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {expandido && (
                    <div className="border-t border-zinc-100 p-3 space-y-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                          Preço atual em cada mercado
                        </p>
                        <ul className="space-y-1.5">
                          {produto.stores.map((store, index) => {
                            const variacao = store.previousUnitPrice != null
                              ? store.unitPrice - store.previousUnitPrice
                              : null;
                            return (
                              <li key={store.storeKey} className="flex items-center gap-2 text-sm">
                                {index === 0 && produto.stores.length > 1 ? (
                                  <span className="badge-green shrink-0">melhor</span>
                                ) : (
                                  <span className="w-1.5 h-1.5 rounded-full bg-zinc-200 shrink-0 ml-2 mr-2" />
                                )}
                                <span className="min-w-0 flex-1 text-zinc-700 break-words">{store.store}</span>
                                {variacao != null && Math.abs(variacao) > 0.001 && (
                                  <span className={`shrink-0 inline-flex items-center gap-0.5 text-[11px] font-semibold ${
                                    variacao > 0 ? 'text-red-600' : 'text-emerald-600'
                                  }`}>
                                    {variacao > 0 ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
                                    {formatarPreco(Math.abs(variacao))}
                                  </span>
                                )}
                                <span className="shrink-0 text-right">
                                  <span className="block font-semibold text-zinc-900">
                                    {formatarPreco(store.unitPrice)}
                                    {store.qty !== 1 && <span className="text-[10px] font-normal text-zinc-400">/{store.unit}</span>}
                                  </span>
                                  {store.perMeasure != null && (
                                    <span className="block text-[10px] text-emerald-700 font-semibold">
                                      {formatarPreco(store.perMeasure)}/{store.measureBase}
                                      <span className="font-normal text-zinc-400"> · {store.content}{store.contentUnit}</span>
                                    </span>
                                  )}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                        {produto.stores.length > 1 && produto.savings > 0 && (
                          <p className="mt-2 text-xs text-emerald-700">
                            Diferença de {formatarPreco(produto.savings)}
                            {produto.porMedida ? ` por ${produto.measureBase}` : ''} ({produto.savingsPct.toFixed(0)}%)
                            entre o mais barato e o mais caro.
                          </p>
                        )}
                        {!produto.porMedida && produto.stores.some((s) => s.perMeasure != null) && (
                          <p className="mt-2 text-[11px] text-amber-700 bg-amber-50 rounded-lg px-2 py-1.5 leading-snug">
                            Comparação pelo preço da embalagem: falta informar o conteúdo (ml/g) em algum mercado.
                          </p>
                        )}
                      </div>

                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">Histórico</p>
                        <ul className="space-y-1">
                          {historico.slice(0, 8).map((registro) => (
                            <li key={registro.id} className="flex items-center gap-2 text-xs text-zinc-500">
                              <span className="shrink-0 text-zinc-400">
                                {format(new Date(registro.created_at), 'dd/MM', { locale: ptBR })}
                              </span>
                              <span className="min-w-0 flex-1 break-words">
                                {registro.store}
                                {registro.content ? ` · ${registro.content}${registro.content_unit}` : ''}
                                {registro.qty !== 1 && ` · ${registro.qty} ${registro.unit}`}
                                {registro.created_by && ` · ${registro.created_by}`}
                              </span>
                              <span className="shrink-0 font-semibold text-zinc-700">{formatarPreco(registro.price)}</span>
                              <button
                                type="button"
                                disabled={ocupado === registro.id}
                                onClick={() => executar(registro.id, () => api.removerPreco(registro.id))}
                                className="shrink-0 p-1 rounded text-zinc-300 hover:bg-red-50 hover:text-red-600 transition-colors"
                                aria-label="Remover registro"
                              >
                                {ocupado === registro.id
                                  ? <Loader2 size={12} className="animate-spin" />
                                  : <Trash2 size={12} />}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {registrando && (
        <DialogPreco
          mercados={mercadosConhecidos(state.prices)}
          produtos={produtosConhecidos(state.prices)}
          onFechar={() => setRegistrando(false)}
          onSalvar={async (dados) => {
            setRegistrando(false);
            await executar('novo-preco', () => api.registrarPreco(dados));
          }}
        />
      )}
    </div>
  );
}

function DialogPreco({ mercados, produtos, onFechar, onSalvar }: {
  mercados: string[];
  produtos: string[];
  onFechar: () => void;
  onSalvar: (dados: {
    product: string; store: string; price: number; qty: number; unit: string;
    content: number | null; content_unit: ContentUnit | null;
  }) => void;
}) {
  const [product, setProduct] = useState('');
  const [store, setStore] = useState(mercados[0] || '');
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState('un');
  const [content, setContent] = useState('');
  const [contentUnit, setContentUnit] = useState<ContentUnit>('ml');

  const valor = parseFloat(price.replace(',', '.'));
  const quantidade = parseFloat(qty.replace(',', '.')) || 1;
  const conteudo = parseFloat(content.replace(',', '.'));
  const temConteudo = isFinite(conteudo) && conteudo > 0;
  const valido = product.trim() && store.trim() && isFinite(valor) && valor > 0;

  // Prévia do preço por litro/quilo, para a conta aparecer antes de salvar.
  const emBase = temConteudo
    ? (contentUnit === 'ml' || contentUnit === 'g' ? conteudo / 1000 : conteudo) * quantidade
    : 0;
  const base = contentUnit === 'ml' || contentUnit === 'L' ? 'L' : 'kg';
  const porMedida = temConteudo && emBase > 0 && isFinite(valor) && valor > 0 ? valor / emBase : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onFechar} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-zinc-900">Registrar preço</h2>
          <button type="button" onClick={onFechar} className="p-1.5 -mr-1 rounded-lg text-zinc-400 hover:bg-zinc-100" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="label" htmlFor="preco-produto">Produto</label>
            <input
              id="preco-produto"
              className="input"
              placeholder="Ex.: Arroz 5kg Tio João"
              value={product}
              onChange={(e) => setProduct(e.target.value)}
              list="produtos-conhecidos"
              maxLength={80}
              autoFocus
              autoComplete="off"
            />
            <datalist id="produtos-conhecidos">
              {produtos.map((nome) => <option key={nome} value={nome} />)}
            </datalist>
            <p className="mt-1 text-[11px] text-zinc-400">
              Escreva sempre igual (com a marca e o tamanho) para comparar o mesmo produto entre mercados.
            </p>
          </div>

          <div>
            <label className="label" htmlFor="preco-mercado">Mercado</label>
            <input
              id="preco-mercado"
              className="input"
              placeholder="Ex.: Angeloni"
              value={store}
              onChange={(e) => setStore(e.target.value)}
              list="mercados-cadastrados"
              maxLength={40}
              autoComplete="off"
            />
            <datalist id="mercados-cadastrados">
              {mercados.map((nome) => <option key={nome} value={nome} />)}
            </datalist>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="label" htmlFor="preco-valor">Preço (R$)</label>
              <input
                id="preco-valor"
                className="input font-semibold"
                placeholder="0,00"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                inputMode="decimal"
              />
            </div>
            <div>
              <label className="label" htmlFor="preco-qtd">Qtd</label>
              <input
                id="preco-qtd"
                className="input"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                inputMode="decimal"
              />
            </div>
            <div>
              <label className="label" htmlFor="preco-unidade">Unidade</label>
              <select id="preco-unidade" className="select" value={unit} onChange={(e) => setUnit(e.target.value)}>
                {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="label" htmlFor="preco-conteudo">
              Conteúdo da embalagem <span className="font-normal normal-case tracking-normal text-zinc-400">(opcional)</span>
            </label>
            <div className="flex gap-2">
              <input
                id="preco-conteudo"
                className="input flex-1"
                placeholder="Ex.: 900"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                inputMode="decimal"
              />
              <select
                className="select w-24 shrink-0"
                value={contentUnit}
                onChange={(e) => setContentUnit(e.target.value as ContentUnit)}
                aria-label="Unidade do conteúdo"
              >
                {CONTENT_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <p className="mt-1 text-[11px] text-zinc-400">
              Informe e o app compara por litro/quilo — é o que revela que 900 ml por R$ 10,00
              sai mais caro que 1 L por R$ 10,50.
            </p>
          </div>

          {(porMedida != null || (isFinite(valor) && valor > 0 && quantidade !== 1)) && (
            <p className="text-xs text-zinc-600 bg-zinc-50 rounded-lg px-3 py-2 leading-relaxed">
              {quantidade !== 1 && <>Sai a <strong>{formatarPreco(valor / quantidade)}</strong> por {unit}.<br /></>}
              {porMedida != null && <>Dá <strong className="text-emerald-700">{formatarPreco(porMedida)} por {base}</strong>.</>}
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={!valido}
          onClick={() => onSalvar({
            product: product.trim(),
            store: store.trim(),
            price: valor,
            qty: quantidade,
            unit,
            content: temConteudo ? conteudo : null,
            content_unit: temConteudo ? contentUnit : null,
          })}
          className="mt-5 w-full py-3 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 disabled:opacity-40 transition-colors"
        >
          Salvar preço
        </button>
      </div>
    </div>
  );
}
