/* Porta de entrada do painel. Dois estados:
   - primeira vez (nenhuma conta no painel): cria o acesso do administrador aqui mesmo;
   - depois: só entra quem já tem conta — o cadastro é fechado, quem cria é o administrador. */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, ShieldCheck } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { entrar, mensagemDeErro, primeiroAcesso, useSessao } from '@/lib/auth'

export default function Entrar() {
  const usuario = useSessao()
  const navegar = useNavigate()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [senha2, setSenha2] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [primeiro, setPrimeiro] = useState<boolean | null>(null)

  useEffect(() => {
    if (usuario) navegar('/', { replace: true })
  }, [usuario, navegar])

  // descobre se é a primeira vez: uma leitura pública estreita do backend
  useEffect(() => {
    let vivo = true
    pb.send('/backend/v1/bhc-primeiro-acesso', { method: 'GET' })
      .then((r) => {
        if (vivo) setPrimeiro(!!r?.primeiro)
      })
      .catch(() => {
        if (vivo) setPrimeiro(false)
      })
    return () => {
      vivo = false
    }
  }, [])

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    if (!email.trim() || senha.length < 8) {
      setErro('Informe o e-mail e uma senha de pelo menos 8 caracteres.')
      return
    }
    if (primeiro && senha !== senha2) {
      setErro('As duas senhas não são iguais.')
      return
    }
    setEnviando(true)
    try {
      if (primeiro) await primeiroAcesso(email, senha)
      else await entrar(email, senha)
      navegar('/', { replace: true })
    } catch (err) {
      setErro(mensagemDeErro(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0F172A] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[11px] font-bold text-[#0F172A]">
            BHC
          </div>
          <div>
            <h1 className="text-base font-semibold text-white">Acompanhamento de projetos</h1>
            <p className="text-xs text-slate-400">Painel das filas do Bitrix24 · acesso restrito</p>
          </div>
        </div>

        <form onSubmit={enviar} className="rounded-xl bg-white p-4 shadow-elevation sm:p-5">
          {primeiro ? (
            <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] leading-relaxed text-emerald-800">
              <span className="flex items-center gap-1 font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" /> Primeiro acesso do painel
              </span>
              Este é o primeiro acesso: a conta criada aqui é a do administrador. Depois disso o
              cadastro fecha — só o administrador cria as demais.
            </div>
          ) : null}

          <label className="block text-xs font-medium text-slate-600" htmlFor="email">
            E-mail
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            placeholder="seu.nome@empresa.com.br"
          />

          <label className="mt-3 block text-xs font-medium text-slate-600" htmlFor="senha">
            Senha
          </label>
          <input
            id="senha"
            type="password"
            autoComplete={primeiro ? 'new-password' : 'current-password'}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            placeholder="mínimo 8 caracteres"
          />

          {primeiro ? (
            <>
              <label className="mt-3 block text-xs font-medium text-slate-600" htmlFor="senha2">
                Repita a senha
              </label>
              <input
                id="senha2"
                type="password"
                autoComplete="new-password"
                value={senha2}
                onChange={(e) => setSenha2(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </>
          ) : null}

          {erro ? (
            <p className="mt-3 flex items-start gap-1.5 rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {erro}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={enviando || primeiro === null}
            className="mt-4 w-full rounded-lg bg-[#0F172A] py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {enviando ? 'Aguarde…' : primeiro ? 'Criar acesso e entrar' : 'Entrar'}
          </button>

          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            O painel mostra tarefas do Bitrix24, que podem conter nome de paciente. Por isso não é
            público: sem sessão, nenhuma tela abre — e o link não deve circular fora da equipe.
          </p>
        </form>
      </div>
    </div>
  )
}
