/* MODO TV — gestão à vista, para uma televisão na parede. CARROSSEL desde 25/11/2026.
 *
 * ESTRUTURA: o slide 1 é a visão geral (a tela que já estava provada, sem
 * mudança de conteúdo) e os slides 2..N são uma visão POR PROJETO, lida de
 * bhc_projetos — nunca de uma lista fixa aqui no código. Projeto novo entra no
 * rodízio sozinho; projeto desativado sai.
 *
 * QUATRO DECISÕES QUE DEFINEM ESTA TELA:
 *
 * 1. ELA NÃO DIGITA SENHA. O endereço carrega uma chave só-leitura (?k=...),
 *    que a rota /backend/v1/bhc-tv valida no servidor. A tela nunca vê dado
 *    bruto: a rota devolve SÓ AGREGADO — não existe título de tarefa aqui,
 *    porque título de tarefa no Bitrix do cliente carrega nome de paciente.
 *    O slide de projeto só mostra nome de projeto, nome de responsável e
 *    número. Com a chave errada ou ausente, aparece uma instrução calma,
 *    nunca um erro técnico numa parede.
 *
 * 2. ELA NÃO PODE MENTIR. O selo de frescor vem da IDADE DO DADO (coletado_em),
 *    não de "a tela está lendo": até 40 min o braço diz "ao vivo"; passou
 *    disso, âmbar "dado de HH:MM". E cada slide tem o SEU relógio de falha:
 *    um projeto cuja leitura falhou 3 ciclos mostra a faixa vermelha SEM
 *    ATUALIZAR com o número anterior — e o rodízio CONTINUA nos outros. Tela
 *    em branco num corredor é indistinguível de TV desligada, e é exatamente o
 *    que esta tela não faz: troca de slide sem recarregar a página, e falha de
 *    um slide nunca apaga o que já estava legível.
 *
 * 3. O RODÍZIO NÃO RECARREGA. A troca de slide é estado de React no mesmo DOM:
 *    sem navegação, sem F5, sem history. Recarregar a página numa TV sem
 *    teclado é o caminho mais curto para uma tela preta.
 *
 * 4. O RELÓGIO DE 30 S É setTimeout NO FIM DA RESPOSTA, NUNCA setInterval.
 *    setInterval dispara de novo com a requisição anterior ainda pendente e,
 *    numa rede ruim, empilha pedidos até o navegador travar. O rodízio de
 *    slides segue a mesma regra (setTimeout encadeado, um por vez).
 *
 * LEITURA POR SLIDE: cada ciclo pede o consolidado e, em paralelo, um pedido
 * por projeto (?grupo=<gid>) com a MESMA estrutura de resposta. A conta é feita
 * no servidor e a tela só desenha — é o que garante que o slide do projeto bata
 * com /projetos/331, em vez de existirem duas definições de "vencida".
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
import { Children, useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
/* Retomada do rodízio depois de alguém mexer no teclado. É a rede de proteção
   contra a TV ficar parada num slide porque um visitante apertou a seta: sem
   isso, a parede congela e ninguém percebe que congelou. */
const RETOMADA_MS = 60000
const SEGUNDOS_PADRAO = 20
const SEGUNDOS_MINIMO = 10
const TZ = 'America/Sao_Paulo'

type Bloco = 'numeros' | 'aging' | 'carga' | 'serie' | 'risco'

type Numeros = {
  abertas: number
  vencidas: number
  sem_prazo: number
  acima90: number
  em_dia: number
  aderencia: number | null
  base_aderencia: number
}

type Agregados = {
  ok: boolean
  gerado_em: string
  coletado_em: string | null
  grupo: number | null
  projeto_nome: string
  segundos_slide: number
  blocos: Record<Bloco, boolean>
  projetos: { group_id: number; nome: string; abertas: number; vencidas: number; acima90: number }[]
  numeros: Numeros
  aging: { faixa: string; rotulo: string; total: number; tom: string }[]
  aging_sem_idade?: number
  carga: { nome: string; abertas: number; vencidas: number }[]
  carga_restante: number
  concentracao_pct: number | null
  serie: { data: string; abertas: number }[]
  risco: { texto: string; tom: string }[]
  vazio: boolean
  total_recorte: number
}

