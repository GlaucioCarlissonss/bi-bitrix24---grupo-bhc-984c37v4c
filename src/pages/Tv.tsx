/* MODO TV — gestão à vista, UM PAINEL POR LINK.
 *
 * Quem define o que a TV mostra é o PAINEL do endereço (?k=<token>), não esta
 * tela: o servidor responde o manifesto (visão geral + um slide por projeto
 * marcado) e cada slide é um pedido próprio (&slide=geral|<gid>). A conta é
 * feita no servidor, em SQL, e o navegador recebe SÓ agregado — com 3.585
 * abertas, carregar linha aqui seria inviável e seria dado pessoal na parede
 * (título de tarefa no Bitrix do cliente carrega nome de paciente).
 *
 * REGRAS QUE NÃO PODEM SER AFROUXADAS:
 *  - não digita senha: a chave do painel no endereço é a autorização;
 *  - não mente: o selo fala da IDADE DA COLETA (40 min = ao vivo), e a faixa
 *    vermelha aparece quando ESTE slide falhou 3 ciclos — o número anterior
 *    continua na tela e o rodízio segue nos outros slides;
 *  - o relógio é setTimeout no fim da resposta, nunca setInterval (setInterval
 *    empilha pedido em rede ruim e trava a TV);
 *  - a troca de slide é estado de React, sem navegação e sem F5;
 *  - layout: raiz fixed + overflow-hidden, todo card min-h-0/min-w-0/overflow-
 *    hidden, tipografia presa à ALTURA (vh). Medido em 25/11 com
 *    scripts/medir_tv.py: scrollHeight == innerHeight em 1920x1080, 1366x768 e
 *    2550x1036.
 */
import { Children, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { useRealtime } from '@/hooks/use-realtime'

const CICLO_MS = 30000
const RECARGA_POR_EVENTO_MS = 900
const LIMITE_FALHAS = 3
const IDADE_MAXIMA_MS = CICLO_MS * LIMITE_FALHAS
const FRESCO_MS = 40 * 60 * 1000
/* acima disto o dado não é só "não fresco": é PARADO, e a TV avisa por escrito.
   Uma hora porque o painel roda de dia: duas sincronizações perdidas seguidas. */
const PARADO_MS = 60 * 60 * 1000
const RETOMADA_MS = 60000
const SEGUNDOS_PADRAO = 60
/* Piso de SEGURANÇA desta tela, não o piso de produto: 30 s é a regra de quem
   SALVA o painel (servidor, tarefa de 25/11). A parede que já está ligada com
   20 s não pode acelerar sozinha só porque esta tela foi publicada — o valor
   que veio do servidor é respeitado. Aqui o 5 s só evita rodízio instantâneo
   com dado corrompido. */
const SEGUNDOS_MINIMO = 5
const TZ = 'America/Sao_Paulo'

type Bloco = 'numeros' | 'aging' | 'carga' | 'serie' | 'risco'
/* TEMPLATES DE VISUAL (26/11/2026): cada projeto marcado no painel pode ter 1+
 * templates e cada template é um slide. O slide diz qual é o seu; a tela só
 * desenha o que veio pronto do servidor — nada de recalcular aqui, senão a
 * parede de um projeto passa a discordar da de outro.
 */
type Template = 'resumo' | 'gantt' | 'kanban_prazo' | 'kanban_basico' | 'grafico' | 'lista_escada'
type ItemTarefa = {
  id: number
  titulo: string
  resp: string
  prazo?: string
  criada?: string
  atraso_dias: number | null
  fila_dias?: number | null
}
type Gantt = {
  itens: {
    id: number
    titulo: string
    inicio: string
    fim: string
    inicio_ms: number
    fim_ms: number
    atraso_dias: number | null
    vencida: boolean
    resp: string
  }[]
  com_prazo: number
  sem_prazo: number
  restantes: number
  janela_de: number | null
  janela_ate: number | null
}
type Kanban = {
  colunas: {
    chave: string
    rotulo: string
    total: number
    itens: ItemTarefa[]
    restantes: number
    nota?: string
  }[]
  sem_prazo?: number
  outros_status?: number
  total: number
}
type Grafico = {
  status: { rotulo: string; total: number }[]
  responsaveis: { nome: string; total: number; vencidas: number }[]
  responsaveis_restantes: number
  total: number
}
type Lista = { itens: ItemTarefa[]; total: number; restantes: number }
type Numeros = {
  abertas: number
  vencidas: number
  sem_prazo: number
  acima90: number
  em_dia: number
  aderencia: number | null
  base_aderencia: number
}
type Manifesto = {
  ok: boolean
  painel: { id: string; nome: string; titulo?: string; slug: string }
  segundos_slide: number
  blocos: Record<Bloco, boolean>
  coletado_em: string | null
  tela_privada?: boolean
  slides: {
    chave: string
    tipo: 'geral' | 'projeto'
    template?: Template
    template_nome?: string
    nome: string
    gid: number | null
  }[]
  vazio: boolean
}
type Agregados = {
  ok: boolean
  painel: { id: string; nome: string; titulo?: string; slug: string }
  coletado_em: string | null
  slide: string
  slide_nome: string
  slide_tipo: 'geral' | 'projeto'
  segundos_slide: number
  blocos: Record<Bloco, boolean>
  grupos: number[]
  de_cache?: boolean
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
  /* template do slide + o payload DELE. Só um vem preenchido, mas os tipos
     ficam todos opcionais: assim a tela não quebra se o servidor mandar
     outro template no lugar. */
  template?: Template
  template_nome?: string
  gantt?: Gantt
  kanban?: Kanban
  grafico?: Grafico
  lista?: Lista
  fechadas_7d?: number
}
type EstadoSlide = { dados: Agregados | null; lidoEm: number | null; falhas: number }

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
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}
function fs(vh: number, minRem: number, maxRem: number): string {
  return `clamp(${minRem}rem, ${vh}vh, ${maxRem}rem)`
}
/* TÍTULO DO PAINEL: "cabe inteiro na TV" é requisito, então a fonte cede
   espaço em vez de o texto ser cortado. Até 18 caracteres o título fica MAIOR
   que o cabeçalho antigo; a partir daí ele desce por degraus, e o menor degrau
   ainda é maior que a linha pequena de antes. Nada de `truncate` no título: o
   texto quebra em duas linhas se precisar, nunca vira "Painel da pare…". */
