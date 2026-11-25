/* Entrada: o painel mostra dado interno da operação, então exige login.
   Quem acompanha cria o próprio acesso — nasce sem permissão de administração. */
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { criarAcesso, entrar, mensagemDeErro, useSessao } from '@/lib/auth'

export default function Entrar() {
  const usuario = useSessao()
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  if (usuario) return <Navigate to="/" replace />

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    if (!email.trim() || !senha) {
      setErro('Preencha e-mail e senha.')
      return
    }
    setCarregando(true)
    try {
      if (modo === 'entrar') await entrar(email, senha)
      else await criarAcesso(email, senha)
    } catch (err) {
      setErro(mensagemDeErro(err))
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-xs font-bold text-slate-900">
            BHC
          </div>
          <div>
            <h1 className="text-base font-semibold text-white">Acompanhamento de projetos</h1>
            <p className="text-xs text-slate-400">Painel de gestão das filas do Bitrix24</p>
          </div>
        </div>

        <form onSubmit={enviar} className="rounded-xl bg-white p-4 shadow-elevation sm:p-5">
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setModo('entrar')
                setErro('')
              }}
              className={
                modo === 'entrar' ? 'rounded-md bg-white py-1.5 shadow-sm' : 'py-1.5 text-slate-500'
              }
            >
              Já tenho acesso
            </button>
            <button
              type="button"
              onClick={() => {
                setModo('criar')
                setErro('')
              }}
              className={
                modo === 'criar' ? 'rounded-md bg-white py-1.5 shadow-sm' : 'py-1.5 text-slate-500'
              }
            >
              Criar acesso
            </button>
          </div>

          <label className="block text-xs font-medium text-slate-600" htmlFor="email">
            E-mail
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            placeholder="seu.nome@empresa.com"
          />

          <label className="mt-3 block text-xs font-medium text-slate-600" htmlFor="senha">
            Senha
          </label>
          <input
            id="senha"
            type="password"
            autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            placeholder="mínimo 8 caracteres"
          />

          {erro ? (
            <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
              {erro}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={carregando}
            className="mt-4 w-full rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {carregando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar acesso e entrar'}
          </button>

          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            O acesso criado aqui serve apenas para consultar o painel. Ninguém altera tarefa por
            esta tela.
          </p>
        </form>
      </div>
    </div>
  )
}
