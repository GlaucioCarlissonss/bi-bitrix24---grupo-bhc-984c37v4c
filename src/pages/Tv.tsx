/* MODO TV — gestão à vista, para uma televisão na parede.
 *
 * TRÊS DECISÕES QUE DEFINEM ESTA TELA:
 *
 * 1. ELA NÃO DIGITA SENHA. O endereço carrega uma chave só-leitura (?k=...),
 *    que a rota /backend/v1/bhc-tv valida no servidor. A tela nunca vê dado
 *    bruto: a rota devolve SÓ AGREGADO — não existe título de tarefa aqui,
 *    porque título de tarefa no Bitrix do cliente carrega nome de paciente.
 *    Com a chave errada ou ausente, aparece uma instrução calma, nunca um erro.
 *
 * 2. ELA NÃO PODE MENTIR. O selo de frescor do dado vem da IDADE DO DADO
 *    (coletado_em), não de "a tela está lendo": até 40 min o braço diz
 *    "ao vivo"; passou disso, âmbar "dado de HH:MM". E depois de 3 leituras
 *    sem resposta (ou 90 s sem ler) uma faixa vermelha SEM ATUALIZAR cobre o
 *    topo. TV travada e TV estável não podem ter a mesma cara.
 *
 * 3. O RELÓGIO DE 30 S É setTimeout NO FIM DA RESPOSTA, NUNCA setInterval.
 *    setInterval dispara de novo com a requisição anterior ainda pendente e,
 *    numa rede ruim, empilha pedidos até o navegador travar.
 *
 * LAYOUT — CORRIGIDO EM 2026-11-25 (o print da tela do Glaucio):
 *    A versão anterior punha o conteúdo de cada card num flex com
 *    justify-center e sem overflow. Conteúdo maior que o card (6 linhas de
 *    carga num card de 318 px pedindo 446 px) vazava para os DOIS lados, e
 *    as linhas apareciam dentro do card vizinho. Medido antes da correção:
 *    card 318 px, scrollHeight 446 px.
 *    Regras que agora valem e não podem ser afrouxadas:
 *      - raiz fixed inset-0 + overflow-hidden: a página nunca rola;
 *      - nenhum justify-center em conteúdo variável — a sobra fica embaixo;
 *      - todo card é min-w-0 / min-h-0 / overflow-hidden;
 *      - toda linha de lista é flex-1 min-h-0, então N linhas sempre cabem:
 *        elas dividem a altura que existe em vez de pedir a que não existe;
 *      - tipografia presa à ALTURA da tela (vh) com teto rígido: em vw o texto
 *        cresce com a largura e estoura na vertical — foi o que aconteceu numa
 *        TV 2550x1036, larga e baixa.
 *    Nada aqui pode ser medido "no olho": scripts/medir_tv.py confere
 *    scrollHeight == innerHeight e caixa de todo texto contida no card dele.
 */
import { Children, useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { useRealtime } from '@/hooks/use-realtime'

const CICLO_MS = 30000
const RECARGA_POR_EVENTO_MS = 900
const LIMITE_FALHAS = 3
const IDADE_MAXIMA_MS = CICLO_MS * LIMITE_FALHAS
/* 40 min: a coleta é diária e a ingestão pode rodar mais de uma vez por dia.
   Acima disso o número existe, mas não é "ao vivo" — e chamar de ao vivo o que
   tem uma hora de idade é a mentira que esta tela existe para não contar. */
const FRESCO_MS = 40 * 60 * 1000
const TZ = 'America/Sao_Paulo'

type Bloco = 'numeros' | 'aging' | 'carga' | 'serie' | 'risco'

type Agregados = {
  ok: boolean
  gerado_em: string
  coletado_em: string | null
  blocos: Record<Bloco, boolean>
  numeros: {
    abertas: number
    vencidas: number
    sem_prazo: number
    acima90: number
    em_dia: number
    aderencia: number | null
    base_aderencia: number
  }
  aging: { faixa: string; rotulo: string; total: number; tom: string }[]
  aging_sem_idade?: number
  carga: { nome: string; abertas: number; vencidas: number }[]
  carga_restante: number
  concentracao_pct: number | null
  serie: { data: string; abertas: number }[]
  risco: { texto: string; tom: string }[]
  vazio: boolean
}

/* O servidor grava data em UTC sem o Z ("2026-11-25 17:40:00"). Lida direto,
   o navegador a interpreta como hora local e a TV mostra 3 h a menos. */
function msUtc(iso?: string | null): number | null {
  if (!iso) return null
  const s = iso.includes('T') ? iso : iso.replace(' ', 'T')
  const temFuso = /Z$|[+-]\d\d:?\d\d$/.test(s)
  const t = new Date(temFuso ? s : s + 'Z').getTime()
  return isNaN(t) ? null : t
}

function horaMin(iso?: string | null): string {
  const t = msUtc(iso)
  if (t === null) return '—'
  return new Date(t).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TZ,
  })
}

