/* Painel de BI — tarefas, projetos e equipes do Bitrix24 (Grupo BHC).
   Leitura apenas: nada aqui escreve no Bitrix. */
import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Clock,
  Gauge,
  Layers,
  RefreshCw,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import pb from '@/lib/pocketbase/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  type Filtros,
  type Projeto,
  type Snapshot,
  type SyncLog,
  type Tarefa,
  PERIODOS,
  STATUS_ROTULO,
  calcular,
  cargaPorResponsavel,
  carregarTudo,
  filtrarTarefas,
  fmtData,
  fmtDataHora,
  paraData,
  tarefasDeRisco,
} from '@/lib/bi'

const CORES = ['#0F172A', '#2563EB', '#F59E0B', '#DC2626', '#059669']

function Numero({
  valor,
  sufixo = '',
  vazio = '—',
}: {
  valor: number | null
  sufixo?: string
  vazio?: string
}) {
  if (valor === null || valor === undefined)
    return <span className="text-muted-foreground">{vazio}</span>
  const txt = Number.isInteger(valor)
    ? valor.toLocaleString('pt-BR')
    : valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  return (
    <span>
      {txt}
      {sufixo}
    </span>
  )
}

function Kpi({
  titulo,
  valor,
  sufixo,
  detalhe,
  tom = 'neutro',
  icone,
}: {
  titulo: string
  valor: number | null
  sufixo?: string
  detalhe?: string
  tom?: 'neutro' | 'bom' | 'atencao' | 'ruim'
  icone: React.ReactNode
}) {
  const cor =
    tom === 'ruim'
      ? 'text-red-600'
      : tom === 'atencao'
        ? 'text-amber-600'
        : tom === 'bom'
          ? 'text-emerald-600'
          : 'text-slate-900'
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {titulo}
          </p>
          <span className="text-muted-foreground">{icone}</span>
        </div>
        <p className={`mt-2 text-2xl font-semibold ${cor}`}>
          <Numero valor={valor} sufixo={sufixo} />
        </p>
        {detalhe && <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>}
      </CardContent>
    </Card>
  )
}

