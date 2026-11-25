/* Coletas: de onde vem o número e quando ele foi lido.
   Se a última leitura falhou, o painel mostra o dado da anterior — e diz isso.

   Aqui também mora a verdade sobre o canal: quem lê o Bitrix é o N8N, não o
   assistente. O botão "Reler" só relê o banco; "Buscar agora" dispara o N8N. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Upload, Download, CheckCircle2, AlertTriangle } from 'lucide-react'
import { useDados } from '@/hooks/useDados'
import { coletadoEm, dataHora, numero, estadoDoCanal } from '@/lib/bi'
import { Etiqueta, Secao, Tabela, Vazio } from '@/components/bi/pecas'

export default function Coletas() {
  const { dados, carregando, erro, recarregar, sincronizar, sincronizando } = useDados()
  const [relendo, setRelendo] = useState(false)
  const [canal, setCanal] = useState<any>(null)
  const [conferindo, setConferindo] = useState(false)
  const [recado, setRecado] = useState<string | null>(null)
  const [ruim, setRuim] = useState(false)

  async function conferir() {
    setConferindo(true)
    const c = await estadoDoCanal()
    setCanal(c)
    setConferindo(false)
    if (c) {
      setRecado(c.mensagem)
      setRuim(!c.ok)
    }
  }

  async function buscar() {
    setRecado(null)
    setRuim(false)
    await sincronizar()
    setRecado('Busca concluída no Bitrix24 pelo N8N.')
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
  const falhou = ultimo && ultimo.status === 'erro'

  return (
    <div className="space-y-3">
      <Secao
        titulo="Atualizar os números"
        explicacao="A busca no Bitrix24 roda no N8N, não no assistente — assim a atualização não consome crédito. O painel só recebe o resultado já lido."
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={buscar}
            disabled={sincronizando}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
          >
            <Download className={sincronizando ? 'h-3.5 w-3.5 animate-bounce' : 'h-3.5 w-3.5'} />
            {sincronizando ? 'Buscando no Bitrix…' : 'Buscar agora (pelo N8N)'}
          </button>
          <button
            type="button"
            onClick={conferir}
            disabled={conferindo}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={conferindo ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
            Testar canal
          </button>
          <button
            type="button"
            onClick={async () => {
              setRelendo(true)
              await recarregar()
              setRelendo(false)
            }}
            disabled={relendo}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={relendo ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
            Reler esta tela
          </button>
        </div>

        {recado ? (
          <div
            className={
              'mt-2 flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] leading-relaxed ' +
              (ruim
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800')
            }
          >
            {ruim ? (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <span>{recado}</span>
          </div>
        ) : null}

        {canal ? (
          <div className="mt-2 grid gap-1 text-[11px] text-slate-600 sm:grid-cols-3">
            <div>
              N8N: <strong>{canal.n8n ? 'respondendo' : 'fora'}</strong>
            </div>
            <div>
              Bitrix24: <strong>{canal.bitrix ? 'acessível' : 'sem resposta'}</strong>
            </div>
            <div className="text-muted-foreground">testado {dataHora(canal.verificado_em)}</div>
          </div>
        ) : null}

        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          &quot;Reler esta tela&quot; não busca nada novo: só lê o que já está no painel. Quem traz
          dado novo é o botão verde, que aciona o workflow do N8N.
        </p>
      </Secao>

      <Secao
        titulo="Coletas recebidas"
        explicacao="Cada linha é uma entrada de dados. Datas e horas em America/Sao_Paulo. O painel nunca altera nada no Bitrix24: só lê."
        quando={quando ? dataHora(quando) : null}
        acao={
          <Link
            to="/enviar"
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Enviar dados
          </Link>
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
            Portal configurado: {dados.portal} — é o que o link de cada tarefa usa para abrir o
            Bitrix24.
          </p>
        ) : (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] leading-relaxed text-amber-800">
            Endereço do portal Bitrix24 ainda não configurado: as tarefas aparecem sem link. Sem
            ele, o gestor vê o problema mas não chega à tarefa de origem.
          </p>
        )}
      </Secao>
    </div>
  )
}
