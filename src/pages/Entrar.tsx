// Porta de entrada do app: criar uma casa nova ou entrar numa casa existente pelo
// código. Sem e-mail e sem senha — quem tem o código entra, que é o fluxo que faz
// sentido para família/colegas de casa.

import { useState } from 'react';
import { Home, LogIn, Loader2, ShoppingBasket } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { setSession } from '@/lib/session';

type Props = {
  /** Código vindo do link de convite (/entrar/ABC123). */
  codigoConvite?: string;
  onEntrou: () => void;
};

export default function Entrar({ codigoConvite, onEntrou }: Props) {
  const [modo, setModo] = useState<'criar' | 'entrar'>(codigoConvite ? 'entrar' : 'criar');
  const [nomeCasa, setNomeCasa] = useState('');
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState(codigoConvite || '');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function enviar(event: React.FormEvent) {
    event.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      const resposta = modo === 'criar'
        ? await api.criarCasa(nomeCasa, nome)
        : await api.entrarNaCasa(codigo, nome);
      setSession(resposta.member.token, resposta.house, { id: resposta.member.id, name: resposta.member.name });
      onEntrou();
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : 'Não deu certo. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col items-center justify-center p-5">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/20">
            <ShoppingBasket size={26} />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-zinc-900">Compras da Casa</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Uma lista só, que todo mundo da casa vê e atualiza.
          </p>
        </div>

        <div className="card p-5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => { setModo('criar'); setErro(null); }}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition-all ${
                modo === 'criar' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
              }`}
            >
              <Home size={15} /> Criar casa
            </button>
            <button
              type="button"
              onClick={() => { setModo('entrar'); setErro(null); }}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition-all ${
                modo === 'entrar' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
              }`}
            >
              <LogIn size={15} /> Tenho um código
            </button>
          </div>

          <form onSubmit={enviar} className="space-y-4">
            {modo === 'criar' ? (
              <div>
                <label className="label" htmlFor="nome-casa">Nome da casa</label>
                <input
                  id="nome-casa"
                  className="input"
                  placeholder="Ex.: Casa da Praia"
                  value={nomeCasa}
                  onChange={(e) => setNomeCasa(e.target.value)}
                  maxLength={60}
                  autoComplete="off"
                />
              </div>
            ) : (
              <div>
                <label className="label" htmlFor="codigo">Código da casa</label>
                <input
                  id="codigo"
                  className="input text-center text-lg font-bold tracking-[0.3em] uppercase"
                  placeholder="ABC123"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                  autoComplete="off"
                  inputMode="text"
                  required
                />
              </div>
            )}

            <div>
              <label className="label" htmlFor="meu-nome">Seu nome</label>
              <input
                id="meu-nome"
                className="input"
                placeholder="Como aparece para a família"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                maxLength={40}
                autoComplete="given-name"
                required
              />
            </div>

            {erro && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{erro}</p>
            )}

            <button
              type="submit"
              disabled={salvando || !nome.trim() || (modo === 'entrar' && codigo.length < 4)}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {salvando && <Loader2 size={16} className="animate-spin" />}
              {modo === 'criar' ? 'Criar minha casa' : 'Entrar na casa'}
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-xs text-zinc-400 leading-relaxed">
          {modo === 'criar'
            ? 'Ao criar, você recebe um código para convidar o resto da casa.'
            : 'Peça o código para quem já usa o app — são 6 letras e números.'}
        </p>
      </div>
    </div>
  );
}
