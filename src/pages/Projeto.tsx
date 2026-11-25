/* Detalhe de um projeto: KPIs, aging, fila por status e a tabela de risco. */
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Clock, Gauge, Layers, Target } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Procedencia, SemDados } from '@/components/EstadoVazio'
import {
  type Projeto,
  type Tarefa,
  carregarDados,
  coletadoEm,
  dataHora,
  diaMesAno,
  numero,
  pct,
  resumir,
} from '@/lib/bi'

function ms(iso?: string | null): number | null {
  if (!iso) return null
  const t = new Date(String(iso).replace(' ', 'T')).getTime()
  return isNaN(t) ? null : t
}

const ROTULO: Record<number, string> = {
  1: 'Nova',
  2: 'Pendente',
  3: 'Em andamento',
  4: 'Quase concluída',
  5: 'Concluída',
  6: 'Adiada',
  7: 'Recusada',
}

export default function Projeto() {
  const { group } = useParams()
  const gid = Number(group)
  const [tarefasTodas, setTarefas] = useState<Tarefa[]>([])
  const [projetos, setProjetos] = useState<Projeto[]>([])
  const [logs, setLogs] = useState<{ id: string; iniciado_em: string }[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      try {
        const d = await carregarDados()
        setTarefas(d.tarefas)
        setProjetos(d.projetos)
        setLogs(d.logs as typeof logs)
      } catch (e) {
        setErro(String(e))
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  const tarefas = useMemo(
    () => tarefasTodas.filter((t) => t.projeto_group_id === gid),
    [tarefasTodas, gid],
  )
  const r = useMemo(() => resumir(tarefas), [tarefas])
  const nome =
    projetos.find((p) => p.group_id === gid)?.nome || tarefas[0]?.projeto_nome || `Projeto ${gid}`

  const aging = useMemo(
    () => [
      {
        faixa: '0-30 dias',
        qtd: tarefas.filter((t) => t.aberta && t.faixa_aging === '0-30').length,
      },
      {
        faixa: '31-90 dias',
        qtd: tarefas.filter((t) => t.aberta && t.faixa_aging === '31-90').length,
      },
      { faixa: '>90 dias', qtd: tarefas.filter((t) => t.aberta && t.faixa_aging === '>90').length },
      {
        faixa: 'Sem prazo',
        qtd: tarefas.filter((t) => t.aberta && t.faixa_aging === 'sem_prazo').length,
      },
    ],
    [tarefas],
  )

  const porStatus = useMemo(() => {
    const m = new Map<number, number>()
    for (const t of tarefas) if (t.aberta) m.set(t.status, (m.get(t.status) || 0) + 1)
    return [...m.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([s, q]) => ({ status: ROTULO[s] || String(s), qtd: q }))
  }, [tarefas])

  const risco = useMemo(
    () =>
      tarefas
        .filter((t) => t.aberta && t.faixa_aging === '>90')
        .sort((a, b) => b.aging_dias - a.aging_dias),
    [tarefas],
  )

  const semPrazoLista = useMemo(
    () =>
      tarefas
        .filter((t) => t.aberta && t.faixa_aging === 'sem_prazo')
        .sort((a, b) => b.aging_dias - a.aging_dias),
    [tarefas],
  )

  const coletado = coletadoEm(tarefasTodas, logs as never, projetos)

  if (carregando) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-muted-foreground">
        Carregando…
      </main>
    )
  }

  if (tarefas.length === 0) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <Link
          to="/portfolio"
          className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Portfólio
        </Link>
        <SemDados
          titulo={`Aguardando a primeira sincronização do projeto ${gid}`}
          descricao="Este projeto não tem tarefas gravadas no painel ainda. Assim que a coleta chegar, os números aparecem aqui — não exibimos zero sem explicação."
          erro={erro}
        />
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Link
        to="/portfolio"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Portfólio
      </Link>

      <div className="mb-5">
        <h1 className="text-xl font-semibold">{nome}</h1>
        <p className="text-sm text-muted-foreground">
          Grupo {gid} · {numero(tarefas.length)} tarefas · {numero(r.abertas)} abertas
        </p>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Abertas</p>
            <p className="mt-1 text-2xl font-semibold">{numero(r.abertas)}</p>
            <p className="text-xs text-muted-foreground">{numero(r.vencidas)} com prazo vencido</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Sem prazo</p>
            <p className="mt-1 text-2xl font-semibold text-amber-600">{numero(r.semPrazo)}</p>
            <p className="text-xs text-muted-foreground">
              {pct(r.abertas ? (r.semPrazo / r.abertas) * 100 : null)} da fila
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Aderência ao prazo
            </p>
            <p className="mt-1 text-2xl font-semibold">{pct(r.aderencia)}</p>
            <p className="text-xs text-muted-foreground">
              {numero(r.aderenciaBase)} concluídas com prazo
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Lead time mediano
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {r.leadMediano === null ? '—' : `${numero(r.leadMediano, 0)} d`}
            </p>
            <p className="text-xs text-muted-foreground">criação → conclusão</p>
          </CardContent>
        </Card>
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Aging das abertas</CardTitle>
            <CardDescription>Faixa por tempo desde a criação</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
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
                        i === 3 ? '#94A3B8' : i === 2 ? '#DC2626' : i === 1 ? '#F59E0B' : '#2563EB'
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
            <CardTitle className="text-base">Fila por status</CardTitle>
            <CardDescription>Situação das tarefas abertas</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={porStatus} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                <YAxis type="category" dataKey="status" width={110} tick={{ fontSize: 11 }} />
                <ReTooltip />
                <Bar dataKey="qtd" name="Tarefas" fill="#0F172A" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card className="mb-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-4 w-4 text-red-600" /> Tarefas de risco — abertas há mais de
            90 dias
          </CardTitle>
          <CardDescription>{risco.length} tarefas nesta condição</CardDescription>
        </CardHeader>
        <CardContent>
          {risco.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhuma tarefa acima de 90 dias neste projeto.
            </p>
          ) : (
            <div className="max-h-96 overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Tarefa</TableHead>
                    <TableHead>Responsável</TableHead>
                    <TableHead className="text-right">Aberta há</TableHead>
                    <TableHead>Prazo</TableHead>
                    <TableHead className="text-right">Parada há</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {risco.map((t) => {
                    const p = ms(t.prazo)
                    return (
                      <TableRow key={t.id}>
                        <TableCell className="text-muted-foreground">{t.id_bitrix}</TableCell>
                        <TableCell className="max-w-[24rem] truncate font-medium" title={t.titulo}>
                          {t.titulo}
                        </TableCell>
                        <TableCell>{t.responsavel_nome || '—'}</TableCell>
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
                          <Badge
                            variant={p !== null && p < Date.now() ? 'destructive' : 'secondary'}
                          >
                            {p !== null && p < Date.now()
                              ? 'Vencida'
                              : ROTULO[t.status] || t.status_rotulo}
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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-amber-600" /> Sem prazo definido
          </CardTitle>
          <CardDescription>
            {semPrazoLista.length} tarefas sem prazo — elas não entram em nenhuma faixa de aging e
            por isso precisam ser olhadas à parte
          </CardDescription>
        </CardHeader>
        <CardContent>
          {semPrazoLista.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Todas as tarefas abertas têm prazo definido.
            </p>
          ) : (
            <div className="max-h-80 overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Tarefa</TableHead>
                    <TableHead>Responsável</TableHead>
                    <TableHead className="text-right">Aberta há</TableHead>
                    <TableHead className="text-right">Parada há</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {semPrazoLista.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="text-muted-foreground">{t.id_bitrix}</TableCell>
                      <TableCell className="max-w-[24rem] truncate font-medium" title={t.titulo}>
                        {t.titulo}
                      </TableCell>
                      <TableCell>{t.responsavel_nome || '—'}</TableCell>
                      <TableCell className="text-right">{t.aging_dias} d</TableCell>
                      <TableCell className="text-right">{t.dias_parada} d</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Procedencia coletadoEm={coletado} />
    </main>
  )
}