function tamanhoTitulo(texto: string): string {
  const n = (texto || '').length
  if (n <= 18) return fs(4.4, 1.6, 3)
  if (n <= 28) return fs(3.9, 1.45, 2.6)
  if (n <= 40) return fs(3.3, 1.3, 2.2)
  if (n <= 52) return fs(2.9, 1.15, 1.9)
  return fs(2.5, 1.05, 1.7)
}
/* "0:42" — contagem para a próxima leitura. Zero é "lendo agora": não inventa
   número negativo nem some com o contador quando ele chega em zero. */
function contarParaBaixo(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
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
      style={{ borderColor: tom ? corDeTom(tom) : '#1e293b', padding: '1.1vh 0.9vw' }}
    >
      <Titulo>{titulo}</Titulo>
      <div className="mt-[0.6vh] flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {children}
      </div>
    </section>
  )
}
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
function Instrucao({
  titulo,
  texto,
  detalhe,
}: {
  titulo: string
  texto: string
  detalhe?: string
}) {
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-6 overflow-hidden bg-slate-950 px-10 text-center">
      <div className="rounded-2xl bg-white/10 px-4 py-2 text-2xl font-bold tracking-widest text-white">
        BHC
      </div>
      <h1 className="text-3xl font-semibold text-white xl:text-4xl">{titulo}</h1>
      <p className="max-w-4xl text-lg leading-relaxed text-slate-400 xl:text-xl">{texto}</p>
      {detalhe ? <p className="text-sm text-slate-500">{detalhe}</p> : null}
    </div>
  )
}