function durCurta(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}min`
  const h = Math.floor(m / 60)
  return `${h}h${String(m % 60).padStart(2, '0')}`
}

/* Tipografia presa à ALTURA. min/max em rem são teto e piso rígidos: nada
   passa de 7rem, nada desce abaixo do legível. */
function fs(vh: number, minRem: number, maxRem: number): string {
  return `clamp(${minRem}rem, ${vh}vh, ${maxRem}rem)`
}

const VERMELHO = '#ef4444'
const AMBAR = '#f59e0b'
const VERDE = '#22c55e'

function corDeTom(tom: string): string {
  if (tom === 'vermelho') return VERMELHO
  if (tom === 'ambar') return AMBAR
  if (tom === 'verde') return VERDE
  return '#94a3b8'
}

/* Rótulo de bloco: legível a 3–5 m, sem competir com o número. */
function Titulo({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="shrink-0 truncate font-semibold uppercase text-slate-400"
      style={{ fontSize: fs(1.9, 0.78, 1.35), letterSpacing: '0.08em' }}
    >
      {children}
    </div>
  )
}

/* Card. Os três primeiros utilitários são a correção do bug: sem
   min-h-0/min-w-0 e sem overflow-hidden, o filho maior que o pai transborda. */
function Caixa({
  titulo,
  children,
  tom,
}: {
  titulo: string
  children: React.ReactNode
  tom?: string
}) {
  return (
    <section
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border bg-slate-900/70"
      style={{
        borderColor: tom ? corDeTom(tom) : '#1e293b',
        padding: '1.1vh 0.9vw',
      }}
    >
      <Titulo>{titulo}</Titulo>
      <div className="mt-[0.6vh] flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {children}
      </div>
    </section>
  )
}

/* Uma faixa de cards lado a lado. Só os cards ligados entram, e eles dividem a
   largura entre si (1 card ligado ocupa a faixa inteira, não meio vazio). */
function Linha({ children, className }: { children: React.ReactNode; className?: string }) {
  const itens = Children.toArray(children)
  if (!itens.length) return null
  return (
    <div
      className={`grid min-h-0 min-w-0 ${className || ''}`}
      style={{
        gap: '0.9vw',
        gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))`,
        gridAutoRows: 'minmax(0, 1fr)',
      }}
    >
      {itens}
    </div>
  )
}

function Instrucao({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-6 overflow-hidden bg-slate-950 px-10 text-center">
      <div className="rounded-2xl bg-white/10 px-4 py-2 text-2xl font-bold tracking-widest text-white">
        BHC
      </div>
      <h1 className="text-3xl font-semibold text-white xl:text-4xl">{titulo}</h1>
      <p className="max-w-4xl text-lg leading-relaxed text-slate-400 xl:text-xl">{texto}</p>
    </div>
  )
}