/* Um slide guarda o próprio estado: se o pedido dele falhar, ele continua
   desenhando o dado anterior com a idade dele ao lado — em vez de sumir da
   tela e deixar a parede preta. */
type EstadoSlide = { dados: Agregados | null; lidoEm: number | null; falhas: number }

type Slide =
  | { tipo: 'geral'; chave: 'g' }
  | { tipo: 'projeto'; chave: string; gid: number; nome: string }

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

  /* Estado POR SLIDE. A chave 'g' é o consolidado; 'p<gid>' é um projeto.
     Guardar junto (e não num estado só) é o que permite a um projeto falhar
     sem contaminar o slide seguinte. */
  const [porSlide, setPorSlide] = useState<Record<string, EstadoSlide>>({})
  const [motivoChave, setMotivoChave] = useState<'ok' | 'invalida' | 'servidor'>('ok')
  const [aoVivo, setAoVivo] = useState(false)
  const [agora, setAgora] = useState(Date.now())
  const [indice, setIndice] = useState(0)
  const [pausa, setPausa] = useState<'nenhuma' | 'manual' | 'explicita'>('nenhuma')

  const vivo = useRef(true)
  const timer = useRef<number | null>(null)
  const lendo = useRef(false)
  const pendente = useRef(false)
  const pausaRef = useRef<'nenhuma' | 'manual' | 'explicita'>('nenhuma')
  pausaRef.current = pausa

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

  const gravar = useCallback((alvo: string, dados: Agregados) => {
    setPorSlide((atual) => ({
      ...atual,
      [alvo]: { dados, lidoEm: Date.now(), falhas: 0 },
    }))
  }, [])

  /* Falha de um slide NÃO apaga o que estava na tela: incrementa o contador e
     mantém o dado e a hora da última leitura boa. Depois de LIMITE_FALHAS o
     slide mostra a faixa vermelha, e o rodízio continua. */
  const falhar = useCallback((alvo: string) => {
    setPorSlide((atual) => {
      const antes = atual[alvo]
      return {
        ...atual,
        [alvo]: {
          dados: antes?.dados ?? null,
          lidoEm: antes?.lidoEm ?? null,
          falhas: (antes?.falhas ?? 0) + 1,
        },
      }
    })
  }, [])

  const ciclo = useCallback(async () => {
    if (!chaveEfetiva || parar.current) return
    if (lendo.current) {
      pendente.current = true
      return
    }
    lendo.current = true
    const q = `k=${encodeURIComponent(chaveEfetiva)}`
    let espera = CICLO_MS
    try {
      // 1) consolidado — dele sai a lista de projetos do rodízio
      const geral = (await pb.send(`/backend/v1/bhc-tv?${q}`, { method: 'GET' })) as Agregados
      if (!vivo.current) return
      gravar('g', geral)

      // 2) um pedido por projeto, EM PARALELO. allSettled: um projeto fora do
      //    ar não pode derrubar os outros slides do rodízio.
      const grupos = (geral?.projetos || [])
        .map((p) => Number(p?.group_id))
        .filter((n) => Number.isFinite(n))
      if (grupos.length) {
        const respostas = await Promise.allSettled(
          grupos.map((g) => pb.send(`/backend/v1/bhc-tv?${q}&grupo=${g}`, { method: 'GET' })),
        )
        if (!vivo.current) return
        respostas.forEach((r, i) => {
          const g = grupos[i]
          if (r.status === 'fulfilled') gravar(`p${g}`, r.value as Agregados)
          else falhar(`p${g}`)
        })
      }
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
      // o consolidado falhou: é ele que comanda o relógio de frescor da TV
      falhar('g')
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
  }, [chaveEfetiva, agendar, gravar, falhar])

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

  const geral = porSlide['g']?.dados ?? null

  /* ---- lista de slides: 1 geral + 1 por projeto ativo, vinda do servidor ---- */
  const projetos = geral?.projetos
  const slides: Slide[] = useMemo(() => {
    const base: Slide[] = [{ tipo: 'geral', chave: 'g' }]
    for (const p of projetos || []) {
      base.push({ tipo: 'projeto', chave: `p${p.group_id}`, gid: p.group_id, nome: p.nome })
    }
    return base
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(projetos || [])])

  // se um projeto sair da lista, o índice atual não pode apontar para o vazio
  useEffect(() => {
    if (indice > slides.length - 1) setIndice(0)
  }, [slides.length, indice])

  const atual = slides[Math.min(indice, slides.length - 1)]
  const estado = porSlide[atual?.chave || 'g'] || { dados: null, lidoEm: null, falhas: 0 }
  const dados = estado.dados
  const lidoEm = estado.lidoEm
  const falhas = estado.falhas

  /* ---- teclado: setas, PageUp/PageDown, espaço ---- */
  const retomada = useRef<number | null>(null)
  const limparRetomada = () => {
    if (retomada.current) window.clearTimeout(retomada.current)
    retomada.current = null
  }
  const irPara = useCallback((novo: number, total: number) => {
    if (total <= 0) return
    setIndice(((novo % total) + total) % total)
  }, [])

  useEffect(() => {
    function aoTeclar(ev: KeyboardEvent) {
      const total = slides.length
      if (ev.key === 'ArrowRight' || ev.key === 'PageDown') {
        ev.preventDefault()
        irPara(indice + 1, total)
        setPausa('manual')
        limparRetomada()
        retomada.current = window.setTimeout(() => setPausa('nenhuma'), RETOMADA_MS)
      } else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') {
        ev.preventDefault()
        irPara(indice - 1, total)
        setPausa('manual')
        limparRetomada()
        retomada.current = window.setTimeout(() => setPausa('nenhuma'), RETOMADA_MS)
      } else if (ev.key === ' ' || ev.key === 'Spacebar') {
        /* Espaço é pausa/retomada EXPLÍCITA e vale nos dois estados de pausa:
           apertar espaço com a TV parada por navegação manual RETOMA. Antes
           esta linha trocava 'manual' por 'explicita' e a tela continuava
           parada — quem apertava espaço uma vez depois de uma seta precisava
           apertar duas. Só o estado 'nenhuma' (rodando) vai para pausado; pausa
           por qualquer motivo volta para 'nenhuma'. Também cancela a retomada
           automática, para a TV não retomar por cima de quem pausou de propósito. */
        ev.preventDefault()
        limparRetomada()
        setPausa((p) => (p === 'nenhuma' ? 'explicita' : 'nenhuma'))
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [indice, slides.length, irPara])

  useEffect(() => () => limparRetomada(), [])

  /* ---- rodízio ---- */
  const segundos = Math.max(
    SEGUNDOS_MINIMO,
    Number(dados?.segundos_slide || geral?.segundos_slide || SEGUNDOS_PADRAO) || SEGUNDOS_PADRAO,
  )
  useEffect(() => {
    if (pausa !== 'nenhuma') return
    if (slides.length < 2) return
    const t = window.setTimeout(() => setIndice((i) => (i + 1) % slides.length), segundos * 1000)
    return () => window.clearTimeout(t)
    // depende do ÍNDICE de propósito: cada troca (automática ou manual) reinicia
    // a contagem, e a chegada de dado novo NÃO reinicia — dado novo não é slide novo.
  }, [indice, pausa, segundos, slides.length])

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
  const blocos = dados?.blocos || geral?.blocos
  const idadeLeitura = lidoEm === null ? null : agora - lidoEm
  const travada =
    falhas >= LIMITE_FALHAS || (idadeLeitura !== null && idadeLeitura > IDADE_MAXIMA_MS)
  const idadeDado = dados?.coletado_em ? agora - (msUtc(dados.coletado_em) ?? agora) : null
  const dadoFresco = idadeDado !== null && idadeDado < FRESCO_MS
  const horaColeta = horaMin(dados?.coletado_em)
  const ehGeral = atual?.tipo !== 'projeto'
  const semTarefasNoRecorte = !!dados && !dados.vazio && (dados.total_recorte ?? 0) === 0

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
            {ehGeral
              ? 'Grupo BHC · visão geral'
              : `Grupo BHC · projeto ${(atual as { gid?: number })?.gid ?? ''}`}
          </div>
          <div className="mt-[0.3vh] flex min-w-0 items-baseline gap-[0.8vw]">
            <div className="min-w-0 truncate font-bold" style={{ fontSize: fs(3.4, 1.3, 2.4) }}>
              {!dados
                ? 'Lendo o painel…'
                : dados.vazio
                  ? 'Aguardando a primeira coleta'
                  : ehGeral
                    ? `${n?.abertas ?? 0} tarefas em aberto`
                    : atual?.tipo === 'projeto'
                      ? atual.nome
                      : ''}
            </div>
            {dados && !dados.vazio && !ehGeral ? (
              <div
                className="shrink-0 font-semibold text-slate-300"
                style={{ fontSize: fs(2.2, 0.9, 1.5) }}
              >
                {n?.abertas ?? 0} em aberto
              </div>
            ) : null}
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
                color: travada ? '#ffffff' : '#0b1220',
                /* Trava vence frescor: um slide que parou de ler não pode usar o
                   braço verde \"ao vivo\" junto com a faixa vermelha em cima.
                   Antes desta correção a tela dizia AO VIVO e SEM ATUALIZAR ao
                   mesmo tempo — duas verdades opostas, e a parede acredita na
                   verde. Medido em 25/11 derrubando o fetch do grupo 331. */
                backgroundColor: travada
                  ? VERMELHO
                  : !dados
                    ? '#94a3b8'
                    : dadoFresco
                      ? VERDE
                      : AMBAR,
              }}
              title={
                travada
                  ? 'Esta tela parou de ler: o número é o último que chegou'
                  : dados
                    ? `Última coleta do Bitrix: ${horaColeta} (${durCurta(idadeDado || 0)} atrás) · leitura desta tela: ${durCurta(idadeLeitura || 0)} atrás`
                    : 'Aguardando a primeira leitura'
              }
            >
              {travada
                ? 'sem atualizar'
                : !dados
                  ? 'lendo'
                  : dadoFresco
                    ? 'ao vivo'
                    : `dado de ${horaColeta}`}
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

      {/* pb extra: o selo fixo "Criado com o Skip" ocupa o canto inferior direito
          (medido: 36 px de altura). A faixa dele fica reservada em vez de
          escondida — atribuição da plataforma não se apaga, e conteúdo embaixo
          de selo é exatamente o tipo de sobreposição que este layout não pode
          ter. Em 1366x768 ele encostava 2 px na última linha do card de risco. */}
      <main
        className="flex min-h-0 flex-1 flex-col gap-[0.9vh] px-[1.2vw]"
        style={{ paddingBottom: 'calc(1vh + 2.6rem)' }}
      >
        {!dados ? (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            {/* Sem número nenhum E com falhas: a tela não pode dizer "lendo…"
                para sempre, isso é a mentira por omissão. Diz o que aconteceu e
                que o rodízio segue — os outros slides continuam legíveis. */}
            <div className="text-center">
              <p className="font-semibold text-slate-300" style={{ fontSize: fs(3.4, 1.3, 2.4) }}>
                {falhas > 0
                  ? `Não consegui ler ${ehGeral ? 'a visão geral' : 'este projeto'}`
                  : 'Lendo o painel…'}
              </p>
              {falhas > 0 ? (
                <p className="mt-2 text-slate-400" style={{ fontSize: fs(2, 0.9, 1.4) }}>
                  {falhas} tentativa(s) sem resposta · a TV segue para os outros slides e volta a
                  tentar em até 30 segundos
                </p>
              ) : null}
            </div>
          </div>
        ) : dados.vazio ? (
          /* vazio honesto: zero número é diferente de "ainda não coletamos" */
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
        ) : semTarefasNoRecorte ? (
          /* projeto sem tarefa não é base vazia: a coleta rodou, o projeto é que está limpo */
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <div className="text-center">
              <p className="font-semibold" style={{ fontSize: fs(4.4, 1.6, 3) }}>
                Nenhuma tarefa neste projeto
              </p>
              <p className="mt-3 text-slate-400" style={{ fontSize: fs(2.2, 0.95, 1.6) }}>
                A base do Grupo BHC tem {geral?.numeros.abertas ?? 0} tarefas em aberto — nenhuma
                delas é deste grupo.
              </p>
            </div>
          </div>
        ) : (
          <Visao dados={dados} blocos={blocos} />
        )}
      </main>

      {/* Indicador de slides: discreto, no rodapé, e sem tirar altura do conteúdo
          (é absoluto na faixa que o pb da main já reservou). Some quando existe
          um slide só — um indicador de 1/1 não informa nada. */}
      {slides.length > 1 ? (
        <footer
          className="pointer-events-none absolute inset-x-0 flex items-center justify-center gap-[0.6vw]"
          style={{ bottom: '0.9vh' }}
        >
          {slides.map((s, i) => (
            <span
              key={s.chave}
              title={s.tipo === 'projeto' ? s.nome : 'visão geral'}
              className="rounded-full"
              style={{
                width: i === indice ? '1.5vh' : '0.8vh',
                height: '0.8vh',
                minWidth: i === indice ? '10px' : '6px',
                minHeight: '6px',
                backgroundColor: i === indice ? '#e2e8f0' : '#334155',
              }}
            />
          ))}
          <span
            className="ml-[0.6vw] font-semibold uppercase text-slate-500"
            style={{ fontSize: fs(1.3, 0.6, 0.95), letterSpacing: '0.1em' }}
          >
            {/* "espaço retoma" vale nos dois tipos de pausa: pausa explícita e
                pausa por navegação manual (que retoma sozinha em 60 s). Dizer
                só "pausado" deixaria o operador da TV sem saber como voltar. */}
            {pausa === 'nenhuma'
              ? `${indice + 1}/${slides.length}`
              : `${indice + 1}/${slides.length} · pausado (espaço retoma)`}
          </span>
        </footer>
      ) : null}
    </div>
  )
}

