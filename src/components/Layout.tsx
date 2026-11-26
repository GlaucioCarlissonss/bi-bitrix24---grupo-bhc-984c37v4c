/* Moldura do painel: marca, navegação, o frescor do dado e o botão Atualizar.
   No celular a navegação fica na barra de baixo (alcance do polegar); no desktop, no topo.

   O botão Atualizar dispara a sincronização NO N8N, não no assistente: o pedido
   do Glaucio é que a busca não consuma crédito do meu serviço. Quem lê o Bitrix
   é o workflow do N8N, que ele já mantém.

   BARRA DE PROGRESSO (26/11/2026, tarefa da DONA)
   A carga real vai em lotes de 200 — as ~6.300 tarefas viram ~32 pedidos. Antes,
   o botão girava sem saber nada: ou o usuário esperava no escuro, ou clicava de
   novo e empilhava execuções. Agora ele consulta /backend/v1/bhc-sync-progresso
   a cada 2 s e mostra o lote que o SERVIDOR informou.

   REGRA DURA: a barra nunca é enfeite. Sem número do servidor, ela não aparece e
   o botão escreve "sem progresso disponível". Barra falsa é pior que barra
   nenhuma — ela faz a pessoa esperar por algo que não está acontecendo.

   TRAVOU: 3 minutos sem o lote avançar vira falha VERMELHA com o motivo real
   (mensagem do servidor + hora da última leitura), e o botão volta a ficar
   disponível. Nunca "quase lá" eterno. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  FolderKanban,
  Users,
  RefreshCw,
  LogOut,
  Menu,
  Upload,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  MonitorPlay,
  Tv,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { sair, useSessao } from '@/lib/auth'
import {
  dataHora,
  estadoDoCanal,
  sincronizarPeloN8n,
  progressoDaCarga,
  textoDoProgresso,
  fracaoDoProgresso,
  Progresso,
  Canal,
} from '@/lib/bi'
import { SeloAoVivo } from '@/components/bi/pecas'
import { useRealtime } from '@/hooks/use-realtime'
import pb from '@/lib/pocketbase/client'

const ITENS = [
  { para: '/', rotulo: 'Painel', icone: BarChart3, exato: true },
  { para: '/projetos', rotulo: 'Projetos', icone: FolderKanban, exato: false },
  { para: '/equipe', rotulo: 'Equipe', icone: Users, exato: false },
]

/* Intervalo da consulta e limite do travamento. 2 s é o que a pessoa percebe
   como "andando"; 3 min sem o lote mudar já não é lentidão de rede, é carga
   parada — e aí o certo é dizer isso, não continuar girando. */
const INTERVALO_MS = 2000
const TRAVOU_MS = 180000
const LIMITE_MS = 15 * 60000

