/* Coletas: de onde vem o número e quando ele foi lido.
   Se a última leitura falhou, o painel mostra o dado da anterior — e diz isso. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Upload } from 'lucide-react'
import { useDados } from '@/hooks/useDados'
import { coletadoEm, dataHora, numero } from '@/lib/bi'
import { Etiqueta, Secao, Tabela, Vazio } from '@/components/bi/pecas'

export default function Coletas() {
  const { dados, carregando, erro, recarregar } = useDados()
  const [relendo, setRelendo] = useState(false)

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
  const falhou = ultimo && ultimo.status === 'erro'

  return (
    <div className="space-y-3">
      <Secao
        titulo="Coletas recebidas"
        explicacao="Cada linha é uma entrada de dados. Datas e horas em America/Sao_Paulo. O painel nunca altera nada no Bitrix24: só lê."
        quando={quando ? dataHora(quando) : null}
        acao={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={async () => {
                setRelendo(true)
                await recarregar()
                setRelendo(false)
              }}
              disabled={relendo}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={relendo ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
              Reler
            </button>
            <Link
              to="/enviar"
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Enviar dados
            </Link>
          </div>
        }
      >
        {falhou ? (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] leading-relaxed text-red-800">
            A última entrada de dados falhou. Os números do painel são da coleta anterior
            {quando ? ` (${dataHora(quando)})` : ''} — não são de agora.
          </div>
        ) : null}

        {dados.logs.length === 0 ? (
          <Vazio
            titulo="Nenhuma coleta registrada"
            explicacao="O painel ainda não recebeu nenhuma foto das filas do Bitrix24. Enquanto isso, os cartões mostram traço em vez de número — zero aqui seria invenção."
          />
        ) : (
          <Tabela>
            <thead>
              <tr>
                <th className="border-b px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Início
                </th>
                <th className="border-b px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Fim
                </th>
                <th className="border-b px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Situação
                </th>
                <th className="border-b px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Origem
                </th>
                <th className="border-b px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Tarefas
                </th>
                <th className="border-b px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Filas
                </th>
                <th className="border-b px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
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
                      {l.status === 'ok' ? 'ok' : l.status || '—'}
                    </Etiqueta>
                  </td>
                  <td className="px-2 py-2 text-xs text-slate-600">{l.gatilho || '—'}</td>
                  <td className="px-2 py-2 text-right text-xs tabular-nums">
                    {numero(l.tarefas_lidas)}
                  </td>
                  <td className="px-2 py-2 text-right text-xs tabular-nums">
                    {numero(l.projetos)}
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
            Endereço do portal configurado: {dados.portal} — é o que o botão &quot;Bitrix&quot; de
            cada tarefa usa.
          </p>
        ) : (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] leading-relaxed text-amber-800">
            Endereço do portal Bitrix24 ainda não configurado: as tarefas aparecem sem o atalho para
            o Bitrix. Sem ele, o gestor vê o problema mas não chega à tarefa de origem.
          </p>
        )}
      </Secao>
    </div>
  )
}
