/* Coletas: de onde vem o número. Quem acompanha precisa saber quando o dado foi lido e se a leitura falhou. */
import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useDados } from '@/hooks/useDados'
import { coletadoEm, dataHora, dispararSync, numero } from '@/lib/bi'
import { Etiqueta, Secao, Tabela, Vazio } from '@/components/bi/pecas'

export default function Coletas() {
  const { dados, carregando, erro, recarregar } = useDados()
  const [rodando, setRodando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  async function sincronizar() {
    setRodando(true)
    setAviso(null)
    const r = await dispararSync()
    setAviso(r.mensagem)
    await recarregar()
    setRodando(false)
  }

  if (carregando) return <div className="h-40 animate-pulse rounded-xl border bg-white" />
  if (erro)
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        {erro}
      </div>
    )
  if (!dados) return null

  const quando = coletadoEm(dados.tarefas, dados.logs, dados.projetos)
  const ultimo = dados.logs[0]

  return (
    <div className="space-y-3">
      <Secao
        titulo="Coletas do Bitrix24"
        explicacao="Cada linha é uma leitura das filas. Se a última coleta falhou, os números do painel são os da coleta anterior — por isso a data aparece em todo lugar."
        quando={quando ? dataHora(quando) : null}
        acao={
          <button
            type="button"
            onClick={sincronizar}
            disabled={rodando}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={rodando ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
            Coletar agora
          </button>
        }
      >
        {aviso ? (
          <div className="mb-3 rounded-lg border bg-slate-50 px-2 py-1.5 text-xs text-slate-700">
            {aviso}
          </div>
        ) : null}

        {dados.logs.length === 0 ? (
          <Vazio
            titulo="Nenhuma coleta registrada"
            explicacao="O painel nunca leu as filas do Bitrix24. Sem coleta, os cartões mostram traço em vez de número — não zero inventado."
          />
        ) : (
          <Tabela>
            <thead>
              <tr>
                <th className="border-b px-2 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Início
                </th>
                <th className="border-b px-2 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Fim
                </th>
                <th className="border-b px-2 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Situação
                </th>
                <th className="border-b px-2 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Gatilho
                </th>
                <th className="border-b px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Tarefas
                </th>
                <th className="border-b px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Duração
                </th>
                <th className="border-b px-2 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Mensagem
                </th>
              </tr>
            </thead>
            <tbody>
              {dados.logs.map((l) => (
                <tr key={l.id} className="border-b last:border-0">
                  <td className="whitespace-nowrap px-2 py-2 text-xs tabular-nums">
                    {dataHora(l.iniciado_em)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs tabular-nums">
                    {dataHora(l.terminado_em)}
                  </td>
                  <td className="px-2 py-2">
                    <Etiqueta
                      tom={
                        l.status === 'ok' ? 'verde' : l.status === 'parcial' ? 'ambar' : 'vermelho'
                      }
                    >
                      {l.status || '—'}
                    </Etiqueta>
                  </td>
                  <td className="px-2 py-2 text-xs text-slate-600">{l.gatilho || '—'}</td>
                  <td className="px-2 py-2 text-right text-xs tabular-nums">
                    {numero(l.tarefas_lidas)}
                  </td>
                  <td className="px-2 py-2 text-right text-xs tabular-nums">
                    {l.duracao_seg ? `${numero(l.duracao_seg)}s` : '—'}
                  </td>
                  <td className="max-w-[320px] px-2 py-2 text-[11px] text-slate-600">
                    {l.mensagem || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        )}

        {dados.portal ? (
          <p className="mt-3 text-[11px] text-muted-foreground">
            Portal configurado: {dados.portal} — é o endereço usado no botão &quot;abrir&quot; de
            cada tarefa.
          </p>
        ) : (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-800">
            Endereço do portal Bitrix24 não configurado: as tarefas aparecem sem o atalho
            &quot;abrir&quot;. Sem ele, o gestor não chega à tarefa de origem.
          </p>
        )}

        {ultimo ? (
          <p className="mt-1 text-[11px] text-muted-foreground">
            Última coleta: {dataHora(ultimo.terminado_em || ultimo.iniciado_em)} ·{' '}
            {numero(ultimo.tarefas_lidas)} tarefas · {numero(ultimo.projetos)} filas.
          </p>
        ) : null}
      </Secao>
    </div>
  )
}
