/* Projetos: a lista das filas e, ao clicar, a fila de um projeto com tabela ordenável e filtro por situação. */
import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, Search } from 'lucide-react'
import { useDados } from '@/hooks/useDados'
import {
  coletadoEm,
  dataHora,
  diasVencido,
  diaMesAno,
  FAIXAS_AGING,
  faixaDaTarefa,
  linkBitrixTarefa,
  matrizAgingStatus,
  numero,
  ROTULO_FAIXA,
  resumir,
  semaforoDaTarefa,
  Tarefa,
} from '@/lib/bi'
import {
  AbrirTarefa,
  BarraTom,
  Etiqueta,
  Numero,
  Ponto,
  Secao,
  Tabela,
  ThOrdenavel,
  Vazio,
} from '@/components/bi/pecas'

type Coluna = 'criticidade' | 'titulo' | 'responsavel' | 'prazo' | 'idade' | 'parada' | 'situacao'

function situacaoPeso(t: Tarefa, agora: number) {
  const s = semaforoDaTarefa(t, agora)
  if (s === 'vermelho') return 0
  if (s === 'ambar') return 1
  return 2
}

function ListaProjetos() {
  const { dados, carregando, erro } = useDados()
  const agora = Date.now()
  const quando = dados ? coletadoEm(dados.tarefas, dados.logs, dados.projetos) : null

  if (carregando) return <div className="h-40 animate-pulse rounded-xl border bg-white" />
  if (erro)
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        {erro}
      </div>
    )
  if (!dados) return null

  return (
    <div className="space-y-3">
      <Secao
        titulo="Filas monitoradas"
        explicacao="Cada projeto do Bitrix24 é uma fila. Toque para ver as tarefas, filtrar e ordenar."
        quando={quando ? dataHora(quando) : null}
      >
        {dados.projetos.length === 0 ? (
          <Vazio
            titulo="Nenhum projeto"
            explicacao="Ainda não há grupo do Bitrix24 cadastrado neste painel."
          />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {dados.projetos.map((p) => {
              const r = resumir(
                dados.tarefas.filter((t) => t.projeto_group_id === p.group_id),
                agora,
              )
              return (
                <Link
                  key={p.id}
                  to={`/projetos/${p.group_id}`}
                  className="rounded-lg border p-3 transition hover:border-slate-400 hover:bg-slate-50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{p.nome}</p>
                      <p className="text-[11px] text-muted-foreground">
                        grupo {p.group_id} · última coleta {dataHora(p.ultima_sync)}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1 text-center">
                    <div className="rounded-md bg-slate-50 py-1">
                      <div className="text-sm font-semibold tabular-nums">{numero(r.abertas)}</div>
                      <div className="text-[10px] text-muted-foreground">abertas</div>
                    </div>
                    <div className="rounded-md bg-red-50 py-1">
                      <div className="text-sm font-semibold tabular-nums text-red-700">
                        {numero(r.vencidas)}
                      </div>
                      <div className="text-[10px] text-red-600">vencidas</div>
                    </div>
                    <div className="rounded-md bg-amber-50 py-1">
                      <div className="text-sm font-semibold tabular-nums text-amber-800">
                        {numero(r.semPrazo)}
                      </div>
                      <div className="text-[10px] text-amber-700">sem prazo</div>
                    </div>
                  </div>
                  <div className="mt-2">
                    <BarraTom
                      partes={[
                        { valor: r.vencidas, tom: 'vermelho', rotulo: 'vencidas' },
                        { valor: r.semPrazo, tom: 'ambar', rotulo: 'sem prazo' },
                        { valor: r.emDia, tom: 'verde', rotulo: 'em dia' },
                      ]}
                    />
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </Secao>
    </div>
  )
}

/* Aging por faixa, lado a lado com os status.
   Cada célula é clicável e aplica o filtro correspondente na tabela abaixo —
   o número não é enfeite, é o caminho para as tarefas que o compõem. */
function AgingPorFaixa({
  tarefas,
  agora,
  aoEscolher,
  faixaAtiva,
}: {
  tarefas: Tarefa[]
  agora: number
  aoEscolher: (faixa: string) => void
  faixaAtiva: string
}) {
  const m = matrizAgingStatus(tarefas, agora)
  if (!m.total) {
    return (
      <Vazio
        titulo="Nenhuma tarefa aberta"
        explicacao="Todas as tarefas desta fila estão concluídas. Aging mede fila: sem fila, não há o que medir."
      />
    )
  }
  const maior = Math.max(...m.linhas.map((l) => l.total), 1)

  return (
    <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
      <table className="w-full min-w-[560px] border-collapse text-left text-sm">
        <thead>
          <tr>
            <th className="border-b px-2 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Faixa de aging
            </th>
            {m.colunas.map((c) => (
              <th
                key={c.codigo}
                className="border-b px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
              >
                {c.rotulo}
              </th>
            ))}
            <th className="border-b px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Total
            </th>
            <th className="border-b px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Vencidas
            </th>
            <th className="border-b px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Peso na fila
            </th>
          </tr>
        </thead>
        <tbody>
          {m.linhas.map((l) => {
            const ativa = faixaAtiva === l.faixa
            const tom: 'vermelho' | 'ambar' | 'neutro' =
              l.faixa === '>90' ? 'vermelho' : l.faixa === 'sem-prazo' ? 'ambar' : 'neutro'
            return (
              <tr
                key={l.faixa}
                className={
                  'cursor-pointer border-b last:border-0 hover:bg-slate-50 ' +
                  (ativa ? 'bg-slate-50' : '')
                }
                onClick={() => aoEscolher(ativa ? 'todas' : l.faixa)}
                title={
                  l.total
                    ? `${l.total} tarefa(s) em ${ROTULO_FAIXA[l.faixa]} — clique para filtrar a tabela`
                    : `Nenhuma tarefa em ${ROTULO_FAIXA[l.faixa]}`
                }
              >
                <td className="whitespace-nowrap px-2 py-2 text-xs font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    {ROTULO_FAIXA[l.faixa]}
                    {ativa ? <Etiqueta tom="neutro">filtrando</Etiqueta> : null}
                  </span>
                </td>
                {m.colunas.map((c) => {
                  const v = l.porStatus[c.codigo] || 0
                  return (
                    <td
                      key={c.codigo}
                      className={
                        'px-2 py-2 text-right text-xs tabular-nums ' +
                        (v ? 'text-slate-700' : 'text-slate-300')
                      }
                    >
                      {v ? numero(v) : '—'}
                    </td>
                  )
                })}
                <td className="px-2 py-2 text-right text-sm font-semibold tabular-nums">
                  {l.total ? numero(l.total) : '—'}
                </td>
                <td
                  className={
                    'px-2 py-2 text-right text-xs tabular-nums ' +
                    (l.vencidas ? 'text-red-600' : 'text-slate-300')
                  }
                >
                  {l.vencidas ? numero(l.vencidas) : '—'}
                </td>
                <td className="px-2 py-2">
                  <div className="w-28">
                    <BarraTom
                      partes={[
                        {
                          valor: l.total,
                          tom,
                          rotulo: ROTULO_FAIXA[l.faixa],
                        },
                        {
                          valor: Math.max(0, maior - l.total),
                          tom: 'neutro',
                          rotulo: 'resto da fila',
                        },
                      ]}
                    />
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        Aging mede há quanto tempo a tarefa existe; status mede em que ponto do fluxo ela está. São
        duas perguntas diferentes: uma tarefa de 3 dias pode estar vencida e uma de 120 dias pode
        estar em dia. Clique numa faixa para filtrar a tabela.
      </p>
    </div>
  )
}

function FilaDoProjeto() {
  const { grupo } = useParams()
  const gid = Number(grupo)
  const [busca, setBusca] = useState('')
  const [situacao, setSituacao] = useState('todas')
  const [ordem, setOrdem] = useState<{ coluna: Coluna; direcao: 'asc' | 'desc' }>({
    coluna: 'criticidade',
    direcao: 'asc',
  })
  const { dados, carregando, erro } = useDados()
  const agora = Date.now()
  const quando = dados ? coletadoEm(dados.tarefas, dados.logs, dados.projetos) : null
  const [params] = useSearchParams()

  const projeto = dados?.projetos.find((p) => p.group_id === gid)

  const visiveis = useMemo(() => {
    if (!dados) return [] as Tarefa[]
    let lista = dados.tarefas.filter((t) => t.projeto_group_id === gid)
    if (situacao !== 'todas') {
      lista = lista.filter((t) => {
        if (situacao === 'vencidas') return semaforoDaTarefa(t, agora) === 'vermelho'
        // 'sem prazo' tem dois sentidos possíveis e aqui é o do aging:
        // tarefa aberta que nunca teve data. O semáforo âmbar dá o mesmo
        // conjunto hoje, mas amarrar os dois faria a faixa mudar se a régua
        // do semáforo mudasse.
        if (situacao === 'sem-prazo') return t.aberta && faixaDaTarefa(t) === 'sem-prazo'
        if (situacao === 'em-dia') return semaforoDaTarefa(t, agora) === 'verde'
        if (situacao === 'paradas') return (t.dias_parada || 0) > 30
        if ((FAIXAS_AGING as readonly string[]).includes(situacao)) {
          return t.aberta && faixaDaTarefa(t) === situacao
        }
        return true
      })
    }
    const q = busca.trim().toLowerCase()
    if (q) {
      const num = q.replace(/^#/, '')
      lista = lista.filter(
        (t) =>
          (t.titulo || '').toLowerCase().includes(q) ||
          (t.responsavel_nome || '').toLowerCase().includes(q) ||
          String(t.id_bitrix).includes(num),
      )
    }
    const dir = ordem.direcao === 'asc' ? 1 : -1
    const copia = lista.slice()
    copia.sort((a, b) => {
      switch (ordem.coluna) {
        case 'titulo':
          return dir * (a.titulo || '').localeCompare(b.titulo || '', 'pt-BR')
        case 'responsavel':
          return dir * (a.responsavel_nome || '').localeCompare(b.responsavel_nome || '', 'pt-BR')
        case 'prazo':
          return dir * (a.prazo || '9999').localeCompare(b.prazo || '9999')
        case 'idade':
          return dir * ((a.aging_dias || 0) - (b.aging_dias || 0))
        case 'parada':
          return dir * ((a.dias_parada || 0) - (b.dias_parada || 0))
        case 'situacao':
          return dir * (situacaoPeso(a, agora) - situacaoPeso(b, agora))
        default:
          return (
            dir * (situacaoPeso(a, agora) - situacaoPeso(b, agora)) ||
            (b.aging_dias || 0) - (a.aging_dias || 0)
          )
      }
    })
    return copia
  }, [dados, gid, busca, situacao, ordem, agora])

  function ordenar(coluna: Coluna) {
    setOrdem((o) =>
      o.coluna === coluna
        ? { coluna, direcao: o.direcao === 'asc' ? 'desc' : 'asc' }
        : { coluna, direcao: 'asc' },
    )
  }

  if (carregando) return <div className="h-40 animate-pulse rounded-xl border bg-white" />
  if (erro)
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        {erro}
      </div>
    )
  if (!dados) return null

  const r = resumir(
    dados.tarefas.filter((t) => t.projeto_group_id === gid),
    agora,
  )

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Link
          to="/projetos"
          className="inline-flex items-center gap-1 rounded-lg border bg-white px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Filas
        </Link>
        <span className="text-xs text-muted-foreground">grupo {gid}</span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Numero rotulo="Abertas" valor={r.abertas} tom="neutro" />
        <Numero rotulo="Vencidas" valor={r.vencidas} tom="vermelho" />
        <Numero rotulo="Sem prazo" valor={r.semPrazo} tom="ambar" />
        <Numero rotulo="Acima de 90d" valor={r.acima90} tom="vermelho" />
      </div>

      <Secao
        titulo="Aging por faixa e status"
        explicacao="A mesma fila vista por duas perguntas: há quanto tempo a tarefa existe (aging) e em que ponto do fluxo ela está (status)."
        quando={quando ? dataHora(quando) : null}
      >
        <AgingPorFaixa
          tarefas={dados.tarefas.filter((t) => t.projeto_group_id === gid)}
          agora={agora}
          aoEscolher={setSituacao}
          faixaAtiva={situacao}
        />
      </Secao>

      <Secao
        titulo={projeto?.nome || 'Fila do projeto'}
        explicacao="Clique no número da tarefa para abrir direto no Bitrix24."
        quando={quando ? dataHora(quando) : null}
        acao={
          <div className="flex flex-wrap items-center gap-1">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={busca}
                onChange={(ev) => setBusca(ev.target.value)}
                placeholder="título, responsável ou #id"
                className="w-40 rounded-lg border py-1 pl-7 pr-2 text-[11px] outline-none focus:border-slate-400 sm:w-56"
              />
            </div>
            <select
              value={situacao}
              onChange={(ev) => setSituacao(ev.target.value)}
              className="rounded-lg border px-2 py-1 text-[11px] outline-none focus:border-slate-400"
            >
              <option value="todas">todas</option>
              <option value="vencidas">vencidas</option>
              <option value="em-dia">em dia</option>
              <option value="paradas">paradas &gt;30d</option>
              <optgroup label="aging">
                <option value="0-30">{ROTULO_FAIXA['0-30']}</option>
                <option value="31-90">{ROTULO_FAIXA['31-90']}</option>
                <option value={'>90'}>{ROTULO_FAIXA['>90']}</option>
                <option value="sem-prazo">{ROTULO_FAIXA['sem-prazo']}</option>
              </optgroup>
            </select>
          </div>
        }
      >
        {visiveis.length === 0 ? (
          <Vazio
            titulo="Nenhuma tarefa com esse filtro"
            explicacao="Ajuste a busca ou a situação. O painel não inventa linha: se não há, aparece vazio."
          />
        ) : (
          <Tabela>
            <thead>
              <tr>
                <ThOrdenavel
                  rotulo="Situação"
                  ativo={ordem.coluna === 'situacao'}
                  direcao={ordem.direcao}
                  onClick={() => ordenar('situacao')}
                />
                <ThOrdenavel
                  rotulo="Tarefa"
                  ativo={ordem.coluna === 'titulo'}
                  direcao={ordem.direcao}
                  onClick={() => ordenar('titulo')}
                />
                <ThOrdenavel
                  rotulo="Responsável"
                  ativo={ordem.coluna === 'responsavel'}
                  direcao={ordem.direcao}
                  onClick={() => ordenar('responsavel')}
                />
                <ThOrdenavel
                  rotulo="Prazo"
                  ativo={ordem.coluna === 'prazo'}
                  direcao={ordem.direcao}
                  onClick={() => ordenar('prazo')}
                />
                <ThOrdenavel
                  rotulo="Idade"
                  ativo={ordem.coluna === 'idade'}
                  direcao={ordem.direcao}
                  onClick={() => ordenar('idade')}
                  alinhamento="right"
                />
                <ThOrdenavel
                  rotulo="Parada"
                  ativo={ordem.coluna === 'parada'}
                  direcao={ordem.direcao}
                  onClick={() => ordenar('parada')}
                  alinhamento="right"
                />
                <th className="sticky top-0 z-10 border-b bg-card px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {visiveis.slice(0, 300).map((t) => {
                const tom = semaforoDaTarefa(t, agora)
                const link = linkBitrixTarefa(dados.portal, t.id_bitrix)
                return (
                  <tr key={t.id} className="border-b last:border-0 hover:bg-slate-50">
                    <td className="whitespace-nowrap px-2 py-2">
                      {tom === 'vermelho' ? (
                        <Etiqueta tom="vermelho">
                          <Ponto tom="vermelho" />
                          {diasVencido(t, agora) > 0 ? `${diasVencido(t, agora)}d` : 'atraso'}
                        </Etiqueta>
                      ) : tom === 'ambar' ? (
                        <Etiqueta tom="ambar">sem prazo</Etiqueta>
                      ) : (
                        <Etiqueta tom="verde">em dia</Etiqueta>
                      )}
                    </td>
                    <td className="max-w-[280px] px-2 py-2">
                      <div className="flex items-center gap-1.5">
                        {link ? (
                          <a
                            href={link}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[10px] font-semibold tabular-nums text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-[#0F172A] hover:decoration-slate-600"
                            title={`Abrir a tarefa #${t.id_bitrix} no Bitrix24`}
                          >
                            #{t.id_bitrix}
                          </a>
                        ) : (
                          <span className="text-[10px] tabular-nums text-muted-foreground">
                            #{t.id_bitrix}
                          </span>
                        )}
                        {t.reaberta ? (
                          <span className="rounded bg-slate-100 px-1 text-[10px] text-slate-600">
                            reaberta
                          </span>
                        ) : null}
                      </div>
                      {link ? (
                        <a
                          href={link}
                          target="_blank"
                          rel="noreferrer"
                          className="line-clamp-2 text-xs leading-snug hover:text-[#0F172A] hover:underline"
                          title={`Abrir a tarefa #${t.id_bitrix} no Bitrix24`}
                        >
                          {t.titulo || '(sem título)'}
                        </a>
                      ) : (
                        <p className="line-clamp-2 text-xs leading-snug">
                          {t.titulo || '(sem título)'}
                        </p>
                      )}
                    </td>
                    <td className="px-2 py-2 text-xs text-slate-600">
                      {t.responsavel_nome || '—'}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-xs tabular-nums text-slate-600">
                      {t.prazo ? diaMesAno(t.prazo) : '—'}
                    </td>
                    <td className="px-2 py-2 text-right text-xs tabular-nums">
                      {numero(t.aging_dias)}d
                    </td>
                    <td className="px-2 py-2 text-right text-xs tabular-nums">
                      {numero(t.dias_parada)}d
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right">
                      <AbrirTarefa portal={dados.portal} idBitrix={t.id_bitrix} compacto />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </Tabela>
        )}
        {visiveis.length > 300 ? (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Mostrando as 300 mais críticas de {numero(visiveis.length)}. Use a busca para achar uma
            tarefa específica.
          </p>
        ) : null}
      </Secao>
    </div>
  )
}

export default function Projetos() {
  const { grupo } = useParams()
  return grupo ? <FilaDoProjeto /> : <ListaProjetos />
}