export default function Tv() {
  const [params] = useSearchParams()
  const chave = (params.get('k') || '').trim()
  const [porSlide, setPorSlide] = useState<Record<string, EstadoSlide>>({})
  const [manifesto, setManifesto] = useState<Manifesto | null>(null)
  const [motivoChave, setMotivoChave] = useState<'ok' | 'invalida' | 'servidor' | 'inativo'>('ok')
  const [motivoTexto, setMotivoTexto] = useState('')
  const [aoVivo, setAoVivo] = useState(false)
  const [agora, setAgora] = useState(Date.now())
  /* Quando a PRÓXIMA leitura está marcada. O cabeçalho conta para trás a partir
     daqui: contador que só soma "há Ns" não diz quando o dado vai chegar. */
  const [proximaEm, setProximaEm] = useState<number | null>(null)
  const [indice, setIndice] = useState(0)
  const [pausa, setPausa] = useState<'nenhuma' | 'manual' | 'explicita'>('nenhuma')

  const vivo = useRef(true)
  const timer = useRef<number | null>(null)
  const lendo = useRef(false)
  const pendente = useRef(false)

  /* A chave fica também no armazenamento da TV: se o navegador da televisão
     reabrir no endereço base (sem ?k=), ela continua funcionando. Não expõe
     nada novo — a chave já está na barra do endereço e só devolve agregado. */
  const CHAVE_LOCAL = 'bhc.tv.chave'
  const chaveEfetiva =
    chave || (typeof localStorage !== 'undefined' ? localStorage.getItem(CHAVE_LOCAL) || '' : '')
  useEffect(() => {
    if (chave && typeof localStorage !== 'undefined') localStorage.setItem(CHAVE_LOCAL, chave)
  }, [chave])

  /* parar = a TV não deve mais pedir: chave recusada ou painel desativado.
     Insistir a cada 30 s não conserta nenhum dos dois. */
  const parar = useRef(false)

  const agendar = useCallback((ms: number) => {
    if (timer.current) window.clearTimeout(timer.current)
    setProximaEm(Date.now() + ms)
    timer.current = window.setTimeout(() => {
      timer.current = null
      setProximaEm(null)
      cicloRef.current()
    }, ms)
  }, [])

  const gravar = useCallback((alvo: string, dados: Agregados) => {
    setPorSlide((atual) => ({ ...atual, [alvo]: { dados, lidoEm: Date.now(), falhas: 0 } }))
  }, [])

  /* Falha de um slide não apaga o que estava na tela: incrementa o contador e
     mantém o dado e a hora da última leitura boa. */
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
      // 1) manifesto: quais slides este painel tem (muda quando alguém edita)
      const man = (await pb.send(`/backend/v1/bhc-tv?${q}`, { method: 'GET' })) as Manifesto
      if (!vivo.current) return
      if (!man?.ok) throw new Error('manifesto')
      setManifesto(man)
      const chaves = (man.slides || []).map((s) => s.chave)
      if (chaves.length) {
        // 2) um pedido por slide, EM PARALELO, allSettled: um slide fora do ar
        //    não pode derrubar os outros do rodízio
        const respostas = await Promise.allSettled(
          chaves.map((c) =>
            pb.send(`/backend/v1/bhc-tv?${q}&slide=${encodeURIComponent(c)}`, { method: 'GET' }),
          ),
        )
        if (!vivo.current) return
        respostas.forEach((r, i) => {
          if (r.status === 'fulfilled') gravar(chaves[i], r.value as Agregados)
          else falhar(chaves[i])
        })
      }
      setMotivoChave('ok')
    } catch (err: any) {
      if (!vivo.current) return
      const status = err?.status ?? err?.response?.status ?? 0
      const motivo = err?.response?.motivo || err?.data?.motivo || ''
      /* Só paro quando o PRÓPRIO servidor recusou (motivo no corpo): um 401/503
         do proxy da plataforma num reinício é passageiro. */
      if (status === 401) {
        parar.current = true
        setMotivoChave(motivo === 'inativo' ? 'inativo' : 'invalida')
        setMotivoTexto(err?.response?.mensagem || err?.data?.mensagem || '')
        return
      }
      if (status === 503 && (motivo === 'sem_chave' || motivo === '')) {
        parar.current = true
        setMotivoChave('servidor')
        return
      }
      falhar('geral')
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

  /* Atalho por evento: só vale quando o servidor aceita a inscrição (a TV sem
     sessão costuma ser recusada, e aí o ciclo de 30 s cobre). */
  const aoEvento = useCallback(() => {
    if (!vivo.current) return
    if (lendo.current) {
      pendente.current = true
      return
    }
    if (timer.current) window.clearTimeout(timer.current)
    setProximaEm(Date.now() + RECARGA_POR_EVENTO_MS)
    timer.current = window.setTimeout(() => {
      timer.current = null
      setProximaEm(null)
      cicloRef.current()
    }, RECARGA_POR_EVENTO_MS)
  }, [])
  useRealtime('bhc_sync_log', aoEvento, !!chaveEfetiva, setAoVivo)

  const slides = useMemo(() => manifesto?.slides || [], [manifesto])
  useEffect(() => {
    if (indice > slides.length - 1) setIndice(0)
  }, [slides.length, indice])

  const atual = slides[Math.min(indice, slides.length - 1)]
  const estado = porSlide[atual?.chave || 'geral'] || { dados: null, lidoEm: null, falhas: 0 }
  const dados = estado.dados
  const lidoEm = estado.lidoEm
  const falhas = estado.falhas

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
        // espaço pausa E retoma, e cancela a retomada automática
        ev.preventDefault()
        limparRetomada()
        setPausa((p) => (p === 'nenhuma' ? 'explicita' : 'nenhuma'))
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [indice, slides.length, irPara])
  useEffect(() => () => limparRetomada(), [])

  const segundos = Math.max(
    SEGUNDOS_MINIMO,
    Number(dados?.segundos_slide || manifesto?.segundos_slide || SEGUNDOS_PADRAO) ||
      SEGUNDOS_PADRAO,
  )
  useEffect(() => {
    if (pausa !== 'nenhuma') return
    if (slides.length < 2) return
    const t = window.setTimeout(() => setIndice((i) => (i + 1) % slides.length), segundos * 1000)
    return () => window.clearTimeout(t)
    // depende do ÍNDICE de propósito: dado novo não reinicia a contagem
  }, [indice, pausa, segundos, slides.length])

  if (!chaveEfetiva) {
    return (
      <Instrucao
        titulo="Esta TV precisa do endereço completo"
        texto="O modo TV usa um endereço com chave, só de leitura, e cada painel tem o seu. Peça ao administrador o link do painel desta televisão (Painéis de TV) e abra exatamente esse endereço."
        detalhe="Um link de painel não abre o outro: a chave escolhe o painel."
      />
    )
  }
  if (motivoChave === 'invalida') {
    return (
      <Instrucao
        titulo="A chave deste endereço não vale mais"
        texto="O link deste painel foi trocado. Peça ao administrador o link novo em Painéis de TV, nesta mesma televisão."
        detalhe={motivoTexto || undefined}
      />
    )
  }
  if (motivoChave === 'inativo') {
    return (
      <Instrucao
        titulo="Este painel foi desativado"
        texto="O painel desta TV está desligado no servidor. Enquanto isso ele não mostra número — dado desligado não deve aparecer na parede."
        detalhe={motivoTexto || undefined}
      />
    )
  }
  if (motivoChave === 'servidor') {
    return (
      <Instrucao
        titulo="O modo TV ainda não foi ativado no servidor"
        texto="Falta um painel configurado do lado do servidor. Peça ao administrador para abrir Painéis de TV e criar o painel desta parede."
      />
    )
  }

  const n = dados?.numeros
  const blocos = dados?.blocos || manifesto?.blocos
  const idadeLeitura = lidoEm === null ? null : agora - lidoEm
  const travada =
    falhas >= LIMITE_FALHAS || (idadeLeitura !== null && idadeLeitura > IDADE_MAXIMA_MS)
  const idadeDado = dados?.coletado_em ? agora - (msUtc(dados.coletado_em) ?? agora) : null
  const dadoFresco = idadeDado !== null && idadeDado < FRESCO_MS
  const horaColeta = horaMin(dados?.coletado_em)
  const ehGeral = atual?.tipo !== 'projeto'
  const semTarefasNoRecorte = !!dados && !dados.vazio && (dados.total_recorte ?? 0) === 0
  /* Título do cabeçalho: vem do painel (tv_titulo) e NÃO muda com o slide. O
     fallback em cascata cobre a primeira leitura (antes do manifesto) e painel
     antigo sem o campo. */
  const painelTitulo =
    manifesto?.painel?.titulo || dados?.painel?.titulo || manifesto?.painel?.nome || 'Painel'
  const gruposNoSlide = dados?.grupos?.length ?? 0

  return (
    <div
      className="fixed inset-0 flex flex-col overflow-hidden bg-slate-950 text-white"
      style={{ cursor: 'none' }}
    >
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

      {/* CABEÇALHO FIXO — é o PAINEL, não o slide: título, hora e a contagem
          para a próxima leitura continuam idênticos enquanto o slide troca. O
          nome do projeto desceu para dentro do slide (quem muda é o slide). */}
      <header className="flex shrink-0 items-start justify-between gap-[1.5vw] px-[1.2vw] pb-[0.4vh] pt-[1vh]">
        <h1
          className="min-w-0 flex-1 font-bold leading-[1.04] text-white"
          style={{ fontSize: tamanhoTitulo(painelTitulo) }}
          title={painelTitulo}
        >
          {painelTitulo}
        </h1>
        <div className="shrink-0 text-right">
          <div
            className="font-bold leading-none tabular-nums"
            style={{ fontSize: fs(3.4, 1.3, 2.4) }}
          >
            {new Date(agora).toLocaleTimeString('pt-BR', { timeZone: TZ })}
          </div>
          {/* DOIS RELÓGIOS DIFERENTES — o número sozinho confundia (26/11/2026).
              "próxima leitura em 0:15" conta até a TV BUSCAR dado novo;
              "lido há 17s" conta desde a última busca. Eles nunca coincidem, e
              lado a lado pareciam contradição. Agora cada um diz o que é, e o
              rótulo do segundo sai do selo: o selo diz a IDADE DO DADO, e o
              "lido há" diz quando a TELA perguntou. */}
          <div
            className="mt-[0.4vh] font-semibold tabular-nums text-slate-300"
            style={{ fontSize: fs(2.1, 0.95, 1.45) }}
          >
            {proximaEm === null
              ? 'buscando agora'
              : `busca da tela em ${contarParaBaixo(proximaEm - agora)}`}
          </div>
        </div>
      </header>

      {/* abaixo do cabeçalho: a permanência do slide e o estado da leitura.
          A permanência muda só quando o admin salva outro ritmo — e é o que
          explica por que o slide ainda não trocou. */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-[1.2vw] gap-y-[0.3vh] px-[1.2vw] pb-[0.6vh]">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-[1vw]">
          <span
            className="whitespace-nowrap font-bold uppercase text-slate-300"
            style={{ fontSize: fs(2, 0.9, 1.4), letterSpacing: '0.06em' }}
          >
            {segundos}s por slide
          </span>
          <span
            className="whitespace-nowrap font-medium text-slate-500"
            style={{ fontSize: fs(1.9, 0.85, 1.3) }}
          >
            {ehGeral
              ? `${gruposNoSlide} projeto(s) neste painel`
              : `${indice + 1} de ${slides.length}`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {/* DADO PARADO — aviso explícito (26/11/2026). Antes, com o dado velho,
              o único sinal era o selo trocar de "ao vivo" para "dado de 14:31":
              discreto demais para uma parede. Quando passou de uma hora, quem
              olha de longe precisa SABER que o número não é de agora. */}
          {dados && idadeDado !== null && idadeDado >= PARADO_MS ? (
            <span
              className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md bg-red-500 px-2 font-bold uppercase text-white"
              style={{ fontSize: fs(1.75, 0.75, 1.15), letterSpacing: '0.05em' }}
              title="O dado desta tela não é de agora: a sincronização não rodou"
            >
              dado parado há {durCurta(idadeDado)}
            </span>
          ) : null}
          {/* o selo fala da IDADE DO DADO, e a trava vence o frescor: um slide
              que parou de ler não pode dizer "ao vivo" sob a faixa vermelha */}
          <span
            className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2 font-bold uppercase"
            style={{
              fontSize: fs(1.75, 0.75, 1.15),
              letterSpacing: '0.05em',
              color: travada ? '#ffffff' : '#0b1220',
              backgroundColor: travada ? VERMELHO : !dados ? '#94a3b8' : dadoFresco ? VERDE : AMBAR,
            }}
            title={
              travada
                ? 'Esta tela parou de ler: o número é o último que chegou'
                : dados
                  ? `Última coleta: ${horaColeta} (${durCurta(idadeDado || 0)} atrás) · leitura desta tela: ${durCurta(idadeLeitura || 0)} atrás`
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
            style={{ fontSize: fs(1.8, 0.8, 1.2) }}
          >
            tela leu há {lidoEm === null ? '—' : durCurta(idadeLeitura || 0)}
          </span>
        </div>
      </div>

      {/* pb extra: o selo fixo "Criado com o Skip" ocupa 36 px no canto inferior
          direito; a faixa dele é reservada em vez de escondida */}
      <main
        className="flex min-h-0 flex-1 flex-col gap-[0.9vh] px-[1.2vw]"
        style={{ paddingBottom: 'calc(1vh + 2.6rem)' }}
      >
        {/* NOME DO SLIDE — dentro do slide, porque é o que muda no rodízio.
            Na visão geral é a fila somada; num projeto, o nome dele; num slide
            de template, o nome do projeto E o do visual (é o que diz por que
            este slide existe ao lado de outro do mesmo projeto). */}
        {dados && !dados.vazio && !semTarefasNoRecorte ? (
          <div className="flex min-w-0 shrink-0 items-baseline gap-[0.9vw]">
            <span
              className="min-w-0 truncate font-bold text-slate-100"
              style={{ fontSize: fs(3.1, 1.25, 2.2) }}
              title={ehGeral ? 'Visão geral' : dados.slide_nome}
            >
              {ehGeral ? 'Visão geral' : dados.slide_nome}
            </span>
            {!ehGeral && dados.template && dados.template !== 'resumo' ? (
              <span
                className="shrink-0 rounded-md bg-sky-500/15 px-[0.6vw] font-bold uppercase text-sky-300"
                style={{
                  fontSize: fs(1.9, 0.85, 1.35),
                  letterSpacing: '0.06em',
                  paddingTop: '0.25vh',
                  paddingBottom: '0.25vh',
                }}
              >
                {dados.template_nome || dados.template}
              </span>
            ) : null}
            <span
              className="shrink-0 font-semibold tabular-nums text-slate-300"
              style={{ fontSize: fs(2.6, 1.05, 1.9) }}
            >
              {n?.abertas ?? 0} em aberto
            </span>
          </div>
        ) : null}

        {!dados ? (
          <div className="flex min-h-0 flex-1 items-center justify-center">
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
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <div className="text-center">
              <p className="font-semibold" style={{ fontSize: fs(4.4, 1.6, 3) }}>
                Nenhuma tarefa no banco ainda
              </p>
              <p className="mt-3 text-slate-400" style={{ fontSize: fs(2.2, 0.95, 1.6) }}>
                A coleta alimenta esta tela. Até lá, todo número seria zero — e zero não é
                informação.
              </p>
            </div>
          </div>
        ) : semTarefasNoRecorte ? (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <div className="text-center">
              <p className="font-semibold" style={{ fontSize: fs(4.4, 1.6, 3) }}>
                Nenhuma tarefa neste {ehGeral ? 'painel' : 'projeto'}
              </p>
              <p className="mt-3 text-slate-400" style={{ fontSize: fs(2.2, 0.95, 1.6) }}>
                A coleta rodou e não trouxe tarefa para este recorte. Os outros slides continuam no
                rodízio.
              </p>
            </div>
          </div>
        ) : (
          <CorpoDoSlide dados={dados} blocos={blocos} ehGeral={ehGeral} />
        )}
      </main>

      {slides.length > 1 ? (
        <footer
          className="pointer-events-none absolute inset-x-0 flex items-center justify-center gap-[0.6vw]"
          style={{ bottom: '0.9vh' }}
        >
          {slides.map((s, i) => (
            <span
              key={s.chave}
              title={s.nome}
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
            {pausa === 'nenhuma'
              ? `${indice + 1}/${slides.length}`
              : `${indice + 1}/${slides.length} · pausado (espaço retoma)`}
          </span>
        </footer>
      ) : null}
    </div>
  )
}

/* CORPO DO SLIDE — um despachante por template. O servidor manda o recorte
   pronto; aqui só se escolhe o desenho. Nada recalculado na tela: se a parede
   desenhasse a conta por si, dois slides do mesmo projeto poderiam discordar
   um do outro. */
function CorpoDoSlide({
  dados,
  blocos,
  ehGeral,
}: {
  dados: Agregados
  blocos?: Record<Bloco, boolean>
  ehGeral: boolean
}) {
  const t = (dados.template || 'resumo') as Template
  if (t === 'gantt') return <GanttSlide dados={dados} />
  if (t === 'kanban_prazo' || t === 'kanban_basico') return <KanbanSlide dados={dados} />
  if (t === 'grafico') return <GraficoSlide dados={dados} />
  if (t === 'lista_escada') return <ListaSlide dados={dados} />
  return <Resumo dados={dados} blocos={blocos} ehGeral={ehGeral} />
}

/* O slide de resumo: o MESMO componente desenha a visão geral e a de um
   projeto. O que muda é só o recorte, que já vem calculado do servidor. */
function Resumo({
  dados,
  blocos,
  ehGeral,
}: {
  dados: Agregados
  blocos?: Record<Bloco, boolean>
  ehGeral: boolean
}) {
  const n = dados.numeros
  const ligado = (b: Bloco) => blocos?.[b] !== false
  return (
    <>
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
                      style={{ fontSize: fs(5.4, 1.5, 3.8), minWidth: '2.2em', color: '#e2e8f0' }}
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

      <Linha className="min-h-0 flex-1">
        {ligado('serie') ? (
          <Caixa
            titulo={ehGeral ? 'Backlog do painel ao longo do tempo' : 'Backlog ao longo do tempo'}
          >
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
          style={{ fontSize: fs(7.2, 2.2, 6.4) }}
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

/* Série sem biblioteca: uma parede precisa de direção, não de tooltip. */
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

/* ==========================================================================
 * TEMPLATES DE VISUAL (26/11/2026)
 *
 * Todo slide desenha o que o servidor já calculou: contagem, corte e máscara de
 * título acontecem lá. Aqui só se escolhe o desenho — dois slides do MESMO
 * projeto não podem discordar de número.
 *
 * Regras de layout que valem para todos (medidas com scripts/medir_tv.py):
 *  - o corpo é flex-1 min-h-0 e cada linha é flex-1 min-h-0 overflow-hidden,
 *    então a lista distribui a altura em vez de empurrar a página. Nunca
 *    rolar: scrollHeight tem que ser igual a innerHeight;
 *  - nada de justify-center em conteúdo variável (foi o que estourou o card na
 *    v0.0.41);
 *  - tipografia em vh com teto em rem: em tela larga e baixa, vw estoura;
 *  - o que passa do teto aparece como contador (+N), nunca como silêncio.
 * ========================================================================== */

const AZUL = '#38bdf8'
const VIOLETA = '#7c3aed'

/* Legenda do recorte: explica o teto SEM esconder o total. "18 de 667" é a
   informação — sem ela a parede mentiria que o projeto tem 18 tarefas. */
function Legenda({ esquerda, direita }: { esquerda: string; direita?: string }) {
  return (
    <div className="flex min-w-0 shrink-0 items-baseline justify-between gap-[1vw]">
      <span
        className="min-w-0 truncate font-medium text-slate-400"
        style={{ fontSize: fs(1.85, 0.8, 1.3) }}
      >
        {esquerda}
      </span>
      {direita ? (
        <span
          className="shrink-0 font-semibold tabular-nums text-slate-300"
          style={{ fontSize: fs(1.85, 0.8, 1.3) }}
        >
          {direita}
        </span>
      ) : null}
    </div>
  )
}

function GanttSlide({ dados }: { dados: Agregados }) {
  const g = dados.gantt
  if (!g) return <SemPayload nome="Gantt" />
  if (!g.itens.length) {
    return (
      <VazioDoTemplate
        titulo="Nenhuma tarefa em aberto com prazo"
        texto={
          g.sem_prazo > 0
            ? `${g.sem_prazo} tarefa(s) em aberto sem prazo definido — sem prazo não há barra para desenhar.`
            : 'As tarefas deste projeto estão fechadas ou não têm prazo.'
        }
      />
    )
  }
  const de = g.janela_de ?? Math.min(...g.itens.map((i) => i.inicio_ms))
  const ate = g.janela_ate ?? Math.max(...g.itens.map((i) => i.fim_ms))
  const janela = Math.max(1, ate - de)
  const posHoje = ((Date.now() - de) / janela) * 100
  return (
    <>
      <Legenda
        esquerda={`${g.itens.length} de ${g.com_prazo} com prazo · da criação ao prazo`}
        direita={
          g.restantes > 0
            ? `+${g.restantes} fora da tela${g.sem_prazo > 0 ? ` · ${g.sem_prazo} sem prazo` : ''}`
            : g.sem_prazo > 0
              ? `${g.sem_prazo} sem prazo`
              : ''
        }
      />
      <div className="flex min-h-0 flex-1 flex-col" style={{ gap: '0.25vh' }}>
        {g.itens.map((it) => {
          const largura = Math.max(0.6, ((it.fim_ms - it.inicio_ms) / janela) * 100)
          const esquerda = Math.max(
            0,
            Math.min(100 - largura, ((it.inicio_ms - de) / janela) * 100),
          )
          return (
            <div
              key={it.id}
              className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
              style={{ gap: '0.7vw' }}
            >
              <span
                className="min-w-0 shrink-0 truncate text-slate-300"
                style={{ width: '34%', fontSize: fs(1.75, 0.74, 1.25) }}
                title={`#${it.id} ${it.titulo}`}
              >
                <span className="font-mono text-slate-500">#{it.id}</span> {it.titulo}
              </span>
              <span
                className="relative h-full min-h-0 min-w-0 flex-1 overflow-hidden rounded bg-slate-800/50"
                style={{ minHeight: '1.4vh' }}
              >
                <span
                  className="absolute top-0 h-full rounded"
                  style={{
                    left: `${esquerda}%`,
                    width: `${largura}%`,
                    backgroundColor: it.vencida ? VERMELHO : AZUL,
                    opacity: it.vencida ? 0.95 : 0.85,
                  }}
                />
                {posHoje > 0 && posHoje < 100 ? (
                  <span
                    className="absolute top-0 h-full"
                    style={{ left: `${posHoje}%`, width: '1px', backgroundColor: AMBAR }}
                  />
                ) : null}
              </span>
              <span
                className="shrink-0 text-right font-semibold tabular-nums"
                style={{
                  width: '9%',
                  fontSize: fs(1.6, 0.68, 1.1),
                  color: it.vencida ? VERMELHO : '#94a3b8',
                }}
              >
                {it.vencida && it.atraso_dias !== null ? `${it.atraso_dias}d` : it.fim}
              </span>
            </div>
          )
        })}
      </div>
    </>
  )
}

function KanbanSlide({ dados }: { dados: Agregados }) {
  const k = dados.kanban
  if (!k) return <SemPayload nome="Kanban" />
  const porPrazo = dados.template === 'kanban_prazo'
  return (
    <>
      <Legenda
        esquerda={
          porPrazo
            ? 'Cada coluna é o prazo da tarefa · vermelho é o que já venceu'
            : 'Cada coluna é o status no Bitrix · a última conta o que fechou em 7 dias'
        }
        direita={
          porPrazo
            ? k.sem_prazo
              ? `${k.sem_prazo} sem prazo · ${k.total} em aberto`
              : `${k.total} em aberto`
            : k.outros_status
              ? `${k.total} em aberto · ${k.outros_status} fora das colunas`
              : `${k.total} em aberto`
        }
      />
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden" style={{ gap: '0.7vw' }}>
        {k.colunas.map((col) => {
          const tom =
            col.chave === 'vencida'
              ? VERMELHO
              : col.chave === 'concluida'
                ? VERDE
                : col.chave === 'hoje'
                  ? AMBAR
                  : '#475569'
          return (
            <section
              key={col.chave}
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-slate-900/60"
              style={{ borderColor: tom, padding: '0.7vh 0.55vw' }}
            >
              <div className="flex min-w-0 shrink-0 items-baseline justify-between gap-[0.4vw]">
                <span
                  className="min-w-0 truncate font-bold uppercase"
                  style={{ fontSize: fs(1.7, 0.72, 1.2), letterSpacing: '0.04em', color: tom }}
                  title={col.nota ? `${col.rotulo} — ${col.nota}` : col.rotulo}
                >
                  {col.rotulo}
                </span>
                <span
                  className="shrink-0 font-extrabold leading-none tabular-nums"
                  style={{ fontSize: fs(3.4, 1.2, 2.3), color: tom }}
                >
                  {col.total}
                </span>
              </div>
              <div
                className="mt-[0.35vh] flex min-h-0 min-w-0 flex-1 flex-col"
                style={{ gap: '0.22vh' }}
              >
                {col.itens.length === 0 ? (
                  <span
                    className="min-w-0 truncate text-slate-600"
                    style={{ fontSize: fs(1.6, 0.68, 1.1) }}
                  >
                    {col.nota ? 'nada no período' : 'nada aqui'}
                  </span>
                ) : (
                  col.itens.map((it) => (
                    <div
                      key={`${col.chave}-${it.id}`}
                      className="flex min-h-0 min-w-0 flex-1 flex-col justify-center overflow-hidden rounded-md bg-slate-800/70"
                      style={{ padding: '0.25vh 0.4vw' }}
                    >
                      <span
                        className="min-w-0 truncate font-medium text-slate-200"
                        style={{ fontSize: fs(1.55, 0.66, 1.05) }}
                        title={`#${it.id} ${it.titulo}`}
                      >
                        <span className="font-mono text-slate-500">#{it.id}</span> {it.titulo}
                      </span>
                      <span
                        className="min-w-0 truncate text-slate-500"
                        style={{ fontSize: fs(1.3, 0.58, 0.92) }}
                      >
                        {[it.resp, it.prazo ? `prazo ${it.prazo}` : ''].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                  ))
                )}
                {col.restantes > 0 ? (
                  <span
                    className="min-w-0 shrink-0 truncate font-semibold text-slate-400"
                    style={{ fontSize: fs(1.4, 0.6, 1) }}
                  >
                    +{col.restantes} nesta coluna
                  </span>
                ) : null}
              </div>
            </section>
          )
        })}
      </div>
    </>
  )
}

function GraficoSlide({ dados }: { dados: Agregados }) {
  const g = dados.grafico
  if (!g) return <SemPayload nome="Status e carga" />
  const totalS = g.status.reduce((s, x) => s + x.total, 0) || 1
  const totalR = Math.max(1, ...g.responsaveis.map((r) => r.total))
  const R = 60
  const C = 2 * Math.PI * R
  let acumulado = 0
  const cores = ['#38bdf8', '#f59e0b', '#22c55e', '#7c3aed', '#ef4444', '#14b8a6', '#94a3b8']
  return (
    <Linha className="min-h-0 flex-1">
      <Caixa titulo="Status do Bitrix">
        {!g.status.length ? (
          <span className="text-slate-400" style={{ fontSize: fs(1.9, 0.82, 1.3) }}>
            Nenhuma tarefa em aberto.
          </span>
        ) : (
          <div
            className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
            style={{ gap: '1vw' }}
          >
            {/* donut desenhado à mão: a parede precisa de proporção, não de
                tooltip — e biblioteca de gráfico em /tv já estourou card */}
            <svg viewBox="0 0 160 160" className="h-full shrink-0" style={{ minWidth: '16vh' }}>
              <circle cx="80" cy="80" r={R} fill="none" stroke="#1e293b" strokeWidth="26" />
              {g.status.map((s, i) => {
                const frac = s.total / totalS
                const dash = frac * C
                const el = (
                  <circle
                    key={s.rotulo}
                    cx="80"
                    cy="80"
                    r={R}
                    fill="none"
                    stroke={cores[i % cores.length]}
                    strokeWidth="26"
                    strokeDasharray={`${dash} ${C - dash}`}
                    strokeDashoffset={-acumulado * C}
                    transform="rotate(-90 80 80)"
                  />
                )
                acumulado += frac
                return el
              })}
              <text x="80" y="76" textAnchor="middle" fill="#e2e8f0" fontSize="30" fontWeight="800">
                {g.total}
              </text>
              <text x="80" y="98" textAnchor="middle" fill="#94a3b8" fontSize="13">
                em aberto
              </text>
            </svg>
            <ul className="flex min-h-0 min-w-0 flex-1 flex-col" style={{ gap: '0.5vh' }}>
              {g.status.map((s, i) => (
                <li
                  key={s.rotulo}
                  className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
                  style={{ gap: '0.5vw' }}
                >
                  <span
                    className="shrink-0 rounded-full"
                    style={{
                      width: '1vh',
                      height: '1vh',
                      minWidth: '7px',
                      minHeight: '7px',
                      backgroundColor: cores[i % cores.length],
                    }}
                  />
                  <span
                    className="min-w-0 flex-1 truncate text-slate-300"
                    style={{ fontSize: fs(1.85, 0.8, 1.35) }}
                  >
                    {s.rotulo}
                  </span>
                  <span
                    className="shrink-0 font-bold tabular-nums text-slate-100"
                    style={{ fontSize: fs(1.85, 0.8, 1.35) }}
                  >
                    {s.total}
                  </span>
                  <span
                    className="shrink-0 text-right tabular-nums text-slate-500"
                    style={{ fontSize: fs(1.5, 0.64, 1.05), width: '3.2em' }}
                  >
                    {Math.round((s.total / totalS) * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Caixa>
      <Caixa titulo="Carga por pessoa">
        {!g.responsaveis.length ? (
          <span className="text-slate-400" style={{ fontSize: fs(1.9, 0.82, 1.3) }}>
            Nenhuma tarefa atribuída.
          </span>
        ) : (
          <ul className="flex min-h-0 flex-1 flex-col" style={{ gap: '0.4vh' }}>
            {g.responsaveis.map((r) => (
              <li
                key={r.nome}
                className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
                style={{ gap: '0.6vw' }}
              >
                <span
                  className="min-w-0 truncate text-slate-300"
                  style={{ width: '34%', fontSize: fs(1.75, 0.74, 1.25) }}
                  title={r.nome}
                >
                  {r.nome}
                </span>
                <span
                  className="h-[0.6vh] min-w-0 flex-1 overflow-hidden rounded-full bg-slate-800"
                  style={{ minHeight: '4px' }}
                >
                  <span
                    className="flex h-full rounded-full"
                    style={{ width: `${(r.total / totalR) * 100}%`, backgroundColor: AZUL }}
                  >
                    <span
                      className="h-full rounded-full"
                      style={{
                        width: `${r.total ? (r.vencidas / r.total) * 100 : 0}%`,
                        backgroundColor: VERMELHO,
                      }}
                    />
                  </span>
                </span>
                <span
                  className="shrink-0 text-right font-bold tabular-nums"
                  style={{ fontSize: fs(1.85, 0.78, 1.35), minWidth: '2.2em' }}
                >
                  {r.total}
                </span>
              </li>
            ))}
            {g.responsaveis_restantes > 0 ? (
              <li
                className="min-h-0 shrink-0 truncate text-slate-500"
                style={{ fontSize: fs(1.4, 0.6, 1) }}
              >
                +{g.responsaveis_restantes} pessoa(s) com menos tarefas
              </li>
            ) : null}
          </ul>
        )}
      </Caixa>
    </Linha>
  )
}

function ListaSlide({ dados }: { dados: Agregados }) {
  const l = dados.lista
  if (!l) return <SemPayload nome="Lista" />
  if (!l.itens.length) {
    return (
      <VazioDoTemplate
        titulo="Nenhuma tarefa em aberto"
        texto="A coleta rodou e este projeto não tem fila agora."
      />
    )
  }
  return (
    <>
      <Legenda
        esquerda="Da mais antiga para a mais nova · dias na fila contam da criação"
        direita={
          l.restantes > 0
            ? `${l.itens.length} de ${l.total} · +${l.restantes} na fila`
            : `${l.total} na fila`
        }
      />
      <div className="flex min-h-0 flex-1 flex-col" style={{ gap: '0.22vh' }}>
        {l.itens.map((it, i) => {
          const atraso = it.atraso_dias !== null && it.atraso_dias > 0
          const fila = it.fila_dias
          return (
            <div
              key={it.id}
              className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden border-b border-slate-800/70"
              style={{ gap: '0.7vw' }}
            >
              <span
                className="shrink-0 text-right font-bold tabular-nums text-slate-600"
                style={{ width: '1.8em', fontSize: fs(1.6, 0.68, 1.1) }}
              >
                {i + 1}
              </span>
              <span
                className="min-w-0 flex-1 truncate text-slate-200"
                style={{ fontSize: fs(1.8, 0.76, 1.3) }}
                title={`#${it.id} ${it.titulo}`}
              >
                <span className="font-mono text-slate-500">#{it.id}</span> {it.titulo}
              </span>
              <span
                className="shrink-0 truncate text-slate-400"
                style={{ width: '18%', fontSize: fs(1.6, 0.68, 1.15) }}
                title={it.resp}
              >
                {it.resp}
              </span>
              {/* fila em dias é a escada: o número que só cresce para baixo */}
              <span
                className="shrink-0 text-right font-bold tabular-nums"
                style={{
                  width: '5.2em',
                  fontSize: fs(1.8, 0.76, 1.3),
                  color: (fila ?? 0) > 90 ? VIOLETA : (fila ?? 0) > 30 ? AMBAR : '#94a3b8',
                }}
              >
                {fila === null || fila === undefined ? '—' : `${fila}d`}
              </span>
              <span
                className="shrink-0 text-right font-semibold tabular-nums"
                style={{
                  width: '6em',
                  fontSize: fs(1.55, 0.66, 1.1),
                  color: atraso ? VERMELHO : '#64748b',
                }}
              >
                {atraso
                  ? `+${it.atraso_dias}d atraso`
                  : it.prazo
                    ? `prazo ${it.prazo}`
                    : 'sem prazo'}
              </span>
            </div>
          )
        })}
      </div>
    </>
  )
}

function SemPayload({ nome }: { nome: string }) {
  return (
    <VazioDoTemplate
      titulo={`O slide de ${nome} não veio nesta leitura`}
      texto="A TV tenta de novo em instantes e mantém os outros slides no rodízio."
    />
  )
}

function VazioDoTemplate({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center">
      <div className="text-center">
        <p className="font-semibold text-slate-200" style={{ fontSize: fs(3.2, 1.2, 2.2) }}>
          {titulo}
        </p>
        <p className="mt-2 text-slate-400" style={{ fontSize: fs(1.9, 0.82, 1.4) }}>
          {texto}
        </p>
      </div>
    </div>
  )
}
