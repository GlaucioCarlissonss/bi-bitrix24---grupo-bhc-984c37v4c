/* Acessos: quem pode abrir o painel. Só administrador vê e cria.
   A conta nova nasce aqui, com a primeira senha provisória definida na hora. */
import { useEffect, useState } from 'react'
import { UserPlus, ShieldCheck } from 'lucide-react'
import { contas, criarConta, mensagemDeErro, useSessao } from '@/lib/auth'
import { Secao, Tabela, Vazio } from '@/components/bi/pecas'

type Conta = { id: string; email: string; nome: string; admin: boolean }

export default function Acessos() {
  const usuario = useSessao()
  const [lista, setLista] = useState<Conta[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [admin, setAdmin] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [ok, setOk] = useState<string | null>(null)

  async function carregar() {
    setCarregando(true)
    try {
      setLista(await contas())
      setErro(null)
    } catch (err) {
      setErro(mensagemDeErro(err))
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregar()
  }, [])

  async function criar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    setOk(null)
    if (!email.trim() || senha.length < 8) {
      setErro('Informe o e-mail e uma senha de pelo menos 8 caracteres.')
      return
    }
    setEnviando(true)
    try {
      await criarConta(email, senha, admin)
      setOk(`Acesso criado para ${email.trim()}. Entregue a senha provisória em mão, não por chat.`)
      setEmail('')
      setSenha('')
      setAdmin(false)
      await carregar()
    } catch (err) {
      setErro(mensagemDeErro(err))
    } finally {
      setEnviando(false)
    }
  }

  if (!usuario?.admin) {
    return (
      <Vazio
        titulo="Somente o administrador abre esta tela"
        explicacao="A gestão de acessos é do administrador do painel. Se você precisa de uma conta nova, peça a ele."
      />
    )
  }

  return (
    <div className="space-y-3">
      <Secao
        titulo="Novo acesso"
        explicacao="O painel não tem cadastro público: cada pessoa recebe a conta do administrador. A senha aqui é provisória — combine a troca com a pessoa."
      >
        <form onSubmit={criar} className="grid gap-2 sm:grid-cols-2">
          <div>
            <label className="text-[11px] font-medium text-slate-600" htmlFor="novo-email">
              E-mail
            </label>
            <input
              id="novo-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-slate-900"
              placeholder="pessoa@empresa.com.br"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-slate-600" htmlFor="nova-senha">
              Senha provisória
            </label>
            <input
              id="nova-senha"
              type="text"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-slate-900"
              placeholder="mínimo 8 caracteres"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600 sm:col-span-2">
            <input
              type="checkbox"
              checked={admin}
              onChange={(e) => setAdmin(e.target.checked)}
              className="h-4 w-4"
            />
            Administrador (cria acesso e importa dados)
          </label>
          {erro ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700 sm:col-span-2">
              {erro}
            </p>
          ) : null}
          {ok ? (
            <p className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-xs text-emerald-800 sm:col-span-2">
              {ok}
            </p>
          ) : null}
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={enviando}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {enviando ? 'Criando…' : 'Criar acesso'}
            </button>
          </div>
        </form>
      </Secao>

      <Secao
        titulo="Quem tem acesso"
        explicacao="Todos veem o mesmo painel — o perfil só separa quem administra de quem consulta."
      >
        {carregando ? (
          <div className="h-20 animate-pulse rounded-lg border" />
        ) : lista.length === 0 ? (
          <Vazio titulo="Nenhuma conta" explicacao="Crie a primeira conta no formulário acima." />
        ) : (
          <Tabela>
            <thead>
              <tr>
                <th className="border-b px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  E-mail
                </th>
                <th className="border-b px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Nome
                </th>
                <th className="border-b px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Perfil
                </th>
              </tr>
            </thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.id} className="border-b last:border-0">
                  <td className="px-2 py-2 text-xs">{c.email}</td>
                  <td className="px-2 py-2 text-xs text-slate-600">{c.nome || '—'}</td>
                  <td className="px-2 py-2">
                    {c.admin ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-medium">
                        <ShieldCheck className="h-3 w-3" /> administrador
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-500">consulta</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          Remover acesso de alguém que saiu da equipe ainda não tem botão nesta tela: por enquanto
          isso é feito no painel do Skip Cloud (a conta de dados). É o próximo ajuste desta tela.
        </p>
      </Secao>
    </div>
  )
}
