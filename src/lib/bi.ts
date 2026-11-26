/* Camada de leitura do BI: tipos das coleções, busca paginada, cálculos e formatação.
   Toda data exibida na tela sai daqui — o número e a hora da coleta andam juntos. */
import pb from '@/lib/pocketbase/client'

const TZ = 'America/Sao_Paulo'

export type Projeto = {
  id: string
  group_id: number
  nome: string
  ativo: boolean
  tarefas_total: number
  abertas: number
  ultima_sync: string
}

export type Tarefa = {
  id: string
  id_bitrix: number
  projeto_group_id: number
  projeto_nome: string
  titulo: string
  status: number
  status_rotulo: string
  prazo: string
  criada_em: string
  fechada_em: string
  atividade_em: string
  responsavel_id: number
  responsavel_nome: string
  tem_descricao: boolean
  comentarios_total: number
  ultimo_comentario_em: string
  aging_dias: number
  faixa_aging: string
  aberta: boolean
  ja_fechou: boolean
  reaberta: boolean
  aderente_prazo: boolean
  dias_parada: number
  snapshot_em: string
}

export type Snapshot = {
  id: string
  data: string
  projeto_group_id: number
  projeto_nome: string
  abertas: number
  wip: number
  criadas_semana: number
  fechadas_semana: number
  throughput: number
  backlog_delta: number
  lead_time_mediano: number
  aderencia_pct: number
  aging_0_30: number
  aging_31_90: number
  aging_90_mais: number
  sem_prazo: number
  sem_descricao_pct: number
  concentracao_pct: number
  maior_responsavel: string
  paradas_30d: number
  reabertas: number
}

export type LogSync = {
  id: string
  iniciado_em: string
  terminado_em: string
  status: string
  mensagem: string
  tarefas_lidas: number
  projetos: number
  duracao_seg: number
  gatilho: string
  /* Progresso (26/11/2026): só as linhas de lote trazem estes campos. */
  lote?: number
  total_lotes?: number
  enviadas?: number
  total?: number
  corrida?: string
}

/* Uma linha de lote não diz que o dado está pronto: diz ONDE a carga está.
   Filtrar por aqui mantém a lista de coletas e o "Dados de HH:MM" honestos —
   sem isso, o cabeçalho mostraria a hora do lote 3 como se a carga tivesse
   acabado ali. */
export function ehLinhaDeLote(l: LogSync | null | undefined): boolean {
  if (!l) return false
  return l.gatilho === 'lote' || l.status === 'em_andamento'
}

export type Config = {
  id: string
  bitrix_portal: string
}

/* ---------- data e hora ---------- */

function msDe(iso?: string | null): number | null {
  if (!iso) return null
  const t = new Date(String(iso).replace(' ', 'T')).getTime()
  return isNaN(t) ? null : t
}

export function dataHora(iso?: string | null): string {
  const t = msDe(iso)
  if (t === null) return '—'
  return new Date(t).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TZ,
  })
}

export function diaMes(iso?: string | null): string {
  const t = msDe(iso)
  if (t === null) return '—'
  return new Date(t).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: TZ,
  })
}

export function diaMesAno(iso?: string | null): string {
  const t = msDe(iso)
  if (t === null) return '—'
  return new Date(t).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: TZ,
  })
}

export function diasEntre(iso?: string | null, agora = Date.now()): number | null {
  const t = msDe(iso)
  if (t === null) return null
  return Math.floor((agora - t) / 86400000)
}

/* ---------- leitura ---------- */

async function todasAsPaginas<T>(colecao: string, filtro?: string): Promise<T[]> {
  const saida: T[] = []
  let pagina = 1
  for (;;) {
    const r = await pb.collection(colecao).getList<T>(pagina, 200, {
      filter: filtro,
      requestKey: null,
    })
    saida.push(...r.items)
    if (pagina >= r.totalPages) break
    pagina++
  }
  return saida
}

export type Dados = {
  projetos: Projeto[]
  tarefas: Tarefa[]
  series: Snapshot[]
  logs: LogSync[]
  portal: string
}