export default function Tv() {
  const [params] = useSearchParams()
  const chave = (params.get('k') || '').trim()
  const [dados, setDados] = useState<Agregados | null>(null)
  const [lidoEm, setLidoEm] = useState<number | null>(null)
  const [falhas, setFalhas] = useState(0)
  const [motivoChave, setMotivoChave] = useState<'ok' | 'invalida' | 'servidor'>('ok')
  const [aoVivo, setAoVivo] = useState(false)
  const [agora, setAgora] = useState(Date.now())

  const vivo = useRef(true)
  const timer = useRef<number | null>(null)
  const lendo = useRef(false)
  const pendente = useRef(false)

  /* A chave fica também no armazenamento da TV: se o navegador da televisão
     reabrir no endereço base (sem ?k=), ela continua funcionando. Isso não
     expõe nada novo — a chave já está escrita na barra do endereço e ela só
     devolve agregado. */
  const CHAVE_LOCAL = 'bhc.tv.chave'
  const chaveEfetiva =
    chave || (typeof localStorage !== 'undefined' ? localStorage.getItem(CHAVE_LOCAL) || '' : '')
  useEffect(() => {
    if (chave && typeof localStorage !== 'undefined') localStorage.setItem(CHAVE_LOCAL, chave)
  }, [chave])

  /* parar.current = a TV não deve mais pedir: chave recusada ou servidor sem
     chave configurada. Insistir a cada 30 s não conserta nenhum dos dois e
     enche o log de 502. */
  const parar = useRef(false)

  const agendar = useCallback((ms: number) => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      timer.current = null
      cicloRef.current()
    }, ms)
  }, [])

  const ciclo = useCallback(async () => {
    if (!chaveEfetiva || parar.current) return
    if (lendo.current) {
      pendente.current = true
      return
    }
    lendo.current = true
    let espera = CICLO_MS
    try {
      const r = await pb.send(`/backend/v1/bhc-tv?k=${encodeURIComponent(chaveEfetiva)}`, {
        method: 'GET',
      })
      if (!vivo.current) return
      setDados(r as Agregados)
      setLidoEm(Date.now())
      setFalhas(0)
    } catch (err: any) {
      if (!vivo.current) return
      const status = err?.status ?? err?.response?.status ?? 0
      /* Só paro quando o PRÓPRIO servidor disse que a chave não serve
         (motivo no corpo). Um 401/503 vindo do proxy da plataforma num
         reinício é passageiro: tratar como definitivo deixaria a TV mostrando
         "chave não vale mais" numa parede, para sempre, sem ninguém mexer. */
      const motivo = err?.response?.motivo || err?.data?.motivo || ''
      if (status === 401 && (motivo === 'chave' || motivo === '')) {
        parar.current = true
        setMotivoChave('invalida')
        return
      }
      if (status === 503 && motivo === 'sem_chave') {
        parar.current = true
        setMotivoChave('servidor')
        return
      }
      setFalhas((f) => f + 1)
      // rede caindo: tenta de novo mais cedo, mas nunca em rajada
      espera = Math.min(CICLO_MS, 10000)
    } finally {
      lendo.current = false
      if (vivo.current && !parar.current) {
        if (pendente.current) {
          pendente.current = false
          agendar(RECARGA_POR_EVENTO_MS)
        } else {
          agendar(espera)
        }
      }
    }
  }, [chaveEfetiva, agendar])

  // o ciclo é recursivo: o ref evita depender do próprio useCallback no agendamento
  const cicloRef = useRef(ciclo)
  cicloRef.current = ciclo

  useEffect(() => {
    vivo.current = true
    cicloRef.current()
    return () => {
      vivo.current = false
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [chaveEfetiva])

  /* O selo "Criado com o Skip" é um elemento FIXO da plataforma no canto
     inferior direito. Numa TV de parede ele é ruído e, medido em 1366x768,
     chegava a encostar na última linha do card de risco (98x2 px de área
     comum). Some enquanto esta tela está montada — e volta ao sair, porque a
     tela de TV não pode alterar as outras páginas do painel. */
  useEffect(() => {
    const selos = Array.from(
      document.querySelectorAll<HTMLElement>('.skip-badge, [id="skip-badge"]'),
    )
    selos.forEach((s) => (s.style.display = 'none'))
    return () => selos.forEach((s) => (s.style.display = ''))
  }, [])

  // relógio de 1 s: move "lido há Ns", a hora da parede e o frescor do dado
  useEffect(() => {
    let t: number
    const passo = () => {
      setAgora(Date.now())
      t = window.setTimeout(passo, 1000)
    }
    passo()
    return () => window.clearTimeout(t)
  }, [])

  /* Atalho por evento. Só vale quando o servidor aceita a inscrição; sem sessão
     neste navegador ele recusa, e aí nada muda: o ciclo cobre. */
  const aoEvento = useCallback(() => {
    if (!vivo.current) return
    if (lendo.current) {
      pendente.current = true
      return
    }
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      timer.current = null
      cicloRef.current()
    }, RECARGA_POR_EVENTO_MS)
  }, [])

  useRealtime('bhc_sync_log', aoEvento, !!chaveEfetiva, setAoVivo)

  if (!chaveEfetiva) {
    return (
      <Instrucao
        titulo="Esta TV precisa do endereço completo"
        texto="O modo TV usa um endereço com chave, só de leitura. Peça ao administrador o link completo do painel (Painel → TV) e abra exatamente esse endereço."
      />
    )
  }
  if (motivoChave === 'invalida') {
    return (
      <Instrucao
        titulo="A chave deste endereço não vale mais"
        texto="O endereço da TV foi trocado. Peça ao administrador o link novo em Painel → TV, nesta mesma televisão."
      />
    )
  }
  if (motivoChave === 'servidor') {
    return (
      <Instrucao
        titulo="O modo TV ainda não foi ativado no servidor"
        texto="Falta a chave de leitura do lado do servidor. Peça ao administrador para conferir a configuração em Painel → TV."
      />
    )
  }

  const n = dados?.numeros
  const blocos = dados?.blocos
  const idadeLeitura = lidoEm === null ? null : agora - lidoEm
  const travada =
    falhas >= LIMITE_FALHAS || (idadeLeitura !== null && idadeLeitura > IDADE_MAXIMA_MS)
  const idadeDado = dados?.coletado_em ? agora - (msUtc(dados.coletado_em) ?? agora) : null
  const dadoFresco = idadeDado !== null && idadeDado < FRESCO_MS
  const horaColeta = horaMin(dados?.coletado_em)

  return (
    <div
      className="fixed inset-0 flex flex-col overflow-hidden bg-slate-950 text-white"
      style={{ cursor: 'none' }}
    >
      {/* faixa de verdade: só aparece quando a TV está travada, e é impossível confundir */}
      {travada ? (
        <div
          className="flex shrink-0 items-center justify-between gap-6 px-[1.2vw] py-[0.8vh]"
          style={{ backgroundColor: VERMELHO }}
        >
          <span
            className="font-extrabold uppercase"
            style={{ fontSize: fs(3.2, 1.2, 2.4), letterSpacing: '0.06em' }}
          >
            Sem atualizar
          </span>
          <span className="text-right font-semibold" style={{ fontSize: fs(2.1, 0.85, 1.4) }}>
            {falhas > 0 ? `${falhas} tentativa(s) sem resposta` : 'a leitura parou de responder'} ·
            última leitura {lidoEm ? horaMin(new Date(lidoEm).toISOString()) : 'nenhuma'}
          </span>
        </div>
      ) : null}

      {/* cabeçalho: o que é, de quando é, e se o número é confiável */}
      <header className="flex shrink-0 items-end justify-between gap-6 px-[1.2vw] pb-[0.7vh] pt-[1vh]">
        <div className="min-w-0">
          <div
            className="truncate font-semibold uppercase text-slate-500"
            style={{ fontSize: fs(1.5, 0.7, 1.1), letterSpacing: '0.14em' }}
          >
            Grupo BHC · acompanhamento de projetos
          </div>
          <div className="mt-[0.3vh] truncate font-bold" style={{ fontSize: fs(3.4, 1.3, 2.4) }}>
            {dados?.vazio
              ? 'Aguardando a primeira coleta'
              : n
                ? `${n.abertas} tarefas em aberto`
                : 'Lendo o painel…'}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-bold tabular-nums" style={{ fontSize: fs(3.4, 1.3, 2.4) }}>
            {new Date(agora).toLocaleTimeString('pt-BR', { timeZone: TZ })}
          </div>
          <div className="flex items-center justify-end gap-2">
            {/* (b) o selo fala da IDADE DO DADO, não de a tela estar lendo */}
            <span
              className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2 font-bold uppercase"
              style={{
                fontSize: fs(1.45, 0.68, 1.05),
                letterSpacing: '0.05em',
                color: '#0b1220',
                backgroundColor: !dados ? '#94a3b8' : dadoFresco ? VERDE : AMBAR,
              }}
              title={
                dados
                  ? `Última coleta do Bitrix: ${horaColeta} (${durCurta(idadeDado || 0)} atrás) · leitura desta tela: ${durCurta(idadeLeitura || 0)} atrás`
                  : 'Aguardando a primeira leitura'
              }
            >
              {!dados ? 'lendo' : dadoFresco ? 'ao vivo' : `dado de ${horaColeta}`}
            </span>
            <span
              className="truncate font-medium text-slate-400"
              style={{ fontSize: fs(1.5, 0.7, 1.1) }}
            >
              lido há {lidoEm === null ? '—' : durCurta(idadeLeitura || 0)}
            </span>
          </div>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-[0.9vh] px-[1.2vw] pb-[1vh]">
        {/* vazio honesto: zero número é diferente de "ainda não coletamos" */}
        {dados?.vazio ? (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <div className="text-center">
              <p className="font-semibold" style={{ fontSize: fs(4.4, 1.6, 3) }}>
                Nenhuma tarefa no banco ainda
              </p>
              <p className="mt-3 text-slate-400" style={{ fontSize: fs(2.2, 0.95, 1.6) }}>
                A coleta das 03:00 alimenta esta tela. Até lá, todo número seria zero — e zero não é
                informação.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* BLOCO 1 — os cinco números */}
            {blocos?.numeros !== false && n ? (
              <Linha className="shrink-0">
                <Numero rotulo="Em aberto" valor={n.abertas} cor="#e2e8f0" />
                <Numero
                  rotulo="Fora do prazo"
                  valor={n.vencidas}
                  cor={n.vencidas > 0 ? VERMELHO : VERDE}
                  detalhe={
                    n.abertas ? `${Math.round((n.vencidas / n.abertas) * 100)}% da fila` : ''
                  }
                />
                <Numero
                  rotulo="Sem prazo"
                  valor={n.sem_prazo}
                  cor={n.sem_prazo > 0 ? AMBAR : VERDE}
                />
                <Numero
                  rotulo="Mais de 90 dias"
                  valor={n.acima90}
                  cor={n.acima90 > 0 ? VERMELHO : VERDE}
                  detalhe="pela data de criação"
                />
                <Numero
                  rotulo="Aderência ao prazo"
                  valor={n.aderencia}
                  sufixo="%"
                  cor={
                    n.aderencia === null
                      ? '#94a3b8'
                      : n.aderencia >= 80
                        ? VERDE
                        : n.aderencia >= 50
                          ? AMBAR
                          : VERMELHO
                  }
                  detalhe={n.base_aderencia ? `${n.base_aderencia} concluídas` : ''}
                />
              </Linha>
            ) : null}

            {/* BLOCO 2 e 3 — idade da fila e carga por pessoa */}
            <Linha className="min-h-0 flex-1">
              {blocos?.aging !== false ? (
                <Caixa titulo="Idade da fila">
                  <ul className="flex min-h-0 flex-1 flex-col" style={{ gap: '0.4vh' }}>
                    {(dados?.aging || []).map((f) => {
                      const maior = Math.max(1, ...(dados?.aging || []).map((x) => x.total))
                      return (
                        <li
                          key={f.faixa}
                          className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
                          style={{ gap: '0.7vw' }}
                        >
                          <span
                            className="truncate font-medium text-slate-300"
                            style={{ fontSize: fs(2, 0.85, 1.35), width: '8.5em' }}
                          >
                            {f.rotulo}
                          </span>
                          <span
                            className="shrink-0 text-right font-bold leading-none tabular-nums"
                            style={{
                              fontSize: fs(5.4, 1.5, 3.8),
                              minWidth: '2.2em',
                              color: '#e2e8f0',
                            }}
                          >
                            {f.total}
                          </span>
                          <span
                            className="h-[0.5vh] min-w-0 flex-1 overflow-hidden rounded-full bg-slate-800"
                            style={{ minHeight: '3px' }}
                          >
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${(f.total / maior) * 100}%`,
                                backgroundColor: f.faixa === '>90' ? '#7c3aed' : '#475569',
                              }}
                            />
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                  {dados?.aging_sem_idade ? (
                    <p
                      className="shrink-0 truncate text-slate-500"
                      style={{ fontSize: fs(1.35, 0.62, 1) }}
                    >
                      + {dados.aging_sem_idade} sem data de criação
                    </p>
                  ) : null}
                </Caixa>
              ) : null}

              {blocos?.carga !== false ? (
                <Caixa titulo="Carga por pessoa">
                  {dados?.carga.length ? (
                    <ul className="flex min-h-0 flex-1 flex-col" style={{ gap: '0.35vh' }}>
                      {dados.carga.map((c) => (
                        <li
                          key={c.nome}
                          className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
                          style={{ gap: '0.6vw' }}
                        >
                          <span
                            className="min-w-0 flex-1 truncate font-medium leading-none"
                            title={c.nome}
                            style={{ fontSize: fs(2.1, 0.9, 1.45) }}
                          >
                            {c.nome}
                          </span>
                          {c.vencidas > 0 ? (
                            <span
                              className="shrink-0 whitespace-nowrap rounded-md px-[0.5vw] font-bold leading-none"
                              title={`${c.vencidas} fora do prazo`}
                              style={{
                                backgroundColor: VERMELHO,
                                fontSize: fs(1.55, 0.62, 1.05),
                                paddingTop: '0.35vh',
                                paddingBottom: '0.35vh',
                              }}
                            >
                              {c.vencidas} atrasada{c.vencidas > 1 ? 's' : ''}
                            </span>
                          ) : null}
                          <span
                            className="shrink-0 text-right font-bold leading-none tabular-nums"
                            style={{ fontSize: fs(3.1, 1.15, 2.3), minWidth: '2em' }}
                          >
                            {c.abertas}
                          </span>
                        </li>
                      ))}
                      {dados.carga_restante > 0 ? (
                        <li
                          className="min-h-0 shrink-0 truncate text-slate-500"
                          style={{ fontSize: fs(1.4, 0.62, 1) }}
                        >
                          + {dados.carga_restante} pessoa(s) com menos tarefas
                        </li>
                      ) : null}
                    </ul>
                  ) : (
                    <p className="text-slate-400" style={{ fontSize: fs(2, 0.9, 1.4) }}>
                      Nenhuma tarefa atribuída.
                    </p>
                  )}
                </Caixa>
              ) : null}
            </Linha>

            {/* BLOCO 4 e 5 — série do backlog e risco */}
            <Linha className="min-h-0 flex-1">
              {blocos?.serie !== false ? (
                <Caixa titulo="Backlog ao longo do tempo">
                  <Serie itens={dados?.serie || []} />
                </Caixa>
              ) : null}

              {blocos?.risco !== false ? (
                <Caixa titulo="O que explica os números">
                  {dados?.risco.length ? (
                    <ul className="flex min-h-0 flex-1 flex-col" style={{ gap: '0.4vh' }}>
                      {dados.risco.map((r) => (
                        <li
                          key={r.texto}
                          className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
                          style={{ gap: '0.6vw' }}
                        >
                          <span
                            className="shrink-0 rounded-full"
                            style={{
                              backgroundColor: corDeTom(r.tom),
                              width: '0.9vh',
                              height: '0.9vh',
                              minWidth: '8px',
                              minHeight: '8px',
                            }}
                          />
                          <span
                            className="min-w-0 flex-1 font-medium leading-tight"
                            style={{ fontSize: fs(2.1, 0.9, 1.5) }}
                          >
                            {r.texto}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p
                      className="min-w-0 font-medium leading-tight"
                      style={{ fontSize: fs(2.1, 0.9, 1.5), color: VERDE }}
                    >
                      Sem atraso, sem prazo faltando e carga distribuída nesta coleta.
                    </p>
                  )}
                </Caixa>
              ) : null}
            </Linha>
          </>
        )}
      </main>
    </div>
  )
}

/* Número grande: é o que se lê de longe. Teto rígido de 7rem — acima disso o
   card de 5 colunas não cabe numa TV 1366 de largura. */
function Numero({
  rotulo,
  valor,
  cor,
  sufixo,
  detalhe,
}: {
  rotulo: string
  valor: number | null
  cor: string
  sufixo?: string
  detalhe?: string
}) {
  return (
    <div
      className="flex min-h-0 min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70"
      style={{ padding: '0.9vh 0.8vw' }}
    >
      <Titulo>{rotulo}</Titulo>
      <div className="flex min-w-0 items-baseline gap-1" style={{ color: cor }}>
        <span
          className="font-extrabold leading-none tabular-nums"
          style={{ fontSize: fs(7.2, 2.4, 7) }}
        >
          {valor === null ? '—' : valor.toLocaleString('pt-BR')}
        </span>
        {sufixo ? (
          <span className="font-bold" style={{ fontSize: fs(2.4, 0.9, 2.2) }}>
            {sufixo}
          </span>
        ) : null}
      </div>
      <div
        className="truncate text-slate-400"
        style={{ fontSize: fs(1.5, 0.62, 1.05), minHeight: '0.9em' }}
      >
        {detalhe || ''}
      </div>
    </div>
  )
}

/* Série sem biblioteca de gráfico: uma parede não precisa de tooltip, precisa
   de direção. A barra mais alta é o teto da janela; a última é o hoje. */
function Serie({ itens }: { itens: { data: string; abertas: number }[] }) {
  if (itens.length < 2) {
    return (
      <div className="text-slate-400" style={{ fontSize: fs(2, 0.9, 1.4) }}>
        {itens.length === 1
          ? `Primeira coleta: ${itens[0].abertas} em aberto. A tendência aparece na segunda.`
          : 'Sem série ainda: a segunda coleta liga a linha.'}
      </div>
    )
  }
  const teto = Math.max(...itens.map((i) => i.abertas), 1)
  const piso = Math.min(...itens.map((i) => i.abertas))
  const primeira = itens[0].abertas
  const ultima = itens[itens.length - 1].abertas
  const delta = ultima - primeira
  const cor = delta > 0 ? VERMELHO : delta < 0 ? VERDE : '#94a3b8'
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-end gap-[0.4vh] overflow-hidden">
      <div className="flex shrink-0 items-baseline gap-3">
        <span
          className="font-extrabold leading-none tabular-nums"
          style={{ fontSize: fs(5.4, 1.7, 3.6) }}
        >
          {ultima}
        </span>
        <span className="truncate font-semibold" style={{ fontSize: fs(2, 0.85, 1.5), color: cor }}>
          {delta === 0 ? 'estável' : delta > 0 ? `+${delta} no período` : `${delta} no período`}
        </span>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 items-end gap-1">
        {itens.map((i) => {
          const altura = ((i.abertas - piso * 0.9) / (teto - piso * 0.9 || 1)) * 100
          return (
            <div key={i.data} className="flex min-h-0 min-w-0 flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-t"
                style={{
                  height: `${Math.max(6, altura)}%`,
                  backgroundColor: i === itens[itens.length - 1] ? '#38bdf8' : '#334155',
                }}
              />
              <span
                className="w-full truncate text-center text-slate-500"
                style={{ fontSize: fs(1.2, 0.55, 0.95) }}
              >
                {i.data}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