/* Corpo do slide. O MESMO componente desenha a visão geral e a visão de
   projeto: mesmos componentes provados, mesma régua de espaço. O que muda é
   só o recorte dos dados, que já vem calculado do servidor.

   tv_blocos vale para TODOS os slides: bloco desligado não aparece em nenhum.
   Se todos os cinco estiverem desligados a tela não fica preta — a rota recusa
   salvar nesse estado —, mas blocos de sobra são distribuídos pelo grid, sem
   espaços vazios fixos. */
function Visao({ dados, blocos }: { dados: Agregados; blocos?: Record<Bloco, boolean> }) {
  const n = dados.numeros
  const ligado = (b: Bloco) => blocos?.[b] !== false
  return (
    <>
      {/* BLOCO 1 — os cinco números */}
      {ligado('numeros') ? (
        <Linha className="shrink-0">
          <Numero rotulo="Em aberto" valor={n.abertas} cor="#e2e8f0" />
          <Numero
            rotulo="Fora do prazo"
            valor={n.vencidas}
            cor={n.vencidas > 0 ? VERMELHO : VERDE}
            detalhe={n.abertas ? `${Math.round((n.vencidas / n.abertas) * 100)}% da fila` : ''}
          />
          <Numero rotulo="Sem prazo" valor={n.sem_prazo} cor={n.sem_prazo > 0 ? AMBAR : VERDE} />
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
        {ligado('aging') ? (
          <Caixa titulo="Idade da fila">
            <ul className="flex min-h-0 flex-1 flex-col" style={{ gap: '0.4vh' }}>
              {(dados.aging || []).map((f) => {
                const maior = Math.max(1, ...(dados.aging || []).map((x) => x.total))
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
            {dados.aging_sem_idade ? (
              <p
                className="shrink-0 truncate text-slate-500"
                style={{ fontSize: fs(1.35, 0.62, 1) }}
              >
                + {dados.aging_sem_idade} sem data de criação
              </p>
            ) : null}
          </Caixa>
        ) : null}

        {ligado('carga') ? (
          <Caixa titulo="Carga por pessoa">
            {dados.carga.length ? (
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
        {ligado('serie') ? (
          <Caixa titulo="Backlog ao longo do tempo">
            <Serie itens={dados.serie || []} />
          </Caixa>
        ) : null}

        {ligado('risco') ? (
          <Caixa titulo="O que explica os números">
            {dados.risco.length ? (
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
