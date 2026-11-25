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
    pb
      .collection('bhc_sync_log')
      .getList<LogSync>(1, 10, { sort: '-iniciado_em', requestKey: null }),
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

export function linkBitrix(portal: string, tarefa: Tarefa): string | null {
  if (!portal) return null
  const p = /^https?:\/\//.test(portal) ? portal : 'https://' + portal
  return `${p}/company/personal/user/${tarefa.responsavel_id}/tasks/task/view/${tarefa.id_bitrix}/`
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

/* A leitura do Bitrix24 NÃO acontece dentro do app: o dado chega empurrado
   (arquivo em /enviar, ou ingestão por token). "Atualizar" aqui só relê o que
   já está no painel — e diz de quando é, em vez de fingir uma coleta nova. */
export function avisoDeAtualizacao(coletado: string | null): string {
  if (!coletado) {
    return 'Nenhuma coleta registrada ainda. Envie o arquivo das tarefas para o painel começar a mostrar números.'
  }
  return `Você está vendo a coleta de ${dataHora(coletado)}. Para trazer dado novo, envie o arquivo atualizado.`
}
