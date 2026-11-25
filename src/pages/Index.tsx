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
  type Projeto,
  type Snapshot,
  type Tarefa,
  cargas,
  carregarDados,
  coletadoEm,
  dataHora,
  diaMesAno,
  dispararSync,
  numero,
  pct,
  resumir,
  serieConsolidada,
} from '@/lib/bi'

const PERIODOS = [
  { valor: '30', nome: 'Últimos 30 dias' },
  { valor: '90', nome: 'Últimos 90 dias' },
  { valor: '180', nome: 'Últimos 180 dias' },
  { valor: '365', nome: 'Últimos 12 meses' },
  { valor: '0', nome: 'Tudo' },
]

const ROTULO_STATUS: Record<number, string> = {
  1: 'Nova',
  2: 'Pendente',
  3: 'Em andamento',
  4: 'Quase concluída',
  5: 'Concluída',
  6: 'Adiada',
  7: 'Recusada',
}

function ms(iso?: string | null): number | null {
  if (!iso) return null
  const t = new Date(String(iso).replace(' ', 'T')).getTime()
  return isNaN(t) ? null : t
}

function Kpi({
  titulo,
  valor,
  detalhe,
  tom = 'neutro',
  icone,
}: {
  titulo: string
  valor: string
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
        <p className={`mt-2 text-2xl font-semibold ${cor}`}>{valor}</p>
        {detalhe && <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>}
      </CardContent>
    </Card>
  )
}

