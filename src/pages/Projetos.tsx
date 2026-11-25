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
  linkBitrix,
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
                      <div className="text-base font-semibold tabular-nums">
                        {numero(r.abertas)}
                      </div>
                      <div className="text-[10px] text-muted-foreground">em aberto</div>
                    </div>
                    <div className="rounded-md bg-red-50 py-1">
                      <div className="text-base font-semibold tabular-nums text-red-700">
                        {numero(r.vencidas)}
                      </div>
                      <div className="text-[10px] text-red-600/80">atrasadas</div>
                    </div>
                    <div className="rounded-md bg-amber-50 py-1">
                      <div className="text-base font-semibold tabular-nums text-amber-700">
                        {numero(r.semPrazo)}
                      </div>
                      <div className="text-[10px] text-amber-700/80">sem prazo</div>
                    </div>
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
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    aderência {pct(r.aderencia)} · lead{' '}
                    {r.leadMediano === null ? '—' : `${numero(r.leadMediano, 1)}d`}
                  </p>
                </Link>
              )
            })}
          </div>
        )}
      </Secao>
    </div>
  )
}

function DetalheProjeto({ groupId }: { groupId: number }) {
  const { dados, carregando, erro } = useDados()
  const [params, setParams] = useSearchParams()
  const filtro = params.get('filtro') || 'todas'
  const [busca, setBusca] = useState('')
  const [coluna, setColuna] = useState<Coluna>('criticidade')
  const [direcao, setDirecao] = useState<'asc' | 'desc'>('desc')
  const [soAbertas, setSoAbertas] = useState(true)

  const agora = Date.now()
  const projeto = dados?.projetos.find((p) => p.group_id === groupId)
  const quando = dados ? coletadoEm(dados.tarefas, dados.logs, dados.projetos) : null

  const doProjeto = useMemo(
    () => (dados ? dados.tarefas.filter((t) => t.projeto_group_id === groupId) : []),
    [dados, groupId],
  )
  const resumo = useMemo(() => resumir(doProjeto, agora), [doProjeto, agora])

  const visiveis = useMemo(() => {
    let lista = doProjeto
    if (soAbertas) lista = lista.filter((t) => t.aberta)
    if (filtro === 'vencidas')
      lista = lista.filter((t) => semaforoDaTarefa(t, agora) === 'vermelho')
    else if (filtro === 'sem_prazo')
      lista = lista.filter((t) => semaforoDaTarefa(t, agora) === 'ambar')
    else if (filtro === 'acima90') lista = lista.filter((t) => (t.aging_dias || 0) > 90)
    else if (filtro === 'paradas') lista = lista.filter((t) => (t.dias_parada || 0) >= 30)
    if (busca.trim()) {
      const q = busca.trim().toLowerCase()
      lista = lista.filter(
        (t) =>
          (t.titulo || '').toLowerCase().includes(q) ||
          (t.responsavel_nome || '').toLowerCase().includes(q) ||
          String(t.id_bitrix).includes(q),
      )
    }
    const sinal = direcao === 'asc' ? 1 : -1
    const valor = (t: Tarefa) => {
      switch (coluna) {
        case 'titulo':
          return (t.titulo || '').toLowerCase()
        case 'responsavel':
          return (t.responsavel_nome || '').toLowerCase()
        case 'prazo':
          return t.prazo ? new Date(t.prazo.replace(' ', 'T')).getTime() : Number.MAX_SAFE_INTEGER
        case 'idade':
          return t.aging_dias || 0
        case 'parada':
          return t.dias_parada || 0
        case 'situacao':
          return situacaoPeso(t, agora) * 100000 + diasVencido(t, agora)
        default:
          return situacaoPeso(t, agora) * 100000 + diasVencido(t, agora) * 100 + (t.aging_dias || 0)
      }
    }
    return lista.slice().sort((a, b) => {
      const va = valor(a)
      const vb = valor(b)
      if (typeof va === 'string' || typeof vb === 'string') {
        return String(va).localeCompare(String(vb), 'pt-BR') * sinal
      }
      return ((va as number) - (vb as number)) * sinal
    })
  }, [doProjeto, soAbertas, filtro, busca, coluna, direcao, agora])

  function ordenar(c: Coluna) {
    if (coluna === c) setDirecao((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setColuna(c)
      setDirecao(c === 'titulo' || c === 'responsavel' ? 'asc' : 'desc')
    }
  }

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
      <Link
        to="/projetos"
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Todas as filas
      </Link>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        <Numero
          rotulo="Em aberto"
          valor={resumo.abertas}
          quando={quando ? dataHora(quando) : null}
        />
        <Numero
          rotulo="Fora do prazo"
          valor={resumo.vencidas}
          tom={resumo.vencidas > 0 ? 'vermelho' : 'verde'}
          quando={quando ? dataHora(quando) : null}
          para={`/projetos/${groupId}?filtro=vencidas`}
        />
        <Numero
          rotulo="Mais de 90 dias"
          valor={resumo.acima90}
          tom={resumo.acima90 > 0 ? 'vermelho' : 'verde'}
          quando={quando ? dataHora(quando) : null}
          para={`/projetos/${groupId}?filtro=acima90`}
        />
        <Numero
          rotulo="Sem prazo"
          valor={resumo.semPrazo}
          tom={resumo.semPrazo > 0 ? 'ambar' : 'verde'}
          quando={quando ? dataHora(quando) : null}
          para={`/projetos/${groupId}?filtro=sem_prazo`}
        />
        <Numero
          rotulo="Aderência"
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

      <Secao
        titulo={projeto ? projeto.nome : `Grupo ${groupId}`}
        explicacao={`${numero(doProjeto.length)} tarefas lidas no Bitrix · ${numero(resumo.fechadas)} já concluídas · lead time mediano ${
          resumo.leadMediano === null ? '—' : numero(resumo.leadMediano, 1) + ' dias'
        }`}
        quando={quando ? dataHora(quando) : null}
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[150px] flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar título, pessoa ou número"
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-7 pr-2 text-xs outline-none focus:border-slate-900"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {[
              { chave: 'todas', rotulo: 'Todas' },
              { chave: 'vencidas', rotulo: 'Fora do prazo' },
              { chave: 'sem_prazo', rotulo: 'Sem prazo' },
              { chave: 'acima90', rotulo: '+90 dias' },
              { chave: 'paradas', rotulo: 'Paradas' },
            ].map((f) => (
              <button
                key={f.chave}
                type="button"
                onClick={() => {
                  const p = new URLSearchParams(params)
                  if (f.chave === 'todas') p.delete('filtro')
                  else p.set('filtro', f.chave)
                  setParams(p, { replace: true })
                }}
                className={
                  filtro === f.chave
                    ? 'rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium text-white'
                    : 'rounded-md border px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50'
                }
              >
                {f.rotulo}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSoAbertas((v) => !v)}
              className={
                soAbertas
                  ? 'rounded-md border border-slate-900 px-2 py-1 text-[11px] font-medium text-slate-900'
                  : 'rounded-md border px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-50'
              }
            >
              {soAbertas ? 'Só em aberto' : 'Todas as tarefas'}
            </button>
          </div>
        </div>

        {visiveis.length === 0 ? (
          <Vazio
            titulo="Nenhuma tarefa neste recorte"
            explicacao="Troque o filtro ou a busca. Isso não significa fila vazia — significa que nenhuma tarefa atende ao filtro escolhido."
          />
        ) : (
          <>
            <Tabela>
              <thead>
                <tr>
                  <ThOrdenavel
                    rotulo="Situação"
                    ativo={coluna === 'situacao' || coluna === 'criticidade'}
                    direcao={direcao}
                    onClick={() => ordenar('criticidade')}
                  />
                  <ThOrdenavel
                    rotulo="Tarefa"
                    ativo={coluna === 'titulo'}
                    direcao={direcao}
                    onClick={() => ordenar('titulo')}
                  />
                  <ThOrdenavel
                    rotulo="Responsável"
                    ativo={coluna === 'responsavel'}
                    direcao={direcao}
                    onClick={() => ordenar('responsavel')}
                  />
                  <ThOrdenavel
                    rotulo="Prazo"
                    ativo={coluna === 'prazo'}
                    direcao={direcao}
                    onClick={() => ordenar('prazo')}
                  />
                  <ThOrdenavel
                    rotulo="Idade"
                    alinhamento="right"
                    ativo={coluna === 'idade'}
                    direcao={direcao}
                    onClick={() => ordenar('idade')}
                  />
                  <ThOrdenavel
                    rotulo="Parada"
                    alinhamento="right"
                    ativo={coluna === 'parada'}
                    direcao={direcao}
                    onClick={() => ordenar('parada')}
                  />
                  <th className="sticky top-0 z-10 border-b bg-card px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {visiveis.slice(0, 300).map((t) => {
                  const tom = semaforoDaTarefa(t, agora)
                  const link = linkBitrix(dados.portal, t)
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
                          <span className="text-[10px] tabular-nums text-muted-foreground">
                            #{t.id_bitrix}
                          </span>
                          {t.reaberta ? (
                            <span className="rounded bg-slate-100 px-1 text-[10px] text-slate-600">
                              reaberta
                            </span>
                          ) : null}
                        </div>
                        <p className="line-clamp-2 text-xs leading-snug">
                          {t.titulo || '(sem título)'}
                        </p>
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
            {visiveis.length > 300 ? (
              <p className="mt-2 text-[11px] text-muted-foreground">
                Mostrando 300 de {numero(visiveis.length)}. Use a busca ou o filtro para estreitar.
              </p>
            ) : null}
          </>
        )}
      </Secao>
    </div>
  )
}

export default function Projetos() {
  const { group } = useParams()
  const grupo = group ? parseInt(group, 10) : null
  if (grupo && !isNaN(grupo)) return <DetalheProjeto groupId={grupo} />
  return <ListaProjetos />
}