export default function Index() {
  const [tarefas, setTarefas] = useState<Tarefa[]>([])
  const [projetos, setProjetos] = useState<Projeto[]>([])
  const [snapshots, setSnapshots] = useState<Snapshot[]>([])
  const [logs, setLogs] = useState<SyncLog[]>([])
  const [carregando, setCarregando] = useState(true)
  const [sincronizando, setSincronizando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [filtros, setFiltros] = useState<Filtros>({
    projeto: 'todos',
    responsavel: 'todos',
    periodo: '90',
  })

  async function carregar() {
    setCarregando(true)
    try {
      const dados = await carregarTudo()
      setTarefas(dados.tarefas)
      setProjetos(dados.projetos)
      setSnapshots(dados.snapshots)
      setLogs(dados.logs)
    } catch (err) {
      setAviso(`Falha ao ler o banco do painel: ${String(err)}`)
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    void carregar()
  }, [])

  async function recarregar() {
    setSincronizando(true)
    setAviso(null)
    await carregar()
    setSincronizando(false)
  }

  /** Lê o Bitrix agora (mesmo corpo do cron diário). Não escreve nada no Bitrix. */
  async function sincronizar() {
    setSincronizando(true)
    setAviso(null)
    try {
      const r = await pb.send('/backend/v1/bhc-sync', { method: 'POST' })
      setAviso(r?.mensagem || 'Sincronização executada.')
      await carregar()
    } catch (err) {
      setAviso(`Não foi possível sincronizar: ${String(err)}`)
    } finally {
      setSincronizando(false)
    }
  }

  const responsaveis = useMemo(() => {
    const mapa = new Map<number, string>()
    for (const t of tarefas) {
      if (t.responsavel_id)
        mapa.set(t.responsavel_id, t.responsavel_nome || `Usuário ${t.responsavel_id}`)
    }
    return [...mapa.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [tarefas])

  const filtradas = useMemo(() => filtrarTarefas(tarefas, filtros), [tarefas, filtros])
  const kpi = useMemo(() => calcular(filtradas), [filtradas])
  const carga = useMemo(() => cargaPorResponsavel(filtradas), [filtradas])
  const risco = useMemo(() => tarefasDeRisco(filtradas, 90), [filtradas])

  const serie = useMemo(() => {
    const gid = filtros.projeto === 'todos' ? 0 : Number(filtros.projeto)
    const doProjeto = snapshots
      .filter((s) => s.projeto_group_id === gid)
      .sort((a, b) => (paraData(a.data)?.getTime() || 0) - (paraData(b.data)?.getTime() || 0))
    return doProjeto.map((s) => ({
      dia: fmtData(s.data),
      abertas: s.abertas,
      fechadas: s.fechadas_semana,
      criadas: s.criadas_semana,
      backlog: s.backlog_delta,
      lead: s.lead_time_mediano,
      aderencia: s.aderencia_pct,
    }))
  }, [snapshots, filtros.projeto])

  const ultimoLog = logs[0]

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b bg-[#0F172A] px-4 py-4 text-white sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold">Painel de BI — Bitrix24</h1>
            <p className="text-xs text-slate-300">
              Grupo BHC · tarefas, projetos e equipes · somente leitura
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right text-xs text-slate-300">
              <p>Última sincronização</p>
              <p className="font-medium text-white">
                {ultimoLog ? fmtDataHora(ultimoLog.iniciado_em) : 'nunca'}
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={recarregar} disabled={sincronizando}>
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button size="sm" onClick={sincronizar} disabled={sincronizando}>
              <RefreshCw className={`mr-2 h-4 w-4 ${sincronizando ? 'animate-spin' : ''}`} />
              {sincronizando ? 'Sincronizando…' : 'Sincronizar agora'}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {aviso && (
          <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {aviso}
          </div>
        )}

        {ultimoLog && ultimoLog.status !== 'ok' && (
          <div className="mb-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
            <strong>Última sincronização com problema:</strong> {ultimoLog.mensagem}
          </div>
        )}

        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Projeto</label>
            <Select
              value={filtros.projeto}
              onValueChange={(v) => setFiltros((f) => ({ ...f, projeto: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os projetos</SelectItem>
                {projetos.map((p) => (
                  <SelectItem key={p.group_id} value={String(p.group_id)}>
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Responsável
            </label>
            <Select
              value={filtros.responsavel}
              onValueChange={(v) => setFiltros((f) => ({ ...f, responsavel: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                {responsaveis.map(([id, nome]) => (
                  <SelectItem key={id} value={String(id)}>
                    {nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Período</label>
            <Select
              value={filtros.periodo}
              onValueChange={(v) => setFiltros((f) => ({ ...f, periodo: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIODOS.map((p) => (
                  <SelectItem key={p.valor} value={p.valor}>
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <div className="w-full rounded-md border bg-white px-3 py-2 text-xs text-muted-foreground">
              {carregando
                ? 'Carregando…'
                : `${kpi.totalTarefas.toLocaleString('pt-BR')} tarefas no filtro`}
            </div>
          </div>
        </div>

        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi
            titulo="Tarefas abertas"
            valor={kpi.abertas}
            detalhe={`${kpi.vencidas} com prazo vencido`}
            icone={<Layers className="h-4 w-4" />}
          />
          <Kpi
            titulo="Em andamento (WIP)"
            valor={kpi.wip}
            detalhe="pendente + em andamento + quase"
            icone={<Gauge className="h-4 w-4" />}
            tom={kpi.wip > kpi.abertas * 0.6 ? 'atencao' : 'neutro'}
          />
          <Kpi
            titulo="Throughput 7 dias"
            valor={kpi.throughputSemana}
            detalhe="concluídas na semana"
            icone={<Target className="h-4 w-4" />}
            tom="bom"
          />
          <Kpi
            titulo="Backlog (7 dias)"
            valor={kpi.backlogDelta}
            detalhe={kpi.backlogDelta > 0 ? 'entrou mais do que saiu' : 'saiu mais do que entrou'}
            icone={
              kpi.backlogDelta > 0 ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )
            }
            tom={kpi.backlogDelta > 0 ? 'ruim' : 'bom'}
          />
          <Kpi
            titulo="Lead time mediano"
            valor={kpi.leadTimeMediano}
            sufixo=" d"
            detalhe="criação → conclusão"
            icone={<Clock className="h-4 w-4" />}
          />
          <Kpi
            titulo="Aderência ao prazo"
            valor={kpi.aderencia}
            sufixo="%"
            detalhe={`${kpi.aderenciaBase} concluídas com prazo`}
            icone={<Target className="h-4 w-4" />}
            tom={
              kpi.aderencia === null
                ? 'neutro'
                : kpi.aderencia >= 80
                  ? 'bom'
                  : kpi.aderencia >= 60
                    ? 'atencao'
                    : 'ruim'
            }
          />
          <Kpi
            titulo="Aging médio das abertas"
            valor={kpi.agingMedio}
            sufixo=" d"
            detalhe="dias desde a criação"
            icone={<Clock className="h-4 w-4" />}
          />
          <Kpi
            titulo="Sem prazo definido"
            valor={kpi.semPrazo}
            detalhe={`${kpi.semDescricaoPct ?? 0}% das abertas sem descrição`}
            icone={<AlertTriangle className="h-4 w-4" />}
            tom={kpi.semPrazo > kpi.abertas * 0.15 ? 'atencao' : 'neutro'}
          />
        </div>

        <Tabs defaultValue="visao" className="space-y-4">
          <TabsList>
            <TabsTrigger value="visao">Visão geral</TabsTrigger>
            <TabsTrigger value="equipe">Equipe</TabsTrigger>
            <TabsTrigger value="risco">Risco ({risco.length})</TabsTrigger>
            <TabsTrigger value="serie">Série histórica</TabsTrigger>
          </TabsList>

          <TabsContent value="visao" className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Aging das tarefas abertas</CardTitle>
                  <CardDescription>Há quanto tempo estão abertas, por faixa</CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={kpi.aging}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="faixa" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                      <ReTooltip />
                      <Bar dataKey="qtd" name="Tarefas" radius={[4, 4, 0, 0]}>
                        {kpi.aging.map((_, i) => (
                          <Cell
                            key={i}
                            fill={
                              i === 3
                                ? '#94A3B8'
                                : i === 2
                                  ? '#DC2626'
                                  : i === 1
                                    ? '#F59E0B'
                                    : '#2563EB'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Qualidade da fila</CardTitle>
                  <CardDescription>O que atrapalha a gestão hoje</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between rounded-md border px-3 py-2">
                    <span className="text-sm">Concentração no maior responsável</span>
                    <span className="text-sm font-semibold">
                      <Numero valor={kpi.concentracaoPct} sufixo="%" />
                      {kpi.maiorResponsavel !== '—' && (
                        <span className="ml-2 font-normal text-muted-foreground">
                          {kpi.maiorResponsavel} ({kpi.maiorResponsavelQtd})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-md border px-3 py-2">
                    <span className="text-sm">Tarefas abertas sem descrição</span>
                    <span className="text-sm font-semibold">
                      <Numero valor={kpi.semDescricaoPct} sufixo="%" />
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-md border px-3 py-2">
                    <span className="text-sm">Paradas há mais de 30 dias</span>
                    <span className="text-sm font-semibold">{kpi.paradas30}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-md border px-3 py-2">
                    <span className="text-sm">Retrabalho (reabertas)</span>
                    <span className="text-sm font-semibold">{kpi.reabertas}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-md border px-3 py-2">
                    <span className="text-sm">Abertas há mais de 90 dias</span>
                    <span className="text-sm font-semibold text-red-600">
                      {kpi.aging.find((a) => a.faixa === '>90 dias')?.qtd ?? 0}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="equipe" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="h-4 w-4" /> Carga por responsável
                </CardTitle>
                <CardDescription>
                  Abertas, vencidas e concluídas nos últimos 30 dias
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={carga.slice(0, 10)} layout="vertical" margin={{ left: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                      <YAxis type="category" dataKey="nome" width={130} tick={{ fontSize: 11 }} />
                      <ReTooltip />
                      <Legend />
                      <Bar dataKey="abertas" name="Abertas" fill="#0F172A" radius={[0, 4, 4, 0]} />
                      <Bar
                        dataKey="vencidas"
                        name="Vencidas"
                        fill="#DC2626"
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <Table className="mt-4">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Responsável</TableHead>
                      <TableHead className="text-right">Abertas</TableHead>
                      <TableHead className="text-right">WIP</TableHead>
                      <TableHead className="text-right">Vencidas</TableHead>
                      <TableHead className="text-right">Concluídas 30d</TableHead>
                      <TableHead className="text-right">Idade mediana</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {carga.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{c.nome}</TableCell>
                        <TableCell className="text-right">{c.abertas}</TableCell>
                        <TableCell className="text-right">{c.wip}</TableCell>
                        <TableCell className="text-right text-red-600">{c.vencidas}</TableCell>
                        <TableCell className="text-right">{c.fechadas30}</TableCell>
                        <TableCell className="text-right">
                          <Numero valor={c.idadeMediana} sufixo=" d" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="risco">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="h-4 w-4 text-red-600" /> Tarefas de risco (&gt;90 dias)
                </CardTitle>
                <CardDescription>
                  {risco.length} tarefas abertas há mais de 90 dias no filtro atual
                </CardDescription>
              </CardHeader>
              <CardContent>
                {risco.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Nenhuma tarefa acima de 90 dias com o filtro atual.
                  </p>
                ) : (
                  <div className="max-h-[32rem] overflow-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>#</TableHead>
                          <TableHead>Tarefa</TableHead>
                          <TableHead>Responsável</TableHead>
                          <TableHead>Projeto</TableHead>
                          <TableHead className="text-right">Aberta há</TableHead>
                          <TableHead>Prazo</TableHead>
                          <TableHead className="text-right">Parada há</TableHead>
                          <TableHead>Situação</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {risco.map((t) => {
                          const p = paraData(t.prazo)
                          const vencida = p ? p.getTime() < Date.now() : false
                          return (
                            <TableRow key={t.id}>
                              <TableCell className="text-muted-foreground">{t.id_bitrix}</TableCell>
                              <TableCell
                                className="max-w-[22rem] truncate font-medium"
                                title={t.titulo}
                              >
                                {t.titulo}
                              </TableCell>
                              <TableCell>{t.responsavel_nome || '—'}</TableCell>
                              <TableCell className="text-muted-foreground">
                                {t.projeto_nome}
                              </TableCell>
                              <TableCell className="text-right font-semibold text-red-600">
                                {t.aging_dias} d
                              </TableCell>
                              <TableCell>
                                {t.prazo ? (
                                  fmtData(t.prazo)
                                ) : (
                                  <span className="text-muted-foreground">sem prazo</span>
                                )}
                              </TableCell>
                              <TableCell className="text-right">{t.dias_parada} d</TableCell>
                              <TableCell>
                                <Badge variant={vencida ? 'destructive' : 'secondary'}>
                                  {vencida ? 'Vencida' : STATUS_ROTULO[t.status] || t.status_rotulo}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="serie" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Tendência diária</CardTitle>
                <CardDescription>
                  Um ponto por dia sincronizado — a série cresce a cada execução do snapshot
                </CardDescription>
              </CardHeader>
              <CardContent>
                {serie.length < 2 ? (
                  <div className="rounded-md border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
                    Ainda não há série histórica: ela começa a aparecer a partir do segundo dia de
                    sincronização. Hoje já existe {serie.length} ponto registrado.
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={serie}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="dia" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                          <ReTooltip />
                          <Legend />
                          <Line
                            type="monotone"
                            dataKey="abertas"
                            name="Abertas"
                            stroke="#0F172A"
                            strokeWidth={2}
                            dot={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="criadas"
                            name="Criadas 7d"
                            stroke="#F59E0B"
                            strokeWidth={2}
                            dot={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="fechadas"
                            name="Concluídas 7d"
                            stroke="#059669"
                            strokeWidth={2}
                            dot={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={serie}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="dia" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <ReTooltip />
                          <Legend />
                          <Line
                            type="monotone"
                            dataKey="lead"
                            name="Lead time (dias)"
                            stroke="#2563EB"
                            strokeWidth={2}
                            dot={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="aderencia"
                            name="Aderência (%)"
                            stroke="#7C3AED"
                            strokeWidth={2}
                            dot={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Histórico de sincronizações</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Quando</TableHead>
                      <TableHead>Gatilho</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Tarefas</TableHead>
                      <TableHead className="text-right">Duração</TableHead>
                      <TableHead>Mensagem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.slice(0, 15).map((l) => (
                      <TableRow key={l.id}>
                        <TableCell>{fmtDataHora(l.iniciado_em)}</TableCell>
                        <TableCell className="text-muted-foreground">{l.gatilho}</TableCell>
                        <TableCell>
                          <Badge variant={l.status === 'ok' ? 'secondary' : 'destructive'}>
                            {l.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">{l.tarefas_lidas}</TableCell>
                        <TableCell className="text-right">{l.duracao_seg}s</TableCell>
                        <TableCell
                          className="max-w-[20rem] truncate text-muted-foreground"
                          title={l.mensagem}
                        >
                          {l.mensagem}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Fonte: Bitrix24 do Grupo BHC (webhook REST, somente leitura) · snapshot diário às 03:10
          (America/Sao_Paulo) · {projetos.length} projetos monitorados
        </p>
      </main>
    </div>
  )
}