export default function Index() {
  const [tarefas, setTarefas] = useState<Tarefa[]>([])
  const [projetos, setProjetos] = useState<Projeto[]>([])
  const [series, setSeries] = useState<Snapshot[]>([])
  const [logs, setLogs] = useState<
    {
      id: string
      iniciado_em: string
      status: string
      mensagem: string
      tarefas_lidas: number
      duracao_seg: number
      gatilho: string
    }[]
  >([])
  const [carregando, setCarregando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [projeto, setProjeto] = useState('todos')
  const [responsavel, setResponsavel] = useState('todos')
  const [periodo, setPeriodo] = useState('90')

  async function carregar() {
    setCarregando(true)
    try {
      const d = await carregarDados()
      setTarefas(d.tarefas)
      setProjetos(d.projetos)
      setSeries(d.series)
      setLogs(d.logs as typeof logs)
    } catch (err) {
      setAviso(`Falha ao ler o banco do painel: ${String(err)}`)
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    void carregar()
  }, [])

  async function sincronizar() {
    setOcupado(true)
    setAviso(null)
    const r = await dispararSync()
    setAviso(r.mensagem)
    await carregar()
    setOcupado(false)
  }

  const responsaveis = useMemo(() => {
    const m = new Map<number, string>()
    for (const t of tarefas)
      if (t.responsavel_id)
        m.set(t.responsavel_id, t.responsavel_nome || `Usuário ${t.responsavel_id}`)
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
  }, [tarefas])

  const filtradas = useMemo(() => {
    const limite = periodo === '0' ? null : Date.now() - Number(periodo) * 86400000
    return tarefas.filter((t) => {
      if (projeto !== 'todos' && String(t.projeto_group_id) !== projeto) return false
      if (responsavel !== 'todos' && String(t.responsavel_id) !== responsavel) return false
      if (limite) {
        // O período recorta as CONCLUÍDAS (quando saíram).
        // As abertas são retrato de agora: filtrá-las por criação esconderia
        // justamente as tarefas velhas, que são as de risco.
        if (t.aberta) return true
        const f = ms(t.fechada_em)
        if (f === null || f < limite) return false
      }
      return true
    })
  }, [tarefas, projeto, responsavel, periodo])

  const r = useMemo(() => resumir(filtradas), [filtradas])
  const listaCarga = useMemo(
    () => cargas(filtradas).sort((a, b) => b.abertas - a.abertas),
    [filtradas],
  )

  const extras = useMemo(() => {
    const abertas = filtradas.filter((t) => t.aberta)
    const semana = Date.now() - 7 * 86400000
    const criadasSemana = filtradas.filter((t) => {
      const c = ms(t.criada_em)
      return c !== null && c >= semana
    }).length
    const fechadasSemana = filtradas.filter((t) => {
      const f = ms(t.fechada_em)
      return f !== null && f >= semana
    }).length
    const wip = abertas.filter((t) => t.status === 2 || t.status === 3 || t.status === 4).length
    const semDesc = abertas.filter((t) => !t.tem_descricao).length
    const paradas = abertas.filter((t) => (t.dias_parada || 0) > 30).length
    const porResp = new Map<number, number>()
    for (const t of abertas) porResp.set(t.responsavel_id, (porResp.get(t.responsavel_id) || 0) + 1)
    let maiorId = 0
    let maiorQtd = 0
    porResp.forEach((v, k) => {
      if (v > maiorQtd) {
        maiorQtd = v
        maiorId = k
      }
    })
    const maior = abertas.find((t) => t.responsavel_id === maiorId)
    return {
      wip,
      criadasSemana,
      fechadasSemana,
      backlog: criadasSemana - fechadasSemana,
      semDescPct: abertas.length ? Math.round((semDesc / abertas.length) * 1000) / 10 : null,
      paradas,
      concentracao: abertas.length ? Math.round((maiorQtd / abertas.length) * 1000) / 10 : null,
      maiorNome: maior?.responsavel_nome || '—',
      maiorQtd,
    }
  }, [filtradas])

  const aging = useMemo(
    () => [
      {
        faixa: '0-30 dias',
        qtd: filtradas.filter((t) => t.aberta && t.faixa_aging === '0-30').length,
      },
      {
        faixa: '31-90 dias',
        qtd: filtradas.filter((t) => t.aberta && t.faixa_aging === '31-90').length,
      },
      {
        faixa: '>90 dias',
        qtd: filtradas.filter((t) => t.aberta && t.faixa_aging === '>90').length,
      },
      {
        faixa: 'Sem prazo',
        qtd: filtradas.filter((t) => t.aberta && t.faixa_aging === 'sem_prazo').length,
      },
    ],
    [filtradas],
  )

  const risco = useMemo(
    () =>
      filtradas
        .filter((t) => t.aberta && t.faixa_aging === '>90')
        .sort((a, b) => (b.aging_dias || 0) - (a.aging_dias || 0)),
    [filtradas],
  )

  const serie = useMemo(() => serieConsolidada(series), [series])
  const ultima = useMemo(() => coletadoEm(tarefas, logs, projetos), [tarefas, logs, projetos])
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
              <p>Dados coletados</p>
              <p className="font-medium text-white">{ultima ? dataHora(ultima) : 'nunca'}</p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={carregar}
              disabled={carregando || ocupado}
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button size="sm" onClick={sincronizar} disabled={carregando || ocupado}>
              <RefreshCw className={`mr-2 h-4 w-4 ${ocupado ? 'animate-spin' : ''}`} />
              {ocupado ? 'Sincronizando…' : 'Sincronizar agora'}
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
            <Select value={projeto} onValueChange={setProjeto}>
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
            <Select value={responsavel} onValueChange={setResponsavel}>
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
            <Select value={periodo} onValueChange={setPeriodo}>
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
              {carregando ? 'Carregando…' : `${numero(filtradas.length)} tarefas no filtro`}
            </div>
          </div>
        </div>

        {tarefas.length === 0 && !carregando ? (
          <Card>
            <CardContent className="py-16 text-center">
              <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-amber-500" />
              <p className="font-medium">Ainda não há tarefas sincronizadas.</p>
              <p className="mx-auto mt-1 max-w-lg text-sm text-muted-foreground">
                O painel está pronto e o snapshot diário roda às 03:10 (America/Sao_Paulo). Se a
                próxima execução não trouxer dados, verifique o segredo{' '}
                <code>BITRIX24_WEBHOOK_URL</code> na aba de segredos do backend.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi
                titulo="Tarefas abertas"
                valor={numero(r.abertas)}
                detalhe={`${numero(r.vencidas)} com prazo vencido`}
                icone={<Layers className="h-4 w-4" />}
              />
              <Kpi
                titulo="Em andamento (WIP)"
                valor={numero(extras.wip)}
                detalhe="pendente + em andamento + quase"
                icone={<Gauge className="h-4 w-4" />}
                tom={r.abertas && extras.wip > r.abertas * 0.6 ? 'atencao' : 'neutro'}
              />
              <Kpi
                titulo="Throughput 7 dias"
                valor={numero(extras.fechadasSemana)}
                detalhe={`${numero(extras.criadasSemana)} criadas no mesmo período`}
                icone={<Target className="h-4 w-4" />}
                tom="bom"
              />
              <Kpi
                titulo="Backlog (7 dias)"
                valor={extras.backlog > 0 ? `+${numero(extras.backlog)}` : numero(extras.backlog)}
                detalhe={extras.backlog > 0 ? 'entrou mais do que saiu' : 'saiu mais do que entrou'}
                icone={
                  extras.backlog > 0 ? (
                    <TrendingUp className="h-4 w-4" />
                  ) : (
                    <TrendingDown className="h-4 w-4" />
                  )
                }
                tom={extras.backlog > 0 ? 'ruim' : 'bom'}
              />
              <Kpi
                titulo="Lead time mediano"
                valor={r.leadMediano === null ? '—' : `${numero(r.leadMediano, 0)} d`}
                detalhe={`${numero(r.leadBase)} concluídas na base`}
                icone={<Clock className="h-4 w-4" />}
              />
              <Kpi
                titulo="Aderência ao prazo"
                valor={pct(r.aderencia)}
                detalhe={`${numero(r.aderenciaBase)} concluídas com prazo`}
                icone={<Target className="h-4 w-4" />}
                tom={
                  r.aderencia === null
                    ? 'neutro'
                    : r.aderencia >= 80
                      ? 'bom'
                      : r.aderencia >= 60
                        ? 'atencao'
                        : 'ruim'
                }
              />
              <Kpi
                titulo="Idade mediana das abertas"
                valor={r.idadeMediana === null ? '—' : `${numero(r.idadeMediana, 0)} d`}
                detalhe={`${numero(extras.paradas)} paradas há +30 dias`}
                icone={<Clock className="h-4 w-4" />}
              />
              <Kpi
                titulo="Sem prazo definido"
                valor={numero(r.semPrazo)}
                detalhe={`${pct(extras.semDescPct)} das abertas sem descrição`}
                icone={<AlertTriangle className="h-4 w-4" />}
                tom={r.abertas && r.semPrazo > r.abertas * 0.15 ? 'atencao' : 'neutro'}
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
                        <BarChart data={aging}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="faixa" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                          <ReTooltip />
                          <Bar dataKey="qtd" name="Tarefas" radius={[4, 4, 0, 0]}>
                            {aging.map((_, i) => (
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
                          {pct(extras.concentracao)}
                          {extras.maiorNome !== '—' && (
                            <span className="ml-2 font-normal text-muted-foreground">
                              {extras.maiorNome} ({extras.maiorQtd})
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-md border px-3 py-2">
                        <span className="text-sm">Abertas sem descrição</span>
                        <span className="text-sm font-semibold">{pct(extras.semDescPct)}</span>
                      </div>
                      <div className="flex items-center justify-between rounded-md border px-3 py-2">
                        <span className="text-sm">Paradas há mais de 30 dias</span>
                        <span className="text-sm font-semibold">{numero(extras.paradas)}</span>
                      </div>
                      <div className="flex items-center justify-between rounded-md border px-3 py-2">
                        <span className="text-sm">Retrabalho (reabertas)</span>
                        <span className="text-sm font-semibold">{numero(r.reabertas)}</span>
                      </div>
                      <div className="flex items-center justify-between rounded-md border px-3 py-2">
                        <span className="text-sm">Abertas há mais de 90 dias</span>
                        <span className="text-sm font-semibold text-red-600">
                          {numero(r.acima90)}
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
                    <CardDescription>Abertas e vencidas por pessoa no filtro atual</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={listaCarga.slice(0, 10)}
                          layout="vertical"
                          margin={{ left: 24 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                          <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                          <YAxis
                            type="category"
                            dataKey="nome"
                            width={130}
                            tick={{ fontSize: 11 }}
                          />
                          <ReTooltip />
                          <Legend />
                          <Bar
                            dataKey="abertas"
                            name="Abertas"
                            fill="#0F172A"
                            radius={[0, 4, 4, 0]}
                          />
                          <Bar
                            dataKey="vencidas"
                            name="Vencidas"
                            fill="#DC2626"
                            radius={[0, 4, 4, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-4 overflow-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Responsável</TableHead>
                            <TableHead className="text-right">Abertas</TableHead>
                            <TableHead className="text-right">Vencidas</TableHead>
                            <TableHead className="text-right">+90 dias</TableHead>
                            <TableHead className="text-right">Sem prazo</TableHead>
                            <TableHead className="text-right">Concluídas 30d</TableHead>
                            <TableHead className="text-right">Idade mediana</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {listaCarga.map((c) => (
                            <TableRow key={c.id}>
                              <TableCell className="font-medium">{c.nome}</TableCell>
                              <TableCell className="text-right">{c.abertas}</TableCell>
                              <TableCell className="text-right text-red-600">
                                {c.vencidas}
                              </TableCell>
                              <TableCell className="text-right">{c.acima90}</TableCell>
                              <TableCell className="text-right">{c.semPrazo}</TableCell>
                              <TableCell className="text-right">{c.fechadas30}</TableCell>
                              <TableCell className="text-right">
                                {c.idadeMediana === null ? '—' : `${numero(c.idadeMediana, 0)} d`}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="risco">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <AlertTriangle className="h-4 w-4 text-red-600" /> Tarefas de risco (&gt;90
                      dias)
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
                              const p = ms(t.prazo)
                              const vencida = p !== null && p < Date.now()
                              return (
                                <TableRow key={t.id}>
                                  <TableCell className="text-muted-foreground">
                                    {t.id_bitrix}
                                  </TableCell>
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
                                      diaMesAno(t.prazo)
                                    ) : (
                                      <span className="text-muted-foreground">sem prazo</span>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-right">{t.dias_parada} d</TableCell>
                                  <TableCell>
                                    <Badge variant={vencida ? 'destructive' : 'secondary'}>
                                      {vencida
                                        ? 'Vencida'
                                        : ROTULO_STATUS[t.status] || t.status_rotulo}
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
                      Um ponto por dia sincronizado — a série cresce a cada execução
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {serie.length < 2 ? (
                      <div className="rounded-md border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
                        A série histórica começa a aparecer a partir do segundo dia de
                        sincronização. Hoje há {serie.length} ponto{serie.length === 1 ? '' : 's'}{' '}
                        registrado{serie.length === 1 ? '' : 's'}.
                      </div>
                    ) : (
                      <div className="h-72">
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
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Histórico de sincronizações</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {logs.length === 0 ? (
                      <p className="py-6 text-center text-sm text-muted-foreground">
                        Nenhuma sincronização registrada ainda.
                      </p>
                    ) : (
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
                              <TableCell>{dataHora(l.iniciado_em)}</TableCell>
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
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </>
        )}

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Fonte: Bitrix24 do Grupo BHC (webhook REST, somente leitura) · snapshot diário às 03:10
          (America/Sao_Paulo) · {projetos.length} projetos monitorados
        </p>
      </main>
    </div>
  )
}