export async function carregarDados(): Promise<Dados> {
  const [projetos, tarefas, series, logs, configs] = await Promise.all([
    todasAsPaginas<Projeto>('bhc_projetos'),
    todasAsPaginas<Tarefa>('bhc_tarefas'),
    todasAsPaginas<Snapshot>('bhc_snapshots'),
    pb.collection('bhc_sync_log').getList<LogSync>(1, 10, {
      sort: '-iniciado_em',
      // linha de lote diz ONDE a carga está, não que o dado está pronto:
      // deixá-la na lista faria a tabela de coletas virar 32 linhas de "lote"
      filter: "gatilho != 'lote'",
      requestKey: null,
    }),
    todasAsPaginas<Config>('bhc_config').catch(() => [] as Config[]),
  ])
  const portal = (configs[0]?.bitrix_portal || '').trim().replace(/\/+$/, '')
  return {
    projetos: projetos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    tarefas,
    series,
    logs: logs.items,
    portal,
  }
}

/* ---------- link para a tarefa no Bitrix ----------
   O endereço NÃO leva o id do responsável: a rota certa é
   /company/personal/user/0/tasks/task/view/<id>/, que o portal resolve pelo
   próprio login de quem clicou. Usar o id do responsável mandaria abrir a
   tarefa "na conta de outra pessoa" e podia cair em acesso negado. */
export function linkBitrixTarefa(portal: string, idBitrix: number | string): string | null {
  const p = (portal || '').trim().replace(/\/+$/, '')
  if (!p) return null
  const base = /^https?:\/\//i.test(p) ? p : 'https://' + p
  return `${base}/company/personal/user/0/tasks/task/view/${idBitrix}/`
}

/* Compatibilidade: assinatura antiga recebia a tarefa inteira. */
export function linkBitrix(portal: string, tarefa: Tarefa): string | null {
  return linkBitrixTarefa(portal, tarefa.id_bitrix)
}

/* ---------- deep link do aplicativo desktop (protocolo bx://) ----------

   FATO CONFERIDO na documentação oficial (apidocs.bitrix24.com, "Passing Context
   to the Bot When Opening a Chat"): o bx:// existe e o aplicativo desktop o
   registra, mas o ÚNICO formato documentado é o de contexto de chatbot —
   bx://v2/{portal}/botContext/dialogId/{dialogId}/context/{json}. Esse formato
   abre um chat de bot; não abre tarefa.

   Não existe formato documentado para abrir uma tarefa, e o aplicativo móvel
   não trata bx:// de forma alguma. Portanto este painel NÃO inventa um formato:
   `formatarDeepLinkTarefa` é o único ponto onde ele entraria, e devolve null até
   que o formato seja CONFIRMADO em teste no portal do cliente. A flag abaixo
   existe para que essa confirmação seja uma decisão explícita, com data, e não
   uma suposição enterrada no código.

   Enquanto a flag for false, a tela mostra os dois botões (padrão recomendado
   pela própria documentação quando não dá para saber se o desktop está
   instalado): "Abrir no app" fica desabilitado com o motivo, e "Abrir no
   navegador" leva ao link https — que o desktop, se estiver instalado, costuma
   interceptar. */
export const DEEP_LINK_TAREFA_CONFIRMADO = false

/* Ponto ÚNICO de montagem do deep link de tarefa.
   NÃO preencha por dedução nem por analogia com o formato de botContext.
   Só devolva uma URL aqui depois de: (1) testar no desktop do cliente,
   (2) registrar no comentário a data e o formato que funcionou,
   (3) virar DEEP_LINK_TAREFA_CONFIRMADO para true. */
function formatarDeepLinkTarefa(_portal: string, _idBitrix: number | string): string | null {
  return null
}

export function deepLinkTarefa(portal: string, idBitrix: number | string): string | null {
  if (!DEEP_LINK_TAREFA_CONFIRMADO) return null
  return formatarDeepLinkTarefa(portal, idBitrix)
}

/* Por que o botão "Abrir no app" está desabilitado — texto único, usado pela tela. */
export const MOTIVO_SEM_DEEP_LINK =
  'O aplicativo desktop aceita bx://, mas a Bitrix24 não documenta formato de deep link para tarefa (o único documentado abre chat de bot). Por isso o painel não inventa um: use "Abrir no navegador" — com o desktop instalado, ele costuma abrir a tarefa no próprio aplicativo.'

