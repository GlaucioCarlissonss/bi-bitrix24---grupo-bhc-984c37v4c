/* Painel: a leitura de 30 segundos do gestor. Número grande, de quando ele é, e o que fazer hoje. */
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, AlertTriangle, RefreshCw, Upload } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useDados } from '@/hooks/useDados'
import {
  cargas,
  coletadoEm,
  dataHora,
  diasVencido,
  linkBitrix,
  numero,
  ordenarPorCriticidade,
  pct,
  resumir,
  semaforoDaTarefa,
  serieConsolidada,
} from '@/lib/bi'
import { BarraTom, Etiqueta, Numero, Secao, Vazio, Ponto } from '@/components/bi/pecas'

function Esqueleto() {
  return (
    <div className="animate-pulse space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl border bg-white" />
        ))}
      </div>
      <div className="h-64 rounded-xl border bg-white" />
      <div className="h-48 rounded-xl border bg-white" />
    </div>
  )
}

export default function Painel() {
  const { dados, erro, carregando, recarregar } = useDados()
  const [atualizando, setAtualizando] = useState(false)

  const agora = Date.now()
  const resumo = useMemo(() => resumir(dados?.tarefas || [], agora), [dados, agora])
  const quando = useMemo(
    () => (dados ? coletadoEm(dados.tarefas, dados.logs, dados.projetos) : null),
    [dados],
  )
  const serie = useMemo(() => (dados ? serieConsolidada(dados.series) : []), [dados])

  const porProjeto = useMemo(() => {
    if (!dados) return []
    return dados.projetos.map((p) => {
      const tarefas = dados.tarefas.filter((t) => t.projeto_group_id === p.group_id)
      return { projeto: p, resumo: resumir(tarefas, agora) }
    })
  }, [dados, agora])

  const atencao = useMemo(() => {
    if (!dados) return []
    return ordenarPorCriticidade(
      dados.tarefas.filter((t) => t.aberta),
      agora,
    ).slice(0, 5)
  }, [dados, agora])

  const risco = useMemo(() => {
    if (!dados) return []
    const abertas = dados.tarefas.filter((t) => t.aberta)
    const grupos = new Map<
      string,
      { gid: number; nome: string; total: number; vencidas: number; acima90: number }
    >()
    for (const t of abertas) {
      const chave = String(t.projeto_group_id)
      if (!grupos.has(chave)) {
        grupos.set(chave, {
          gid: t.projeto_group_id,
          nome: t.projeto_nome,
          total: 0,
          vencidas: 0,
          acima90: 0,
        })
      }
      const g = grupos.get(chave)!
      g.total++
      if (semaforoDaTarefa(t, agora) === 'vermelho') g.vencidas++
      if ((t.aging_dias || 0) > 90) g.acima90++
    }
    const itens: { titulo: string; detalhe: string; tom: 'vermelho' | 'ambar'; para: string }[] = []
    for (const g of grupos.values()) {
      if (g.vencidas > 0) {
        itens.push({
          titulo: `${g.vencidas} tarefa(s) fora do prazo em ${g.nome}`,
          detalhe: `de ${g.total} em aberto no projeto`,
          tom: 'vermelho',
          para: `/projetos/${g.gid}?filtro=vencidas`,
        })
      }
      if (g.acima90 > 0) {
        itens.push({
          titulo: `${g.acima90} tarefa(s) com mais de 90 dias em ${g.nome}`,
          detalhe: 'envelhecimento alto: o backlog não está sendo consumido',
          tom: 'ambar',
          para: `/projetos/${g.gid}?filtro=acima90`,
        })
      }
    }
    if (resumo.semPrazo > 0) {
      itens.push({
        titulo: `${resumo.semPrazo} tarefa(s) em aberto sem prazo definido`,
        detalhe: 'sem prazo não dá para medir atraso nem priorizar',
        tom: 'ambar',
        para: '/projetos?filtro=sem_prazo',
      })
    }
    const carregados = cargas(dados.tarefas, agora).filter((c) => c.abertas > 0)
    if (carregados.length >= 3) {
      const media = carregados.reduce((s, c) => s + c.abertas, 0) / carregados.length
      const acima = carregados.filter((c) => c.abertas >= media * 2 && c.abertas >= 8)
      if (acima.length) {
        itens.push({
          titulo: `${acima.length} pessoa(s) com o dobro da carga média`,
          detalhe: 'a fila depende de poucas pessoas — qualquer ausência para a entrega',
          tom: 'ambar',
          para: '/equipe',
        })
      }
    }
    return itens.slice(0, 5)
  }, [dados, agora, resumo])

  // não existe coleta automática dentro deste app: o botão só relê o painel
  async function reler() {
    setAtualizando(true)
    await recarregar()
    setAtualizando(false)
  }

  if (carregando && !dados) return <Esqueleto />

  if (erro) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4">
        <p className="text-sm font-semibold text-red-800">Não consegui ler os dados do painel</p>
        <p className="mt-1 text-xs text-red-700">{erro}</p>
        <button
          type="button"
          onClick={recarregar}
          className="mt-3 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white"
        >
          Tentar de novo
        </button>
      </div>
    )
  }

  const semDados = !dados || dados.tarefas.length === 0

  return (
    <div className="space-y-3 sm:space-y-4">
      {semDados ? (
        <Vazio
          titulo="Ainda não há tarefa nenhuma no painel"
          explicacao="O banco está vazio: falta a primeira coleta das filas do Bitrix24. Sem ela, todo número aqui seria zero — e zero não é informação. Peça a coleta ou envie o arquivo das tarefas."
        />
      ) : null}

      {/* linha 1: os cinco números que respondem "como estamos" */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        <Numero
          rotulo="Em aberto"
          valor={resumo.abertas}
          quando={quando ? dataHora(quando) : null}
          detalhe={`${numero(resumo.fechadas30)} fechadas em 30 dias`}
          para="/projetos"
        />
        <Numero
          rotulo="Fora do prazo"
          valor={resumo.vencidas}
          tom={resumo.vencidas > 0 ? 'vermelho' : 'verde'}
          quando={quando ? dataHora(quando) : null}
          detalhe={
            resumo.abertas
              ? `${pct((resumo.vencidas / resumo.abertas) * 100)} das abertas`
              : 'sem tarefa aberta'
          }
          para="/projetos?filtro=vencidas"
        />
        <Numero
          rotulo="Mais de 90 dias"
          valor={resumo.acima90}
          tom={resumo.acima90 > 0 ? 'vermelho' : 'verde'}
          quando={quando ? dataHora(quando) : null}
          detalhe="paradas no backlog há mais de um trimestre"
          para="/projetos?filtro=acima90"
        />
        <Numero
          rotulo="Sem prazo"
          valor={resumo.semPrazo}
          tom={resumo.semPrazo > 0 ? 'ambar' : 'verde'}
          quando={quando ? dataHora(quando) : null}
          detalhe="não dá para medir atraso sem data"
          para="/projetos?filtro=sem_prazo"
        />
        <Numero
          rotulo="Aderência ao prazo"
          valor={resumo.aderencia}
          casas={1}
          sufixo="%"
          tom={
            resumo.aderencia === null
              ? 'neutro'
              : resumo.aderencia >= 80
                ? 'verde'
                : resumo.aderencia >= 50
                  ? 'ambar'
                  : 'vermelho'
          }
          quando={quando ? dataHora(quando) : null}
          detalhe={`${numero(resumo.aderenciaBase)} concluídas com prazo`}
        />
      </div>

      {/* linha 2: tendência e distribuição */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Secao
          titulo="Backlog ao longo do tempo"
          explicacao={
            serie.length < 2
              ? 'Ainda é a primeira coleta: não existe série para mostrar tendência. O gráfico aparece a partir da segunda.'
              : `${serie.length} coletas registradas, uma por dia. Linha para cima = a fila cresce mais rápido do que se resolve.`
          }
          quando={quando ? dataHora(quando) : null}
          className="lg:col-span-2"
        >
          {serie.length < 2 ? (
            <div className="flex h-40 flex-col items-center justify-center rounded-lg border border-dashed px-4 text-center">
              <p className="text-sm font-medium">Primeira coleta</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Hoje: {numero(serie[0]?.abertas ?? resumo.abertas)} tarefas em aberto. A tendência
                começa na segunda coleta.
              </p>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={serie} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="grad-abertas" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0f172a" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#0f172a" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="dia"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}
                    labelFormatter={(v) => `Coleta de ${v}`}
                    formatter={(v: any) => [numero(v as number), 'tarefas em aberto']}
                  />
                  <Area
                    type="monotone"
                    dataKey="abertas"
                    stroke="#0f172a"
                    strokeWidth={2}
                    fill="url(#grad-abertas)"
                    dot={serie.length < 20}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Secao>

        <Secao
          titulo="Como está a fila"
          explicacao="Cada tarefa em aberto cai em uma faixa só. A cor é sempre a mesma: vermelho atraso, âmbar sem prazo, verde em dia."
          quando={quando ? dataHora(quando) : null}
        >
          <div className="space-y-3">
            <BarraTom
              partes={[
                { valor: resumo.vencidas, tom: 'vermelho', rotulo: 'fora do prazo' },
                { valor: resumo.semPrazo, tom: 'ambar', rotulo: 'sem prazo' },
                { valor: resumo.emDia, tom: 'verde', rotulo: 'em dia' },
              ]}
            />
            <ul className="space-y-2 text-sm">
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <Ponto tom="vermelho" /> Fora do prazo
                </span>
                <span className="font-semibold tabular-nums">{numero(resumo.vencidas)}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <Ponto tom="ambar" /> Sem prazo definido
                </span>
                <span className="font-semibold tabular-nums">{numero(resumo.semPrazo)}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <Ponto tom="verde" /> Em dia
                </span>
                <span className="font-semibold tabular-nums">{numero(resumo.emDia)}</span>
              </li>
            </ul>
            <div className="grid grid-cols-2 gap-2 border-t pt-3 text-xs">
              <div>
                <div className="text-muted-foreground">Lead time mediano</div>
                <div className="text-base font-semibold tabular-nums">
                  {resumo.leadMediano === null ? '—' : `${numero(resumo.leadMediano, 1)} dias`}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {numero(resumo.leadBase)} tarefas concluídas
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Idade mediana</div>
                <div className="text-base font-semibold tabular-nums">
                  {resumo.idadeMediana === null ? '—' : `${numero(resumo.idadeMediana)} dias`}
                </div>
                <div className="text-[10px] text-muted-foreground">das que seguem abertas</div>
              </div>
            </div>
          </div>
        </Secao>
      </div>

      {/* linha 3: atenção hoje + risco */}
      <div className="grid gap-3 lg:grid-cols-5">
        <Secao
          titulo="Atenção hoje"
          explicacao="As cinco tarefas que mais pedem decisão agora: vencida há mais tempo primeiro, depois as muito antigas e as paradas."
          quando={quando ? dataHora(quando) : null}
          className="lg:col-span-3"
          acao={
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={reler}
                disabled={atualizando}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw className={atualizando ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
                Reler
              </button>
              <Link
                to="/enviar"
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                Enviar
              </Link>
            </div>
          }
        >
          {atencao.length === 0 ? (
            <Vazio
              titulo="Nada em aberto"
              explicacao="Não há tarefa aberta nas filas monitoradas nesta coleta."
            />
          ) : (
            <ul className="divide-y">
              {atencao.map((t) => {
                const tom = semaforoDaTarefa(t, agora)
                const link = dados ? linkBitrix(dados.portal, t) : null
                const vencida = tom === 'vermelho' ? diasVencido(t, agora) : 0
                return (
                  <li key={t.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-start gap-2">
                      <Ponto tom={tom} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {tom === 'vermelho' ? (
                            <Etiqueta tom="vermelho">
                              {vencida > 0 ? `atrasada ${vencida}d` : 'atrasada'}
                            </Etiqueta>
                          ) : tom === 'ambar' ? (
                            <Etiqueta tom="ambar">sem prazo</Etiqueta>
                          ) : (
                            <Etiqueta tom="verde">em dia</Etiqueta>
                          )}
                          <span className="text-[11px] text-muted-foreground">
                            #{t.id_bitrix} · {t.projeto_nome}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-sm leading-snug font-medium">
                          {t.titulo || '(sem título)'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {t.responsavel_nome || 'sem responsável'} · aberta há{' '}
                          {numero(t.aging_dias)}d · parada há {numero(t.dias_parada)}d
                        </p>
                      </div>
                      {link ? (
                        <a
                          href={link}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Bitrix <ArrowUpRight className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          link não configurado
                        </span>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Secao>

        <Secao
          titulo="Pontos de risco"
          explicacao="O que explica os números acima — e o que acontece se ninguém mexer."
          quando={quando ? dataHora(quando) : null}
          className="lg:col-span-2"
        >
          {risco.length === 0 ? (
            <Vazio
              titulo="Nenhum risco evidente"
              explicacao="Sem atraso, sem prazo faltando e carga distribuída nesta coleta."
            />
          ) : (
            <ul className="space-y-2">
              {risco.map((r, i) => (
                <li key={i}>
                  <Link
                    to={r.para}
                    className="flex items-start gap-2 rounded-lg border p-2 transition hover:bg-slate-50"
                  >
                    <AlertTriangle
                      className={
                        r.tom === 'vermelho'
                          ? 'mt-0.5 h-4 w-4 shrink-0 text-red-600'
                          : 'mt-0.5 h-4 w-4 shrink-0 text-amber-600'
                      }
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-medium leading-snug">{r.titulo}</span>
                      <span className="block text-[11px] leading-snug text-muted-foreground">
                        {r.detalhe}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Secao>
      </div>

      {/* linha 4: por projeto */}
      <Secao
        titulo="Cada projeto"
        explicacao="O consolidado esconde diferença entre filas: aqui cada projeto mostra o próprio tamanho e o próprio atraso."
        quando={quando ? dataHora(quando) : null}
      >
        {porProjeto.length === 0 ? (
          <Vazio
            titulo="Nenhum projeto monitorado"
            explicacao="Cadastre o grupo do Bitrix24 para começar."
          />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {porProjeto.map(({ projeto, resumo: r }) => (
              <Link
                key={projeto.id}
                to={`/projetos/${projeto.group_id}`}
                className="rounded-lg border p-3 transition hover:border-slate-400 hover:bg-slate-50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{projeto.nome}</p>
                    <p className="text-[11px] text-muted-foreground">
                      grupo {projeto.group_id} · {numero(projeto.tarefas_total)} tarefas no total
                    </p>
                  </div>
                  <Etiqueta tom={r.vencidas > 0 ? 'vermelho' : 'verde'}>
                    {r.vencidas > 0 ? `${numero(r.vencidas)} atrasadas` : 'sem atraso'}
                  </Etiqueta>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                  <span>{numero(r.abertas)} em aberto</span>
                  <span>{numero(r.acima90)} +90 dias</span>
                  <span>{numero(r.semPrazo)} sem prazo</span>
                  <span>aderência {pct(r.aderencia)}</span>
                  <span>lead {r.leadMediano === null ? '—' : `${numero(r.leadMediano, 1)}d`}</span>
                </div>
                <div className="mt-2">
                  <BarraTom
                    partes={[
                      { valor: r.vencidas, tom: 'vermelho', rotulo: 'atraso' },
                      { valor: r.semPrazo, tom: 'ambar', rotulo: 'sem prazo' },
                      { valor: r.emDia, tom: 'verde', rotulo: 'em dia' },
                    ]}
                  />
                </div>
              </Link>
            ))}
          </div>
        )}
      </Secao>
    </div>
  )
}
