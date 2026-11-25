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
 * 2. ELA NÃO PODE MENTIR. TV travada e TV estável têm a mesma cara — e essa é
 *    a pior falha possível numa parede. Por isso: "atualizado há Ns" correndo,
 *    e depois de 3 ciclos sem resposta uma faixa vermelha SEM ATUALIZAR que não
 *    dá para confundir com a tela normal. Número velho com cara de novo é
 *    pior que nenhum número.
 *
 * 3. O RELÓGIO DE 30 S É setTimeout NO FIM DA RESPOSTA, NUNCA setInterval.
 *    setInterval dispara de novo com a requisição anterior ainda pendente e,
 *    numa rede ruim, empilha pedidos até o navegador travar. Aqui a próxima
 *    leitura só é agendada depois que a anterior terminou.
 *
 * O realtime entra como atalho, não como base: quando o servidor aceita a
 * inscrição (o que só acontece se houver sessão neste navegador, porque a
 * coleção exige login), a tela reage em ~1 s em vez de esperar o ciclo. Ele é
 * limitado a uma leitura por janela para não transformar uma ingestão de 900
 * linhas em 900 leituras.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { useRealtime } from '@/hooks/use-realtime'

const CICLO_MS = 30000
const RECARGA_POR_EVENTO_MS = 900
const LIMITE_FALHAS = 3
const IDADE_MAXIMA_MS = CICLO_MS * LIMITE_FALHAS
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
      className="font-semibold uppercase text-slate-400"
      style={{ fontSize: 'clamp(0.95rem, 1.15vw, 1.5rem)', letterSpacing: '0.08em' }}
    >
      {children}
    </div>
  )
}

function Caixa({
  titulo,
  children,
  className,
  tom,
}: {
  titulo: string
  children: React.ReactNode
  className?: string
  tom?: string
}) {
  return (
    <section
      className={`flex min-h-0 flex-col rounded-2xl border bg-slate-900/70 p-4 xl:p-6 ${className || ''}`}
      style={{ borderColor: tom ? corDeTom(tom) : '#1e293b' }}
    >
      <Titulo>{titulo}</Titulo>
      <div className="flex min-h-0 flex-1 flex-col justify-center">{children}</div>
    </section>
  )
}

