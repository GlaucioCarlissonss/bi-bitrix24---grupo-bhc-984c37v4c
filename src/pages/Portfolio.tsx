/* Portfólio: os dois projetos monitorados, com dono, abertas e % atrasadas. */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Layers, AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Procedencia, SemDados } from '@/components/EstadoVazio'
import { type Projeto, type Tarefa, coletadoEm, carregarDados, numero, pct } from '@/lib/bi'

function ms(iso?: string | null): number | null {
  if (!iso) return null
  const t = new Date(String(iso).replace(' ', 'T')).getTime()
  return isNaN(t) ? null : t
}

export default function Portfolio() {
  const [tarefas, setTarefas] = useState<Tarefa[]>([])
  const [projetos, setProjetos] = useState<Projeto[]>([])
  const [logs, setLogs] = useState<{ id: string; iniciado_em: string; terminado_em?: string }[]>([])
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

  const cards = useMemo(() => {
    // um card por projeto que tem tarefa, incluindo projeto presente nas tarefas
    // mas ainda sem registro em bhc_projetos
    const gids = new Set<number>(projetos.map((p) => p.group_id))
    for (const t of tarefas) if (t.projeto_group_id) gids.add(t.projeto_group_id)

    return [...gids].map((gid) => {
      const doProjeto = tarefas.filter((t) => t.projeto_group_id === gid)
      const abertas = doProjeto.filter((t) => t.aberta)
      const atrasadas = abertas.filter((t) => {
        const p = ms(t.prazo)
        return p !== null && p < Date.now()
      })
      const semPrazo = abertas.filter((t) => t.faixa_aging === 'sem_prazo').length
      const acima90 = abertas.filter((t) => t.faixa_aging === '>90').length
      const donos = new Map<number, number>()
      for (const t of abertas) donos.set(t.responsavel_id, (donos.get(t.responsavel_id) || 0) + 1)
      let donoId = 0
      let donoQtd = 0
      donos.forEach((v, k) => {
        if (v > donoQtd) {
          donoQtd = v
          donoId = k
        }
      })
      const dono = abertas.find((t) => t.responsavel_id === donoId)?.responsavel_nome || '—'
      const meta = projetos.find((p) => p.group_id === gid)
      return {
        gid,
        nome: meta?.nome || doProjeto[0]?.projeto_nome || `Projeto ${gid}`,
        total: doProjeto.length,
        abertas: abertas.length,
        atrasadas: atrasadas.length,
        pctAtrasadas: abertas.length
          ? Math.round((atrasadas.length / abertas.length) * 1000) / 10
          : null,
        semPrazo,
        acima90,
        dono,
        donoQtd,
        cobrem: abertas.length ? Math.round((donoQtd / abertas.length) * 1000) / 10 : null,
        ultimaSync: meta?.ultima_sync || null,
      }
    })
  }, [tarefas, projetos])

  const coletado = coletadoEm(tarefas, logs as never, projetos)
  const proxima = useMemo(() => {
    const d = new Date()
    d.setHours(3, 0, 0, 0)
    if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1)
    return d.toISOString()
  }, [])

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5">
        <h1 className="text-xl font-semibold">Portfólio</h1>
        <p className="text-sm text-muted-foreground">
          Os projetos monitorados no Bitrix24, com carga atual e aderência ao prazo.
        </p>
      </div>

      {carregando ? (
        <p className="py-16 text-center text-sm text-muted-foreground">Carregando…</p>
      ) : cards.length === 0 || tarefas.length === 0 ? (
        <SemDados
          titulo="Aguardando a primeira sincronização"
          descricao="Os projetos aparecem aqui assim que a primeira coleta das tarefas do Bitrix for gravada no painel."
          proximaColeta={proxima}
          erro={erro}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {cards.map((c) => (
            <Card key={c.gid} className="transition-shadow hover:shadow-md">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{c.nome}</CardTitle>
                    <CardDescription>
                      Grupo {c.gid} · dono da maior fila: {c.dono}
                    </CardDescription>
                  </div>
                  <Badge
                    variant={
                      c.pctAtrasadas !== null && c.pctAtrasadas > 20 ? 'destructive' : 'secondary'
                    }
                  >
                    {pct(c.pctAtrasadas)} atrasadas
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-4 gap-3 border-t pt-4 text-center">
                  <div>
                    <p className="text-xs text-muted-foreground">Tarefas</p>
                    <p className="text-lg font-semibold">{numero(c.total)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Abertas</p>
                    <p className="text-lg font-semibold">{numero(c.abertas)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Atrasadas</p>
                    <p className="text-lg font-semibold text-red-600">{numero(c.atrasadas)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">&gt;90 dias</p>
                    <p className="text-lg font-semibold text-amber-600">{numero(c.acima90)}</p>
                  </div>
                </div>

                <div className="mt-4 space-y-1.5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Sem prazo definido</span>
                    <span className="font-medium">
                      {numero(c.semPrazo)} de {numero(c.abertas)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Concentração em {c.dono}</span>
                    <span className="font-medium">
                      {pct(c.cobrem)} ({c.donoQtd})
                    </span>
                  </div>
                </div>

                {c.pctAtrasadas !== null && c.pctAtrasadas > 20 && (
                  <p className="mt-3 flex items-start gap-2 rounded-md bg-red-50 px-3 py-2 text-xs text-red-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    Mais de 20% da fila está atrasada: o prazo acordado não está sendo cumprido.
                  </p>
                )}

                <Link
                  to={`/projetos/${c.gid}`}
                  className="mt-4 flex items-center justify-center gap-2 rounded-md border py-2 text-sm font-medium hover:bg-slate-50"
                >
                  <Layers className="h-4 w-4" /> Abrir projeto <ArrowRight className="h-4 w-4" />
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Procedencia coletadoEm={coletado} />
    </main>
  )
}
