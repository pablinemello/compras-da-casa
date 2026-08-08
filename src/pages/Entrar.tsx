// Tela de entrada: nome da casa + seu nome. Sem senha e sem código — quem está na casa
// entra pelo nome, e quem não está precisa ser adicionado por alguém de dentro.

import { useEffect, useState } from 'react';
import { Home, LogIn, Loader2, ShoppingBasket } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { setSession } from '@/lib/session';

type Props = {
  /** Código do link de convite (/entrar/ABC123) — serve só para preencher a casa. */
  codigoConvite?: string;
  onEntrou: () => void;
};

export default function Entrar({ codigoConvite, onEntrou }: Props) {
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar');
  const [nomeCasa, setNomeCasa] = useState('');
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Veio de um convite: já preenche o nome da casa, para a pessoa só pôr o próprio nome.
  useEffect(() => {
    if (!codigoConvite) return;
    let cancelado = false;
    api.casaPorCodigo(codigoConvite)
      .then((casa) => { if (!cancelado) setNomeCasa(casa.name); })
      .catch(() => { /* convite inválido — a pessoa digita o nome da casa */ });
    return () => { cancelado = true; };
  }, [codigoConvite]);

  async function enviar(event: React.FormEvent) {
    event.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      const resposta = modo === 'criar'
        ? await api.criarCasa(nomeCasa, nome)
        : await api.entrar(nomeCasa, nome);
      setSession(resposta.member.token, resposta.house, { id: resposta.member.id, name: resposta.member.name });
      onEntrou();
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : 'Não deu certo. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  const podeEnviar = nomeCasa.trim().length > 0 && nome.trim().length > 0;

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
              onClick={() => { setModo('entrar'); setErro(null); }}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition-all ${
                modo === 'entrar' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
              }`}
            >
              <LogIn size={15} /> Entrar
            </button>
            <button
              type="button"
              onClick={() => { setModo('criar'); setErro(null); }}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition-all ${
                modo === 'criar' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
              }`}
            >
              <Home size={15} /> Criar casa
            </button>
          </div>

          <form onSubmit={enviar} className="space-y-4">
            <div>
              <label className="label" htmlFor="nome-casa">Nome da casa</label>
              <input
                id="nome-casa"
                className="input"
                placeholder="Ex.: Nogueiras"
                value={nomeCasa}
                onChange={(e) => setNomeCasa(e.target.value)}
                maxLength={60}
                autoComplete="off"
                required
              />
            </div>

            <div>
              <label className="label" htmlFor="meu-nome">Seu nome</label>
              <input
                id="meu-nome"
                className="input"
                placeholder="Ex.: Arthur"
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

            <button type="submit" disabled={salvando || !podeEnviar} className="btn-principal">
              {salvando && <Loader2 size={16} className="animate-spin" />}
              {modo === 'criar' ? 'Criar minha casa' : 'Entrar'}
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-xs text-zinc-400 leading-relaxed">
          {modo === 'criar'
            ? 'Depois de criar, você cadastra as pessoas da casa na aba Casa.'
            : 'Não consegue entrar? Peça para alguém da casa cadastrar o seu nome na aba Casa.'}
        </p>
      </div>
    </div>
  );
}