/* Abre a tarefa no aplicativo desktop e cai no navegador em ~1,5 s se o
   aplicativo não assumir a navegação. É o padrão "landing page" descrito na
   documentação: tentar o bx e, se nada interceptar, mostrar/abrir o link http.
   Devolve false quando não há deep link confirmado — a tela então não deve
   prometer o que não vai acontecer. */
export function abrirTarefaNoApp(portal: string, idBitrix: number | string): boolean {
  const deep = deepLinkTarefa(portal, idBitrix)
  if (!deep) return false
  const web = linkBitrixTarefa(portal, idBitrix)
  let saiu = false
  const marcarSaida = () => {
    saiu = true
  }
  window.addEventListener('blur', marcarSaida, { once: true })
  document.addEventListener('visibilitychange', marcarSaida, { once: true })
  try {
    window.location.href = deep
  } catch {
    /* protocolo não registrado: o fallback abaixo resolve */
  }
  window.setTimeout(() => {
    window.removeEventListener('blur', marcarSaida)
    document.removeEventListener('visibilitychange', marcarSaida)
    // só cai no navegador se a pessoa continua nesta aba, olhando para o painel
    if (!saiu && !document.hidden && web) window.open(web, '_blank', 'noopener')
  }, 1500)
  return true
}

/* ---------- cálculos ---------- */

export type Carga = {
  id: number
  nome: string
  abertas: number
  vencidas: number
  acima90: number
  semPrazo: number
  fechadas30: number
  idadeMediana: number | null
  total: number
}

export type Resumo = {
  abertas: number
  vencidas: number
  semPrazo: number
  acima90: number
  emDia: number
  aderencia: number | null
  aderenciaBase: number
  leadMediano: number | null
  leadBase: number
  fechadas: number
  fechadas30: number
  reabertas: number
  idadeMediana: number | null
}

function mediana(nums: number[]): number | null {
  if (!nums.length) return null
  const a = nums.slice().sort((x, y) => x - y)
  const m = Math.floor(a.length / 2)
  return a.length % 2 === 1 ? a[m] : (a[m - 1] + a[m]) / 2
}

export function resumir(tarefas: Tarefa[], agora = Date.now()): Resumo {
  const abertas = tarefas.filter((t) => t.aberta)
  const fechadas = tarefas.filter((t) => !t.aberta)
  let vencidas = 0
  let semPrazo = 0
  let acima90 = 0
  let emDia = 0
  const idades: number[] = []
  for (const t of abertas) {
    const p = msDe(t.prazo)
    if (p === null) semPrazo++
    else if (p < agora) vencidas++
    else emDia++
    if ((t.aging_dias || 0) > 90) acima90++
    idades.push(t.aging_dias || 0)
  }
  const prazos = fechadas.filter((t) => msDe(t.prazo) !== null)
  const aderentes = prazos.filter((t) => t.aderente_prazo).length
  const leads: number[] = []
  for (const t of fechadas) {
    const c = msDe(t.criada_em)
    const f = msDe(t.fechada_em)
    if (c !== null && f !== null && f >= c) leads.push((f - c) / 86400000)
  }
  const fechadas30 = fechadas.filter((t) => {
    const f = msDe(t.fechada_em)
    return f !== null && agora - f <= 30 * 86400000
  }).length
  return {
    abertas: abertas.length,
    vencidas,
    semPrazo,
    acima90,
    emDia,
    aderencia: prazos.length ? Math.round((aderentes / prazos.length) * 1000) / 10 : null,
    aderenciaBase: prazos.length,
    leadMediano: mediana(leads),
    leadBase: leads.length,
    fechadas: fechadas.length,
    fechadas30,
    reabertas: tarefas.filter((t) => t.reaberta).length,
    idadeMediana: mediana(idades),
  }
}