function Instrucao({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-6 bg-slate-950 px-10 text-center">
      <div className="rounded-2xl bg-white/10 px-4 py-2 text-2xl font-bold tracking-widest text-white">
        BHC
      </div>
      <h1 className="text-4xl font-semibold text-white xl:text-5xl">{titulo}</h1>
      <p className="max-w-4xl text-xl leading-relaxed text-slate-400 xl:text-2xl">{texto}</p>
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

  // relógio de 1 s: move "atualizado há Ns" e a hora da parede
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
     neste navegador ele recusa, e aí o selo diz "relógio 30s" em vez de prometer
     atualização que não vem. Nada quebra se recusar: o ciclo cobre. */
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
  const idade = lidoEm === null ? null : agora - lidoEm
  const travada = falhas >= LIMITE_FALHAS || (idade !== null && idade > IDADE_MAXIMA_MS)
  const atualizadoEm =
    lidoEm === null ? 'aguardando a primeira leitura' : `atualizado há ${durCurta(idade || 0)}`

  return (
    <div
      className="fixed inset-0 flex flex-col overflow-hidden bg-slate-950 text-white"
      style={{ cursor: 'none' }}
    >
      {/* faixa de verdade: só aparece quando a TV está travada, e é impossível confundir */}
      {travada ? (
        <div
          className="flex shrink-0 items-center justify-between gap-6 px-6 py-3"
          style={{ backgroundColor: VERMELHO }}
        >
          <span
            className="font-extrabold uppercase"
            style={{ fontSize: 'clamp(1.6rem, 2.4vw, 2.8rem)', letterSpacing: '0.06em' }}
          >
            Sem atualizar
          </span>
          <span
            className="text-right font-semibold"
            style={{ fontSize: 'clamp(1rem, 1.4vw, 1.7rem)' }}
          >
            {falhas > 0 ? `${falhas} tentativa(s) sem resposta` : 'a leitura parou de responder'} ·
            última leitura {lidoEm ? horaMin(new Date(lidoEm).toISOString()) : 'nenhuma'}
          </span>
        </div>
      ) : null}

      {/* cabeçalho: o que é, de quando é, e se o número é confiável */}
      <header className="flex shrink-0 items-end justify-between gap-6 px-6 pb-3 pt-4">
        <div className="min-w-0">
          <div
            className="font-semibold uppercase text-slate-500"
            style={{ fontSize: 'clamp(0.8rem, 1vw, 1.2rem)', letterSpacing: '0.14em' }}
          >
            Grupo BHC · acompanhamento de projetos
          </div>
          <div
            className="mt-1 truncate font-bold"
            style={{ fontSize: 'clamp(1.6rem, 2.6vw, 3rem)' }}
          >
            {dados?.vazio
              ? 'Aguardando a primeira coleta'
              : n
                ? `${n.abertas} tarefas em aberto`
                : 'Lendo o painel…'}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div
            className="font-bold tabular-nums"
            style={{ fontSize: 'clamp(1.6rem, 2.6vw, 3rem)' }}
          >
            {new Date(agora).toLocaleTimeString('pt-BR', { timeZone: TZ })}
          </div>
          <div
            className="font-medium text-slate-400"
            style={{ fontSize: 'clamp(0.85rem, 1.1vw, 1.35rem)' }}
          >
            coleta de {horaMin(dados?.coletado_em)} · {atualizadoEm}
            {/* "ao vivo" só enquanto houver leitura recente. Selo de tempo real
                numa tela que parou de ler é a mesma mentira da TV travada com
                cara de estável — e o selo é o primeiro lugar onde ela apareceria. */}
            {aoVivo && !travada ? ' · ao vivo' : ''}
          </div>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-3 px-6 pb-5">
        {/* vazio honesto: zero número é diferente de "ainda não coletamos" */}
        {dados?.vazio ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="text-center">
              <p className="font-semibold" style={{ fontSize: 'clamp(1.8rem, 3vw, 3.4rem)' }}>
                Nenhuma tarefa no banco ainda
              </p>
              <p className="mt-3 text-slate-400" style={{ fontSize: 'clamp(1rem, 1.4vw, 1.8rem)' }}>
                A coleta das 03:00 alimenta esta tela. Até lá, todo número seria zero — e zero não é
                informação.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* BLOCO 1 — os cinco números */}
            {blocos?.numeros !== false && n ? (
              <div
                className="grid shrink-0 grid-cols-2 gap-3 xl:grid-cols-5"
                style={{ minHeight: '0' }}
              >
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
              </div>
            ) : null}

            {/* BLOCO 2 e 3 — aging por faixa e carga por pessoa */}
            <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-2">
              {blocos?.aging !== false ? (
                <Caixa titulo="Idade da fila">
                  <ul className="flex flex-col gap-3">
                    {dados?.aging.map((f) => {
                      const maior = Math.max(1, ...(dados?.aging || []).map((x) => x.total))
                      return (
                        <li key={f.faixa} className="flex items-center gap-4">
                          <span
                            className="w-[9.5rem] shrink-0 font-medium text-slate-300"
                            style={{ fontSize: 'clamp(0.95rem, 1.15vw, 1.5rem)' }}
                          >
                            {f.rotulo}
                          </span>
                          <span
                            className="shrink-0 text-right font-bold tabular-nums"
                            style={{
                              fontSize: 'clamp(2.2rem, 3.2vw, 4.2rem)',
                              minWidth: '4.5rem',
                              color: f.faixa === 'sem_prazo' && f.total > 0 ? AMBAR : '#e2e8f0',
                            }}
                          >
                            {f.total}
                          </span>
                          <span className="h-3 flex-1 overflow-hidden rounded-full bg-slate-800">
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${(f.total / maior) * 100}%`,
                                backgroundColor:
                                  f.faixa === 'sem_prazo'
                                    ? AMBAR
                                    : f.faixa === '>90'
                                      ? '#7c3aed'
                                      : '#475569',
                              }}
                            />
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </Caixa>
              ) : null}

              {blocos?.carga !== false ? (
                <Caixa titulo="Carga por pessoa">
                  {dados?.carga.length ? (
                    <ul className="flex flex-col gap-2">
                      {dados.carga.map((c) => (
                        <li key={c.nome} className="flex items-center gap-3">
                          <span
                            className="min-w-0 flex-1 truncate font-medium"
                            style={{ fontSize: 'clamp(1rem, 1.3vw, 1.7rem)' }}
                          >
                            {c.nome}
                          </span>
                          {c.vencidas > 0 ? (
                            <span
                              className="shrink-0 rounded-md px-2 font-semibold"
                              style={{
                                backgroundColor: VERMELHO,
                                fontSize: 'clamp(0.85rem, 1vw, 1.3rem)',
                              }}
                            >
                              {c.vencidas} atrasada{c.vencidas > 1 ? 's' : ''}
                            </span>
                          ) : null}
                          <span
                            className="w-[4.5rem] shrink-0 text-right font-bold tabular-nums"
                            style={{ fontSize: 'clamp(1.7rem, 2.4vw, 3.2rem)' }}
                          >
                            {c.abertas}
                          </span>
                        </li>
                      ))}
                      {dados.carga_restante > 0 ? (
                        <li
                          className="text-slate-400"
                          style={{ fontSize: 'clamp(0.85rem, 1vw, 1.3rem)' }}
                        >
                          + {dados.carga_restante} pessoa(s) com menos tarefas
                        </li>
                      ) : null}
                    </ul>
                  ) : (
                    <p
                      className="text-slate-400"
                      style={{ fontSize: 'clamp(1rem, 1.4vw, 1.7rem)' }}
                    >
                      Nenhuma tarefa atribuída.
                    </p>
                  )}
                </Caixa>
              ) : null}
            </div>

            {/* BLOCO 4 e 5 — série do backlog e risco */}
            <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-2">
              {blocos?.serie !== false ? (
                <Caixa titulo="Backlog ao longo do tempo">
                  <Serie itens={dados?.serie || []} />
                </Caixa>
              ) : null}

              {blocos?.risco !== false ? (
                <Caixa titulo="O que explica os números">
                  {dados?.risco.length ? (
                    <ul className="flex flex-col gap-2">
                      {dados.risco.map((r) => (
                        <li key={r.texto} className="flex items-center gap-3">
                          <span
                            className="h-4 w-4 shrink-0 rounded-full"
                            style={{ backgroundColor: corDeTom(r.tom) }}
                          />
                          <span
                            className="font-medium"
                            style={{ fontSize: 'clamp(1.05rem, 1.45vw, 1.9rem)' }}
                          >
                            {r.texto}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p
                      className="font-medium"
                      style={{ fontSize: 'clamp(1.1rem, 1.4vw, 1.8rem)', color: VERDE }}
                    >
                      Sem atraso, sem prazo faltando e carga distribuída nesta coleta.
                    </p>
                  )}
                </Caixa>
              ) : null}
            </div>
          </>
        )}
      </main>
    </div>
  )
}

/* Número grande: é o que se lê de longe. Nunca abaixo de 4rem, por decisão. */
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
    <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3">
      <Titulo>{rotulo}</Titulo>
      <div className="mt-1 flex items-baseline gap-1" style={{ color: cor }}>
        <span
          className="font-extrabold leading-none tabular-nums"
          style={{ fontSize: 'clamp(4rem, 6vw, 7.5rem)' }}
        >
          {valor === null ? '—' : valor.toLocaleString('pt-BR')}
        </span>
        {sufixo ? (
          <span className="font-bold" style={{ fontSize: 'clamp(1.5rem, 2vw, 2.6rem)' }}>
            {sufixo}
          </span>
        ) : null}
      </div>
      {detalhe ? (
        <div className="mt-1 text-slate-400" style={{ fontSize: 'clamp(0.85rem, 1vw, 1.3rem)' }}>
          {detalhe}
        </div>
      ) : null}
    </div>
  )
}

/* Série sem biblioteca de gráfico: uma parede não precisa de tooltip, precisa
   de direção. A barra mais alta é o teto da janela; a última é o hoje. */
function Serie({ itens }: { itens: { data: string; abertas: number }[] }) {
  if (itens.length < 2) {
    return (
      <div className="text-slate-400" style={{ fontSize: 'clamp(1rem, 1.4vw, 1.7rem)' }}>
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
    <div className="flex min-h-0 flex-1 flex-col justify-end gap-2">
      <div className="flex items-baseline gap-3">
        <span
          className="font-extrabold tabular-nums"
          style={{ fontSize: 'clamp(2.6rem, 4vw, 5rem)' }}
        >
          {ultima}
        </span>
        <span
          className="font-semibold"
          style={{ fontSize: 'clamp(1.1rem, 1.5vw, 2rem)', color: cor }}
        >
          {delta === 0 ? 'estável' : delta > 0 ? `+${delta} no período` : `${delta} no período`}
        </span>
      </div>
      <div className="flex h-[38%] min-h-[4rem] items-end gap-1">
        {itens.map((i) => {
          const altura = ((i.abertas - piso * 0.9) / (teto - piso * 0.9 || 1)) * 100
          return (
            <div key={i.data} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-t"
                style={{
                  height: `${Math.max(6, altura)}%`,
                  backgroundColor: i === itens[itens.length - 1] ? '#38bdf8' : '#334155',
                }}
              />
              <span
                className="truncate text-slate-500"
                style={{ fontSize: 'clamp(0.6rem, 0.8vw, 1rem)' }}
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