export default function Layout() {
  const usuario = useSessao()
  const local = useLocation()
  const navegar = useNavigate()
  const [coletado, setColetado] = useState<string | null>(null)
  const [menuAberto, setMenuAberto] = useState(false)
  const [canal, setCanal] = useState<Canal | null>(null)
  const [atualizando, setAtualizando] = useState(false)
  const [aoVivo, setAoVivo] = useState(false)
  const [recado, setRecado] = useState<string | null>(null)
  const [recadoRuim, setRecadoRuim] = useState(false)
  const [progresso, setProgresso] = useState<Progresso | null>(null)

  /* controle do acompanhamento: fica em ref para o laço de 2 s não depender de
     re-render (e para o desmonte cancelar tudo) */
  const relogio = useRef<number | null>(null)
  const vivo = useRef(true)
  const ultimoAvanco = useRef<number>(0)
  const assinatura = useRef<string>('')
  const comecou = useRef<number>(0)

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
      if (relogio.current) window.clearTimeout(relogio.current)
    }
  }, [])

  const lerFrescor = useCallback(() => {
    pb.collection('bhc_sync_log')
      .getList(1, 1, {
        sort: '-terminado_em,-iniciado_em',
        // a linha de lote diz ONDE a carga está, não quando o dado ficou pronto
        filter: "gatilho != 'lote'",
        requestKey: null,
      })
      .then((r) => {
        const l: any = r.items[0]
        setColetado(l?.terminado_em || l?.iniciado_em || null)
      })
      .catch(() => {})
  }, [])

  /* O cabeçalho diz de quando é o dado. Quando chega coleta nova, ele se
     atualiza sozinho — e o selo "ao vivo" só aparece se o servidor aceitou a
     inscrição. Sem ela, o selo diz "manual" e a pessoa usa Reler. */
  useRealtime('bhc_sync_log', lerFrescor, true, setAoVivo)

  // frescor do dado: uma consulta estreita ao log de coletas, não a foto inteira
  useEffect(() => {
    lerFrescor()
  }, [local.pathname, lerFrescor])

  /* Retomada: se a pessoa recarregar a página no meio de uma carga, a barra
     precisa voltar. Sem isso, quem atualizasse o navegador perderia o
     acompanhamento e ficaria sem saber que a carga continua rodando. */
  useEffect(() => {
    let ativo = true
    progressoDaCarga().then((p) => {
      if (!ativo || !p) return
      if (p.em_andamento && p.tem_progresso) {
        setProgresso(p)
        setAtualizando(true)
        assinatura.current = `${p.lote}/${p.enviadas}/${p.total_lotes}`
        comecou.current = Date.now()
        ultimoAvanco.current = Date.now()
        acompanhar()
      }
    })
    return () => {
      ativo = false
    }
    // roda uma vez, ao montar a moldura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // estado do canal: só quando a sessão é de administrador
  useEffect(() => {
    if (!usuario?.admin) return
    let ativo = true
    estadoDoCanal().then((c) => {
      if (ativo) setCanal(c)
    })
    return () => {
      ativo = false
    }
  }, [usuario?.admin])

  const encerrarAcompanhamento = useCallback(() => {
    if (relogio.current) {
      window.clearTimeout(relogio.current)
      relogio.current = null
    }
  }, [])

  /* Um passo do acompanhamento: lê o progresso do servidor, decide se andou,
     se travou ou se a carga fechou. */
  const acompanhar = useCallback(() => {
    if (!vivo.current) return
    relogio.current = window.setTimeout(async () => {
      if (!vivo.current) return
      const p = await progressoDaCarga()
      if (!vivo.current) return
      setProgresso(p)

      const agora = Date.now()

      // sem progresso nenhum: não há barra a desenhar, mas o pedido pode ter
      // sido aceito. Só o limite de tempo encerra esse estado.
      if (!p || p.sem_progresso || !p.tem_progresso) {
        if (agora - comecou.current >= LIMITE_MS) {
          setRecado(
            p?.mensagem ||
              'A carga não registrou nenhum lote em 15 minutos: o pedido pode não ter chegado ao N8N.',
          )
          setRecadoRuim(true)
          setAtualizando(false)
          encerrarAcompanhamento()
          return
        }
        acompanhar()
        return
      }

      // avançou? (lote ou acumulado de tarefas)
      const marca = `${p.lote}/${p.enviadas}/${p.total_lotes}`
      if (marca !== assinatura.current) {
        assinatura.current = marca
        ultimoAvanco.current = agora
      }

      if (!p.em_andamento) {
        // fechou: recarrega a tela para o número novo aparecer
        setRecado(
          p.mensagem ||
            (p.fechado_em ? `Carga concluída às ${dataHora(p.fechado_em)}.` : 'Carga concluída.'),
        )
        setRecadoRuim(false)
        setAtualizando(false)
        encerrarAcompanhamento()
        lerFrescor()
        window.setTimeout(() => {
          if (vivo.current) window.location.reload()
        }, 1200)
        return
      }

      // trava: 3 min sem o lote mudar é carga parada, não lentidão
      const parado = agora - ultimoAvanco.current
      if (parado >= TRAVOU_MS) {
        const desde = p.atualizado_em ? ` Última leitura: ${dataHora(p.atualizado_em)}.` : ''
        setRecado(
          `A carga parou no ${textoDoProgresso(p)} e não avançou em 3 minutos.${desde} ` +
            `Motivo informado: ${p.mensagem || 'nenhum'}`,
        )
        setRecadoRuim(true)
        setAtualizando(false)
        encerrarAcompanhamento()
        return
      }

      if (agora - comecou.current >= LIMITE_MS) {
        setRecado(
          `A carga não terminou em 15 minutos (parou em ${textoDoProgresso(p)}). ` +
            'O painel segue mostrando o dado da última coleta concluída.',
        )
        setRecadoRuim(true)
        setAtualizando(false)
        encerrarAcompanhamento()
        return
      }

      acompanhar()
    }, INTERVALO_MS)
  }, [encerrarAcompanhamento, lerFrescor])

  async function atualizar() {
    setAtualizando(true)
    setRecado(null)
    setRecadoRuim(false)
    setProgresso(null)
    assinatura.current = ''
    comecou.current = Date.now()
    ultimoAvancо.current = Date.now()
    encerrarAcompanhamento()

    try {
      const r = await sincronizarPeloN8n()
      // o pedido foi aceito; daqui em diante quem fala é o servidor
      setRecado(r.mensagem || 'Sincronização pedida ao N8N.')
      setRecadoRuim(!r.ok)
      acompanhar()
    } catch (err: any) {
      setRecado(err?.message || 'A atualização não completou.')
      setRecadoRuim(true)
      setAtualizando(false)
      encerrarAcompanhamento()
    }
  }

  const canalOk = canal?.ok === true
  const fracao = fracaoDoProgresso(progresso)
  const textoBarra = textoDoProgresso(progresso)

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 pb-16 text-foreground lg:pb-0">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0F172A] text-white">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-3 py-2.5 sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[11px] font-bold text-[#0F172A]">
              BHC
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold leading-tight sm:text-base">
                Acompanhamento de projetos
              </h1>
              <p className="flex items-center gap-1.5 truncate text-[10px] leading-tight text-slate-400 sm:text-[11px]">
                <span className="truncate">
                  {coletado ? `Dados de ${dataHora(coletado)}` : 'Sem coleta registrada'}
                </span>
                <SeloAoVivo
                  ativo={aoVivo}
                  className="shrink-0 border-white/20 bg-white/10 text-slate-200"
                />
              </p>
            </div>
          </div>

          <nav className="hidden items-center gap-1 lg:flex">
            {ITENS.map((it) => (
              <NavLink
                key={it.para}
                to={it.para}
                end={it.exato}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition',
                    isActive
                      ? 'bg-white/15 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white',
                  )
                }
              >
                <it.icone className="h-4 w-4" />
                {it.rotulo}
              </NavLink>
            ))}
          </nav>

          <button
            type="button"
            onClick={atualizar}
            disabled={atualizando || (usuario?.admin === true && canal !== null && !canalOk)}
            title={
              usuario?.admin && canal && !canalOk
                ? `Canal do N8N indisponível: ${canal.mensagem}`
                : 'Buscar o estado de agora no Bitrix24 (pelo N8N)'
            }
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', atualizando && 'animate-spin')} />
            <span className="hidden sm:inline">{atualizando ? 'Buscando…' : 'Atualizar'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuAberto((v) => !v)}
            className="rounded-lg border border-white/20 p-1.5 text-slate-200 hover:bg-white/10"
            aria-label="Conta e mais"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>

        {/* BARRA DA CARGA: só aparece enquanto há acompanhamento. O texto é o
            que o servidor informou — e quando não há número, ele diz isso. */}
        {atualizando ? (
          <div className="border-t border-white/10 px-3 pb-2 pt-1.5 sm:px-5">
            <div className="mx-auto w-full max-w-6xl">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                {fracao === null ? (
                  // sem número: listra animada, sem percentual inventado
                  <div className="h-full w-full animate-pulse bg-white/30" />
                ) : (
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-500',
                      recadoRuim ? 'bg-red-400' : 'bg-emerald-400',
                    )}
                    style={{ width: `${Math.round(fracao * 100)}%` }}
                  />
                )}
              </div>
              <p
                className={cn(
                  'mt-1 truncate text-[10px] leading-tight sm:text-[11px]',
                  recadoRuim ? 'text-red-300' : 'text-slate-300',
                )}
              >
                {textoBarra}
              </p>
            </div>
          </div>
        ) : null}

        {recado ? (
          <div
            className={cn(
              'border-t px-3 py-1.5 text-[11px] sm:px-5',
              recadoRuim
                ? 'border-red-900 bg-red-950 text-red-200'
                : 'border-emerald-900 bg-emerald-950 text-emerald-200',
            )}
          >
            <div className="mx-auto flex w-full max-w-6xl items-start gap-1.5">
              {recadoRuim ? (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span className="min-w-0">{recado}</span>
            </div>
          </div>
        ) : null}

        {menuAberto ? (
          <div className="border-t border-white/10 bg-[#0F172A] px-3 py-2 text-xs sm:px-5">
            <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2">
              <span className="truncate text-slate-400">{usuario?.email || 'Sessão'}</span>
              <div className="flex flex-wrap items-center gap-2">
                <NavLink
                  to="/atualizacoes"
                  className="inline-flex items-center gap-1 rounded-md border border-white/20 px-2 py-1 font-medium text-slate-200 hover:bg-white/10"
                  onClick={() => setMenuAberto(false)}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Coletas
                </NavLink>
                {usuario?.admin ? (
                  <>
                    <NavLink
                      to="/paineis"
                      className="inline-flex items-center gap-1 rounded-md border border-white/20 px-2 py-1 font-medium text-slate-200 hover:bg-white/10"
                      onClick={() => setMenuAberto(false)}
                    >
                      <Tv className="h-3.5 w-3.5" /> Painéis de TV
                    </NavLink>
                    <NavLink
                      to="/tv/config"
                      className="inline-flex items-center gap-1 rounded-md border border-white/20 px-2 py-1 font-medium text-slate-200 hover:bg-white/10"
                      onClick={() => setMenuAberto(false)}
                    >
                      <MonitorPlay className="h-3.5 w-3.5" /> Modo TV
                    </NavLink>
                    <NavLink
                      to="/enviar"
                      className="inline-flex items-center gap-1 rounded-md border border-white/20 px-2 py-1 font-medium text-slate-200 hover:bg-white/10"
                      onClick={() => setMenuAberto(false)}
                    >
                      <Upload className="h-3.5 w-3.5" /> Enviar dados
                    </NavLink>
                    <NavLink
                      to="/acessos"
                      className="inline-flex items-center gap-1 rounded-md border border-white/20 px-2 py-1 font-medium text-slate-200 hover:bg-white/10"
                      onClick={() => setMenuAberto(false)}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" /> Acessos
                    </NavLink>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    sair()
                    setMenuAberto(false)
                    navegar('/entrar', { replace: true })
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-white/20 px-2 py-1 font-medium text-slate-200 hover:bg-white/10"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sair
                </button>
              </div>
            </div>
            {canal ? (
              <div className="mx-auto mt-1.5 w-full max-w-6xl text-[10px] text-slate-500">
                {canalOk
                  ? 'Canal de atualização: N8N respondendo e Bitrix acessível.'
                  : `Canal de atualização indisponível — ${canal.mensagem}. A busca usa o N8N, então sem ele o botão fica travado.`}
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-3 sm:px-5 sm:py-5">
        <Outlet />
      </main>

      <footer className="mx-auto w-full max-w-6xl px-3 pb-2 text-center text-[10px] leading-relaxed text-muted-foreground sm:px-5">
        Fonte: Bitrix24 · leitura apenas, nada é alterado lá · horários em America/Sao_Paulo
      </footer>

      <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-3 border-t bg-white lg:hidden">
        {ITENS.map((it) => (
          <NavLink
            key={it.para}
            to={it.para}
            end={it.exato}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium',
                isActive ? 'text-[#0F172A]' : 'text-slate-400',
              )
            }
          >
            <it.icone className="h-5 w-5" />
            {it.rotulo}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