export function cargas(tarefas: Tarefa[], agora = Date.now()): Carga[] {
  const mapa = new Map<number, Carga & { idades: number[] }>()
  for (const t of tarefas) {
    const chave = t.responsavel_id || 0
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        id: chave,
        nome: t.responsavel_nome || 'Sem responsável',
        abertas: 0,
        vencidas: 0,
        acima90: 0,
        semPrazo: 0,
        fechadas30: 0,
        idadeMediana: null,
        total: 0,
        idades: [],
      })
    }
    const c = mapa.get(chave)!
    c.total++
    if (t.aberta) {
      c.abertas++
      const p = msDe(t.prazo)
      if (p === null) c.semPrazo++
      else if (p < agora) c.vencidas++
      if ((t.aging_dias || 0) > 90) c.acima90++
      c.idades.push(t.aging_dias || 0)
    } else {
      const f = msDe(t.fechada_em)
      if (f !== null && agora - f <= 30 * 86400000) c.fechadas30++
    }
  }
  return Array.from(mapa.values()).map((c) => ({
    id: c.id,
    nome: c.nome,
    abertas: c.abertas,
    vencidas: c.vencidas,
    acima90: c.acima90,
    semPrazo: c.semPrazo,
    fechadas30: c.fechadas30,
    idadeMediana: mediana(c.idades),
    total: c.total,
  }))
}

/* ---------- aging por faixa, lado a lado com o status ----------

   FAIXA != SEMÁFORO, e misturar os dois foi um defeito antes neste painel:
     - faixa de aging responde "há quanto tempo esta tarefa existe";
     - semáforo responde "está fora do prazo?".
   Uma tarefa criada há 3 dias e vencida ontem está na faixa 0-30 e no
   semáforo vermelho. As duas coisas são verdade ao mesmo tempo, e por isso
   aparecem lado a lado em vez de uma substituir a outra.

   A regra espelha exatamente a da ingestão (pocketbase/hooks/bhc_ingest.js),
   corrigida em 25/11/2026: a faixa vem da IDADE (criada_em) e vale para toda
   tarefa aberta, COM OU SEM prazo. 'sem-prazo' não é uma faixa de idade — é
   ausência de prazo — e por isso a matriz a mostra numa linha separada, fora
   das três faixas, para que as três somem o total em aberto.
   Tarefa fechada não entra em faixa nenhuma — ela não está mais no backlog. */

/* as três faixas de IDADE: somam exatamente as tarefas em aberto */
export const FAIXAS_AGING = ['0-30', '31-90', '>90'] as const
export type FaixaAging = (typeof FAIXAS_AGING)[number]

export const ROTULO_FAIXA: Record<string, string> = {
  '0-30': '0 a 30 dias',
  '31-90': '31 a 90 dias',
  '>90': 'mais de 90 dias',
  'sem-prazo': 'sem prazo',
}

/* Status do Bitrix24 que aparecem numa tarefa ABERTA, na ordem do fluxo.
   Concluída (5) fica de fora: não compõe a fila. */
export const STATUS_ABERTOS = [
  { codigo: 1, rotulo: 'Nova' },
  { codigo: 2, rotulo: 'Pendente' },
  { codigo: 3, rotulo: 'Em andamento' },
  { codigo: 4, rotulo: 'Quase concluída' },
  { codigo: 6, rotulo: 'Adiada' },
  { codigo: 7, rotulo: 'Recusada' },
  { codigo: 0, rotulo: 'Sem status' },
]

export function faixaDaTarefa(t: Tarefa): FaixaAging {
  if (!t.aberta) return '0-30'
  /* 'sem-prazo' só para registro gravado antes de 25/11/2026, quando a
     ingestão ainda escondia a idade das tarefas sem prazo. A idade manda:
     uma tarefa aberta há 200 dias e sem prazo é '>90', e o semáforo âmbar
     já diz que ela não tem prazo. */
  if (t.faixa_aging === '>90') return '>90'
  if (t.faixa_aging === '31-90') return '31-90'
  if (t.faixa_aging === '0-30') return '0-30'
  const a = t.aging_dias || 0
  return a <= 30 ? '0-30' : a <= 90 ? '31-90' : '>90'
}

export type CelulaAging = {
  faixa: FaixaAging
  total: number
  porStatus: Record<number, number>
  vencidas: number
}

export type MatrizAging = {
  linhas: CelulaAging[]
  colunas: { codigo: number; rotulo: string; total: number }[]
  total: number
}

