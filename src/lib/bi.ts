/* Camada de dados e cálculos do painel de BI do Bitrix24 (Grupo BHC).
   Tudo é calculado a partir das tarefas sincronizadas; a série histórica vem de bhc_snapshots. */
import pb from '@/lib/pocketbase/client'

export type Projeto = {
  id: string
  group_id: number
  nome: string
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

export type SyncLog = {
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

/** PocketBase devolve "YYYY-MM-DD HH:mm:ss.sssZ" — troca o espaço por T antes de parsear. */
export function paraData(valor: string | null | undefined): Date | null {
  if (!valor) return null
  const d = new Date(valor.replace(' ', 'T'))
  return isNaN(d.getTime()) ? null : d
}

export function diasDesde(valor: string | null | undefined): number | null {
  const d = paraData(valor)
  if (!d) return null
  return Math.floor((Date.now() - d.getTime()) / 86400000)
}

export function fmtData(valor: string | null | undefined): string {
  const d = paraData(valor)
  if (!d) return '—'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
}

export function fmtDataHora(valor: string | null | undefined): string {
  const d = paraData(valor)
  if (!d) return '—'
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function mediana(nums: number[]): number | null {
  if (!nums.length) return null
  const a = [...nums].sort((x, y) => x - y)
  const m = Math.floor(a.length / 2)
  return a.length % 2 === 1 ? a[m] : (a[m - 1] + a[m]) / 2
}

export function pct(parte: number, total: number): number | null {
  if (!total) return null
  return Math.round((parte / total) * 1000) / 10
}

export const STATUS_ROTULO: Record<number, string> = {
  1: 'Nova',
  2: 'Pendente',
  3: 'Em andamento',
  4: 'Quase concluída',
  5: 'Concluída',
  6: 'Adiada',
  7: 'Recusada',
}

export const PERIODOS = [
  { valor: '30', nome: 'Últimos 30 dias' },
  { valor: '90', nome: 'Últimos 90 dias' },
  { valor: '180', nome: 'Últimos 180 dias' },
  { valor: '365', nome: 'Últimos 12 meses' },
  { valor: '0', nome: 'Tudo (desde o início)' },
]

export type Filtros = {
  projeto: string
  responsavel: string
  periodo: string
}

export type Indicadores = {
  abertas: number
  wip: number
  criadasPeriodo: number
  fechadasPeriodo: number
  throughputSemana: number
  backlogDelta: number
  leadTimeMediano: number | null
  aderencia: number | null
  aderenciaBase: number
  aging: { faixa: string; qtd: number }[]
  agingMedio: number | null
  semPrazo: number
  semDescricaoPct: number | null
  concentracaoPct: number | null
  maiorResponsavel: string
  maiorResponsavelQtd: number
  paradas30: number
  reabertas: number
  vencidas: number
  totalTarefas: number
  fechadasTotal: number
}

export function filtrarTarefas(tarefas: Tarefa[], filtros: Filtros): Tarefa[] {
  const limite =
    filtros.periodo === '0' ? null : new Date(Date.now() - Number(filtros.periodo) * 86400000)
  return tarefas.filter((t) => {
    if (filtros.projeto !== 'todos' && String(t.projeto_group_id) !== filtros.projeto) return false
    if (filtros.responsavel !== 'todos' && String(t.responsavel_id) !== filtros.responsavel)
      return false
    if (limite) {
      // o período recorta as CONCLUÍDAS (quando saíram).
      // As abertas são retrato de agora: filtrá-las por data de criação esconderia
      // justamente as tarefas velhas, que são as de risco.
      if (t.aberta) return true
      const fechada = paraData(t.fechada_em)
      if (!fechada || fechada < limite) return false
    }
    return true
  })
}

export function calcular(tarefas: Tarefa[]): Indicadores {
  const abertasList = tarefas.filter((t) => t.aberta)
  const fechadas = tarefas.filter((t) => !t.aberta)
  const wip = abertasList.filter((t) => t.status === 2 || t.status === 3 || t.status === 4).length

  const semanaAtras = Date.now() - 7 * 86400000
  const criadasSemana = tarefas.filter((t) => {
    const d = paraData(t.criada_em)
    return d ? d.getTime() >= semanaAtras : false
  }).length
  const fechadasSemana = fechadas.filter((t) => {
    const d = paraData(t.fechada_em)
    return d ? d.getTime() >= semanaAtras : false
  }).length

  const leadTimes: number[] = []
  let aderentes = 0
  let comPrazo = 0
  for (const t of fechadas) {
    const c = paraData(t.criada_em)
    const f = paraData(t.fechada_em)
    if (c && f) leadTimes.push((f.getTime() - c.getTime()) / 86400000)
    if (t.prazo) {
      comPrazo++
      if (t.aderente_prazo) aderentes++
    }
  }

  const faixas = { '0-30': 0, '31-90': 0, '>90': 0, sem_prazo: 0 }
  let semDescricao = 0
  let paradas30 = 0
  let idadeSoma = 0
  let idadeBase = 0
  const porResp: Record<string, number> = {}
  let reabertas = 0
  let vencidas = 0

  for (const t of abertasList) {
    if (
      t.faixa_aging === '0-30' ||
      t.faixa_aging === '31-90' ||
      t.faixa_aging === '>90' ||
      t.faixa_aging === 'sem_prazo'
    ) {
      faixas[t.faixa_aging]++
    } else if (t.prazo) faixas['0-30']++
    else faixas.sem_prazo++

    if (!t.tem_descricao) semDescricao++
    if (t.dias_parada > 30) paradas30++
    if (t.faixa_aging !== 'sem_prazo' && t.aging_dias > 0) {
      idadeSoma += t.aging_dias
      idadeBase++
    }
    const chave = String(t.responsavel_id)
    porResp[chave] = (porResp[chave] || 0) + 1
    if (t.ja_fechou) reabertas++
    const p = paraData(t.prazo)
    if (p && p.getTime() < Date.now()) vencidas++
  }

  let maiorId = ''
  let maiorQtd = 0
  for (const [k, v] of Object.entries(porResp)) {
    if (v > maiorQtd) {
      maiorQtd = v
      maiorId = k
    }
  }
  const maiorTarefa = abertasList.find((t) => String(t.responsavel_id) === maiorId)

  return {
    abertas: abertasList.length,
    wip,
    criadasPeriodo: tarefas.filter((t) => paraData(t.criada_em)).length,
    fechadasPeriodo: fechadas.length,
    throughputSemana: fechadasSemana,
    backlogDelta: criadasSemana - fechadasSemana,
    leadTimeMediano: mediana(leadTimes),
    aderencia: pct(aderentes, comPrazo),
    aderenciaBase: comPrazo,
    aging: [
      { faixa: '0-30 dias', qtd: faixas['0-30'] },
      { faixa: '31-90 dias', qtd: faixas['31-90'] },
      { faixa: '>90 dias', qtd: faixas['>90'] },
      { faixa: 'Sem prazo', qtd: faixas.sem_prazo },
    ],
    agingMedio: idadeBase ? Math.round(idadeSoma / idadeBase) : null,
    semPrazo: faixas.sem_prazo,
    semDescricaoPct: pct(semDescricao, abertasList.length),
    concentracaoPct: pct(maiorQtd, abertasList.length),
    maiorResponsavel: maiorTarefa?.responsavel_nome || '—',
    maiorResponsavelQtd: maiorQtd,
    paradas30,
    reabertas,
    vencidas,
    totalTarefas: tarefas.length,
    fechadasTotal: fechadas.length,
  }
}

export type CargaResponsavel = {
  id: number
  nome: string
  abertas: number
  wip: number
  vencidas: number
  fechadas30: number
  total: number
  idadeMediana: number | null
}

export function cargaPorResponsavel(tarefas: Tarefa[]): CargaResponsavel[] {
  const mapa = new Map<number, CargaResponsavel & { idades: number[] }>()
  const limite30 = Date.now() - 30 * 86400000
  for (const t of tarefas) {
    let reg = mapa.get(t.responsavel_id)
    if (!reg) {
      reg = {
        id: t.responsavel_id,
        nome: t.responsavel_nome || `Usuário ${t.responsavel_id}`,
        abertas: 0,
        wip: 0,
        vencidas: 0,
        fechadas30: 0,
        total: 0,
        idadeMediana: null,
        idades: [],
      }
      mapa.set(t.responsavel_id, reg)
    }
    reg.total++
    if (t.aberta) {
      reg.abertas++
      if (t.status === 2 || t.status === 3 || t.status === 4) reg.wip++
      const p = paraData(t.prazo)
      if (p && p.getTime() < Date.now()) reg.vencidas++
      if (t.aging_dias > 0) reg.idades.push(t.aging_dias)
    } else {
      const f = paraData(t.fechada_em)
      if (f && f.getTime() >= limite30) reg.fechadas30++
    }
  }
  return [...mapa.values()]
    .map((r) => ({
      id: r.id,
      nome: r.nome,
      abertas: r.abertas,
      wip: r.wip,
      vencidas: r.vencidas,
      fechadas30: r.fechadas30,
      total: r.total,
      idadeMediana: mediana(r.idades),
    }))
    .sort((a, b) => b.abertas - a.abertas)
}

export function tarefasDeRisco(tarefas: Tarefa[], minimoDias = 90): Tarefa[] {
  return tarefas
    .filter(
      (t) =>
        t.aberta &&
        (t.aging_dias >= minimoDias || t.faixa_aging === '>90') &&
        t.faixa_aging !== 'sem_prazo',
    )
    .sort((a, b) => b.aging_dias - a.aging_dias)
}

export async function carregarTudo() {
  const [tarefas, projetos, snapshots, logs] = await Promise.all([
    pb.collection('bhc_tarefas').getFullList<Tarefa>({ sort: '-aging_dias', requestKey: null }),
    pb.collection('bhc_projetos').getFullList<Projeto>({ sort: 'nome', requestKey: null }),
    pb.collection('bhc_snapshots').getFullList<Snapshot>({ sort: 'data', requestKey: null }),
    pb.collection('bhc_sync_log').getFullList<SyncLog>({ sort: '-iniciado_em', requestKey: null }),
  ])
  return { tarefas, projetos, snapshots, logs }
}
