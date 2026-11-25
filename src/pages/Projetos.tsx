/* Projetos: a lista das filas e, ao clicar, a fila de um projeto com tabela
   ordenável, filtro por situação e o aging por faixa lado a lado com os status.

   CORREÇÃO DE ROTA (25/11): a rota no App.tsx é `path="/projetos/:group"`, mas o
   componente lia `useParams().grupo` — em português. O parâmetro nunca existia,
   então `grupo` era sempre undefined e ESTA TELA NUNCA RENDERIZAVA a fila: o
   clique no card voltava para a lista e parecia "não fazer nada".
   Agora lê `group`. Se um dia a rota mudar de nome, os dois lados mudam juntos.

   Por que o aging importa aqui e não só no Painel: "17 vencidas" não diz se são
   de ontem ou de três meses. A faixa responde isso sem abrir tarefa por tarefa,
   e o gestor do projeto precisa dessa resposta antes de cobrar qualquer pessoa. */
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, Search } from 'lucide-react'
import { useDados } from '@/hooks/useDados'
import {
  coletadoEm,
  dataHora,
  diasVencido,
  diaMesAno,
  linkBitrixTarefa,
  numero,
  pct,
  resumir,
  semaforoDaTarefa,
  Tarefa,
} from '@/lib/bi'
import {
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

const ROTULO_STATUS: Record<number, string> = {
  1: 'Nova',
  2: 'Pendente',
  3: 'Em andamento',
  4: 'Quase concluída',
  5: 'Concluída',
  6: 'Adiada',
  7: 'Recusada',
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

/* Aging x status: duas leituras diferentes da mesma fila.
   Aging responde "há quanto tempo isso está aberto".
   Status responde "em que pé isso está".
   Lado a lado, as duas dizem o que nenhuma diz sozinha: uma fila com muitas
   "Em andamento" e tudo acima de 90 dias não está andando. */
function AgingEStatus({ abertas }: { abertas: Tarefa[] }) {
  const faixas = useMemo(() => {
    const conta = { '0-30': 0, '31-90': 0, '>90': 0, sem_prazo: 0 }
    for (const t of abertas) {
      /* A faixa de idade cobre TODA tarefa aberta, com ou sem prazo — mesma
         regra da ingestão desde 25/11/2026. "Sem prazo" não é idade: é
         ausência de prazo, então sai da coluna `prazo` e é mostrado à parte.
         Se entrasse na soma das faixas, as três barras somariam mais que o
         total em aberto e a tela mentiria na porcentagem. */
      if (!t.prazo) conta.sem_prazo++
      const f = t.faixa_aging
      if (f === '0-30' || f === '31-90' || f === '>90') conta[f]++
      else if ((t.aging_dias || 0) <= 30) conta['0-30']++
      else if ((t.aging_dias || 0) <= 90) conta['31-90']++
      else conta['>90']++
    }
    return conta
  }, [abertas])

  const porStatus = useMemo(() => {
    const m = new Map<number, number>()
    for (const t of abertas) m.set(t.status, (m.get(t.status) || 0) + 1)
    return Array.from(m.entries())
      .map(([status, qtd]) => ({
        status,
        qtd,
        rotulo: ROTULO_STATUS[status] || `Status ${status}`,
      }))
      .sort((a, b) => b.qtd - a.qtd)
  }, [abertas])

  const total = abertas.length

  const LINHAS: {
    chave: '0-30' | '31-90' | '>90'
    rotulo: string
    tom: 'verde' | 'ambar' | 'vermelho'
  }[] = [
    { chave: '0-30', rotulo: 'até 30 dias', tom: 'verde' },
    { chave: '31-90', rotulo: '31 a 90 dias', tom: 'ambar' },
    { chave: '>90', rotulo: 'acima de 90 dias', tom: 'vermelho' },
  ]

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Há quanto tempo estão abertas
        </h3>
        {total === 0 ? (
          <p className="text-[11px] text-muted-foreground">Nenhuma tarefa aberta.</p>
        ) : (
          <div className="space-y-1.5">
            {LINHAS.map((l) => {
              const qtd = faixas[l.chave]
              const frac = total ? (qtd / total) * 100 : 0
              return (
                <div key={l.chave}>
                  <div className="flex items-baseline justify-between text-[11px]">
                    <span className="text-slate-600">{l.rotulo}</span>
                    <span className="tabular-nums font-medium">
                      {numero(qtd)}
                      <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                        ({pct(Math.round(frac * 10) / 10)})
                      </span>
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={
                        l.tom === 'vermelho'
                          ? 'h-full bg-red-500'
                          : l.tom === 'ambar'
                            ? 'h-full bg-amber-500'
                            : 'h-full bg-emerald-500'
                      }
                      style={{ width: `${frac}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
        {total > 0 ? (
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            As três faixas somam as {numero(total)} tarefas abertas. Dessas,{' '}
            <strong className="font-semibold text-amber-700">
              {numero(faixas.sem_prazo)} estão sem prazo definido
            </strong>{' '}
            — entram na faixa pela idade e aparecem em âmbar no semáforo.
          </p>
        ) : null}
      </div>

      <div>
        <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Em que pé estão
        </h3>
        {porStatus.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">Nenhuma tarefa aberta.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {porStatus.map((s) => (
              <span
                key={s.status}
                className="inline-flex items-center gap-1 rounded-md border bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
              >
                {s.rotulo}
                <strong className="tabular-nums">{numero(s.qtd)}</strong>
              </span>
            ))}
          </div>
        )}
        <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
          &quot;Em andamento&quot; com muita tarefa acima de 90 dias quer dizer fila parada, não
          fila andando.
        </p>
      </div>
    </div>
  )
}

function FilaDoProjeto() {
  const { group: grupo } = useParams()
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

  const projeto = dados?.projetos.find((p) => p.group_id === gid)

  const doProjeto = useMemo(
    () => (dados ? dados.tarefas.filter((t) => t.projeto_group_id === gid) : []),
    [dados, gid],
  )
  const abertasDoProjeto = useMemo(() => doProjeto.filter((t) => t.aberta), [doProjeto])

  const visiveis = useMemo(() => {
    let lista = doProjeto
    if (situacao !== 'todas') {
      lista = lista.filter((t) => {
        if (situacao === 'vencidas') return semaforoDaTarefa(t, agora) === 'vermelho'
        if (situacao === 'sem-prazo') return semaforoDaTarefa(t, agora) === 'ambar'
        if (situacao === 'em-dia') return semaforoDaTarefa(t, agora) === 'verde'
        if (situacao === 'paradas') return (t.dias_parada || 0) > 30
        if (situacao === 'acima90') return (t.aging_dias || 0) > 90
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
  }, [doProjeto, busca, situacao, ordem, agora])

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

  const r = resumir(doProjeto, agora)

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
        titulo="Aging e status"
        explicacao="A esquerda, há quanto tempo as tarefas abertas estão abertas. A direita, em que pé elas estão. As duas leituras juntas mostram se a fila anda ou só cresce."
        quando={quando ? dataHora(quando) : null}
      >
        <AgingEStatus abertas={abertasDoProjeto} />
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
              <option value="sem-prazo">sem prazo</option>
              <option value="em-dia">em dia</option>
              <option value="acima90">acima de 90d</option>
              <option value="paradas">paradas &gt;30d</option>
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
                    <td className="px-2 py-2 text-right">
                      {link ? (
                        <a
                          href={link}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 whitespace-nowrap text-[11px] font-medium text-slate-700 hover:underline"
                        >
                          abrir <ArrowUpRight className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">sem link</span>
                      )}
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
  const { group: grupo } = useParams()
  return grupo ? <FilaDoProjeto /> : <ListaProjetos />
}