export function matrizAgingStatus(tarefas: Tarefa[], agora = Date.now()): MatrizAging {
  const abertas = tarefas.filter((t) => t.aberta)
  const acumula = new Map<FaixaAging, CelulaAging>()
  for (const f of FAIXAS_AGING) {
    acumula.set(f, { faixa: f, total: 0, porStatus: {}, vencidas: 0 })
  }
  for (const t of abertas) {
    const f = faixaDaTarefa(t)
    const c = acumula.get(f)!
    const st = t.status ?? 0
    c.total++
    c.porStatus[st] = (c.porStatus[st] || 0) + 1
    const p = msDe(t.prazo)
    if (p !== null && p < agora) c.vencidas++
  }
  // só mostra a coluna de status que existe de fato neste projeto:
  // coluna zerada é ruído e sugere um problema que não existe
  const colunas = STATUS_ABERTOS.map((s) => ({
    ...s,
    total: abertas.filter((t) => (t.status ?? 0) === s.codigo).length,
  })).filter((s) => s.total > 0)
  return {
    linhas: FAIXAS_AGING.map((f) => acumula.get(f)!),
    colunas,
    total: abertas.length,
  }
}

export type Semaforo = 'vermelho' | 'ambar' | 'verde'

export function semaforoDaTarefa(t: Tarefa, agora = Date.now()): Semaforo {
  const p = msDe(t.prazo)
  if (p === null) return 'ambar'
  return p < agora ? 'vermelho' : 'verde'
}

export function diasVencido(t: Tarefa, agora = Date.now()): number {
  const p = msDe(t.prazo)
  if (p === null) return 0
  return Math.max(0, Math.floor((agora - p) / 86400000))
}

/* criticidade: vencida mais antiga primeiro, depois >90 dias, depois sem prazo, depois parada */
export function criticidade(t: Tarefa, agora = Date.now()): number {
  const s = semaforoDaTarefa(t, agora)
  let pontos = 0
  if (s === 'vermelho') pontos += 1000 + diasVencido(t, agora)
  else if (s === 'ambar') pontos += 300
  else pontos += 100
  if ((t.aging_dias || 0) > 90) pontos += 200
  pontos += Math.min(150, t.dias_parada || 0)
  return pontos
}

export function ordenarPorCriticidade(tarefas: Tarefa[], agora = Date.now()): Tarefa[] {
  return tarefas.slice().sort((a, b) => criticidade(b, agora) - criticidade(a, agora))
}

export function numero(v: number | null | undefined, casas = 0): string {
  if (v === null || v === undefined || isNaN(v)) return '—'
  return v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
}

export function pct(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—'
  return numero(v, 1) + '%'
}

/* a serie do consolidado (group 0) por dia, pronta para o gráfico */
export function serieConsolidada(series: Snapshot[]) {
  return series
    .filter((s) => s.projeto_group_id === 0)
    .slice()
    .sort((a, b) => (msDe(a.data) || 0) - (msDe(b.data) || 0))
    .map((s) => ({
      dia: diaMes(s.data),
      data: s.data,
      abertas: s.abertas || 0,
      fechadas: s.fechadas_semana || 0,
      criadas: s.criadas_semana || 0,
    }))
}

export function coletadoEm(tarefas: Tarefa[], logs: LogSync[], projetos: Projeto[]): string | null {
  const candidatos: (string | null)[] = [
    ...tarefas.map((t) => t.snapshot_em || null),
    ...projetos.map((p) => p.ultima_sync || null),
    ...logs.map((l) => l.terminado_em || null),
  ]
  let melhor: number | null = null
  let texto: string | null = null
  for (const c of candidatos) {
    const t = msDe(c)
    if (t !== null && (melhor === null || t > melhor)) {
      melhor = t
      texto = c
    }
  }
  return texto
}

/* A leitura do Bitrix24 NÃO acontece dentro do app: quem lê é o N8N, que já tem
   a credencial. "Atualizar" aqui dispara o workflow do N8N — não gasta crédito
   do assistente e não precisa da minha execução. */
export function avisoDeAtualizacao(coletado: string | null): string {
  if (!coletado) {
    return 'Nenhuma coleta registrada ainda. Clique em Atualizar para buscar as filas no Bitrix24.'
  }
  return `Você está vendo a coleta de ${dataHora(coletado)}. Clique em Atualizar para buscar o estado de agora.`
}

/* ---------- canal de atualização (N8N) ---------- */

export type Canal = { ok: boolean; n8n: boolean; bitrix: boolean; mensagem: string }

/* Pede ao backend que pergunte ao N8N. O navegador não fala com o N8N direto:
   assim o token e a URL ficam no servidor, não no bundle do app. */
