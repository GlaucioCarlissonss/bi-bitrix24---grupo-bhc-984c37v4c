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
  slides: { chave: string; tipo: 'geral' | 'projeto'; nome: string; gid: number | null }[]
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
          <div
            className="mt-[0.4vh] font-semibold tabular-nums text-slate-300"
            style={{ fontSize: fs(2.1, 0.95, 1.45) }}
          >
            {proximaEm === null
              ? 'lendo agora'
              : `próxima leitura em ${contarParaBaixo(proximaEm - agora)}`}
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
            lido há {lidoEm === null ? '—' : durCurta(idadeLeitura || 0)}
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
            Na visão geral é a fila somada; num projeto, o nome dele. */}
        {dados && !dados.vazio && !semTarefasNoRecorte ? (
          <div className="flex min-w-0 shrink-0 items-baseline gap-[0.9vw]">
            <span
              className="min-w-0 truncate font-bold text-slate-100"
              style={{ fontSize: fs(3.1, 1.25, 2.2) }}
              title={ehGeral ? 'Visão geral' : dados.slide_nome}
            >
              {ehGeral ? 'Visão geral' : dados.slide_nome}
            </span>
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
          <Visao dados={dados} blocos={blocos} ehGeral={ehGeral} />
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

/* Corpo do slide: o MESMO componente desenha a visão geral e a de um projeto.
   O que muda é só o recorte, que já vem calculado do servidor. */
function Visao({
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
