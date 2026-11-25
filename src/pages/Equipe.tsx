/* Equipe: carga por responsável, com foco em quem concentra a fila. */
import { useEffect, useMemo, useState } from 'react'
import { Users } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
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
import { Procedencia, SemDados } from '@/components/EstadoVazio'
import { type Projeto, type Tarefa, cargas, carregarDados, coletadoEm, numero, pct } from '@/lib/bi'

export default function Equipe() {
  const [tarefas, setTarefas] = useState<Tarefa[]>([])
  const [projetos, setProjetos] = useState<Projeto[]>([])
  const [logs, setLogs] = useState<{ id: string; iniciado_em: string }[]>([])
  const [projeto, setProjeto] = useState('todos')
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

  const filtradas = useMemo(
    () =>
      projeto === 'todos' ? tarefas : tarefas.filter((t) => String(t.projeto_group_id) === projeto),
    [tarefas, projeto],
  )

  const lista = useMemo(() => cargas(filtradas).sort((a, b) => b.abertas - a.abertas), [filtradas])
  const abertasTotal = useMemo(() => filtradas.filter((t) => t.aberta).length, [filtradas])

  const concentracao = useMemo(() => {
    if (!lista.length || !abertasTotal) return null
    return Math.round((lista[0].abertas / abertasTotal) * 1000) / 10
  }, [lista, abertasTotal])

  const coletado = coletadoEm(tarefas, logs as never, projetos)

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
        <SemDados
          titulo="Aguardando a primeira sincronização"
          descricao="A carga por responsável aparece depois que as tarefas do Bitrix chegam ao painel."
          erro={erro}
        />
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Equipe</h1>
          <p className="text-sm text-muted-foreground">
            Quem está com a fila: {numero(abertasTotal)} tarefas abertas no filtro
            {concentracao !== null && ` · ${lista[0].nome} concentra ${pct(concentracao)}`}
          </p>
        </div>
        <div className="w-56">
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
      </div>

      {concentracao !== null && concentracao >= 50 && (
        <div className="mb-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
          <strong>Risco de pessoa única:</strong> {lista[0].nome} responde por {pct(concentracao)}{' '}
          das tarefas abertas ({lista[0].abertas} de {abertasTotal}). Se essa pessoa sair de férias
          ou adoecer, a operação para.
        </div>
      )}

      <Card className="mb-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4" /> Carga por responsável
          </CardTitle>
          <CardDescription>Abertas e vencidas — as 10 maiores filas</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lista.slice(0, 10)} layout="vertical" margin={{ left: 24 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                <YAxis type="category" dataKey="nome" width={140} tick={{ fontSize: 11 }} />
                <ReTooltip />
                <Legend />
                <Bar dataKey="abertas" name="Abertas" fill="#0F172A" radius={[0, 4, 4, 0]} />
                <Bar dataKey="vencidas" name="Vencidas" fill="#DC2626" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Detalhe por pessoa</CardTitle>
          <CardDescription>Ordenado por fila aberta</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Responsável</TableHead>
                  <TableHead className="text-right">Abertas</TableHead>
                  <TableHead className="text-right">% da fila</TableHead>
                  <TableHead className="text-right">Vencidas</TableHead>
                  <TableHead className="text-right">&gt;90 dias</TableHead>
                  <TableHead className="text-right">Sem prazo</TableHead>
                  <TableHead className="text-right">Concluídas 30d</TableHead>
                  <TableHead className="text-right">Idade mediana</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lista.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">
                      {c.nome}
                      {concentracao !== null && c.id === lista[0].id && abertasTotal > 0 && (
                        <Badge variant="destructive" className="ml-2">
                          maior fila
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">{c.abertas}</TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {pct(
                        abertasTotal ? Math.round((c.abertas / abertasTotal) * 1000) / 10 : null,
                      )}
                    </TableCell>
                    <TableCell className="text-right text-red-600">{c.vencidas}</TableCell>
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

      <Procedencia coletadoEm={coletado} />
    </main>
  )
}