export async function estadoDoCanal(): Promise<Canal | null> {
  try {
    const r = await pb.send('/backend/v1/bhc-canaltempo', { method: 'GET' })
    return r as Canal
  } catch {
    return null
  }
}

export type ResultadoSync = {
  ok: boolean
  tarefas: number
  responsaveis: number
  snapshots: number
  ignoradas: number
  mensagem: string
  duracao_seg: number
}

/* Dispara a sincronização pelo N8N. Sem o webhook configurado a rota responde
   503 e a tela diz a verdade em vez de fingir que atualizou. */
export async function sincronizarPeloN8n(): Promise<ResultadoSync> {
  const r = await pb.send('/backend/v1/bhc-sincronizar', { method: 'POST', body: {} })
  if (!r?.ok) {
    throw new Error(r?.mensagem || 'A sincronização não completou.')
  }
  return r as ResultadoSync
}

/* ---------- progresso da carga em lotes ----------

   A carga real vai em lotes de 200 (as ~6.300 tarefas viram ~32 pedidos), e o
   botão Atualizar precisa dizer em que lote está. Quem conta é o servidor, em
   /backend/v1/bhc-sync-progresso: o navegador não tem como saber, e uma barra
   calculada no cliente seria enfeite.                                        */

export type Progresso = {
  ok: boolean
  em_andamento: boolean
  tem_progresso: boolean
  sem_progresso: boolean
  lote: number
  total_lotes: number
  enviadas: number
  total: number
  iniciado_em: string
  atualizado_em: string
  idade_seg: number
  parado_seg: number
  mensagem: string
  fechado_em?: string
  corrida?: string
}

export async function progressoDaCarga(): Promise<Progresso | null> {
  try {
    const r = await pb.send('/backend/v1/bhc-sync-progresso', { method: 'GET' })
    if (!r || r.ok !== true) return null
    return r as Progresso
  } catch {
    return null
  }
}

/* A barra só avança com número do servidor. Este texto nunca promete etapa:
   descreve o que o servidor informou, e quando não há nada, diz isso. */
export function textoDoProgresso(p: Progresso | null): string {
  /* DEFEITO CORRIGIDO (26/11/2026, DONA): logo depois do clique o estado ainda
     é null (a 1a leitura do servidor não voltou) e a barra escrevia "Sem
     progresso disponível" — parecia falha num pedido que tinha dado certo.
     null é "ainda não sei", não "não existe". Sem progresso é outra coisa: é
     o servidor responder que a carga não passou por lotes. */
  if (!p) return 'Pedido enviado ao N8N… aguardando o primeiro lote'
  if (p.sem_progresso || !p.tem_progresso)
    return 'Sem progresso disponível: o workflow envia tudo de uma vez, sem lotes'
  if (!p.em_andamento) return p.mensagem || 'Carga concluída.'
  /* Sem `lote` no corpo, o N8N não está mandando progresso por lote: aí a
     mensagem NÃO pode escrever "Lote 0 de ?" (era o que saía). Diz o único
     número que existe — tarefas aplicadas — e assume que a carga é de um
     pacote só. Número certo e incompleto é melhor que número inventado. */
  const partes: string[] = []
  if (p.lote > 0) {
    partes.push(`Lote ${p.lote} de ${p.total_lotes || '?'}`)
    if (p.total > 0) partes.push(`${numero(p.enviadas)} de ${numero(p.total)} tarefas`)
  } else if (p.enviadas > 0) {
    partes.push(`${numero(p.enviadas)} tarefas aplicadas`)
    partes.push('o workflow envia tudo de uma vez, sem lotes')
  }
  return partes.length ? partes.join(' — ') : p.mensagem || 'Carga em andamento'
}

/* Fração 0..1 apenas quando os dois números existem; null = sem barra. */
export function fracaoDoProgresso(p: Progresso | null): number | null {
  if (!p || !p.tem_progresso || p.sem_progresso) return null
  if (!p.total || !p.total_lotes) return null
  const porLote = p.enviadas / p.total
  const porLotes = p.lote / p.total_lotes
  const f = Math.max(porLote, porLotes)
  if (!isFinite(f)) return null
  return Math.min(1, Math.max(0, f))
}
