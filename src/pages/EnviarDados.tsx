/* Entrada de dados: envia o arquivo das tarefas (JSON do Bitrix24 ou do exportador)
   e o painel recalcula tudo. É o caminho quando a coleta automática ainda não está ligada. */
import { useRef, useState } from 'react'
import { Upload, FileJson, CheckCircle2 } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { useDados } from '@/hooks/useDados'
import { dataHora, numero } from '@/lib/bi'
import { Secao } from '@/components/bi/pecas'

type Resultado = {
  ok: boolean
  mensagem: string
  tarefas_lidas?: number
  recebidas?: number
  ignoradas?: number
  projetos?: number
  duracao_seg?: number
}

export default function EnviarDados() {
  const { recarregar } = useDados()
  const entrada = useRef<HTMLInputElement | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [nomeArquivo, setNomeArquivo] = useState('')

  async function enviar(arquivo: File) {
    setNomeArquivo(arquivo.name)
    setErro(null)
    setResultado(null)
    setEnviando(true)
    try {
      const texto = await arquivo.text()
      const json = JSON.parse(texto)
      const lista = Array.isArray(json)
        ? json
        : json.tarefas || json.tasks || json.items || json.result || null
      if (!Array.isArray(lista)) {
        throw new Error(
          'O arquivo não tem uma lista de tarefas. Esperado: um array ou {"tarefas": [...]}.',
        )
      }
      const r: Resultado = await pb.send('/backend/v1/bhc-importar', {
        method: 'POST',
        body: { tarefas: lista, coletado_em: json.coletado_em || undefined },
      })
      setResultado(r)
      await recarregar()
    } catch (err: any) {
      const msg =
        err?.response?.mensagem ||
        err?.response?.message ||
        err?.message ||
        'Não foi possível enviar o arquivo.'
      setErro(String(msg))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="space-y-3">
      <Secao
        titulo="Enviar o arquivo das tarefas"
        explicacao="Aceita o JSON com as tarefas das filas (lista direta ou dentro de “tarefas”). Reenviar o mesmo arquivo não duplica nada: cada tarefa é reconhecida pelo número do Bitrix24."
      >
        <div
          className="rounded-xl border-2 border-dashed p-4 text-center"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const f = e.dataTransfer.files?.[0]
            if (f) enviar(f)
          }}
        >
          <FileJson className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-sm font-medium">Arraste o arquivo aqui</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            ou escolha no aparelho · .json de até alguns MB
          </p>
          <input
            ref={entrada}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) enviar(f)
            }}
          />
          <button
            type="button"
            disabled={enviando}
            onClick={() => entrada.current?.click()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            {enviando ? 'Enviando…' : 'Escolher arquivo'}
          </button>
          {nomeArquivo ? (
            <p className="mt-2 text-[11px] text-muted-foreground">{nomeArquivo}</p>
          ) : null}
        </div>

        {erro ? (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800">
            {erro}
          </div>
        ) : null}

        {resultado ? (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" /> {resultado.mensagem}
            </p>
            <ul className="mt-1 space-y-0.5 text-[11px] text-emerald-800/90">
              <li>{numero(resultado.tarefas_lidas)} tarefas gravadas no painel</li>
              <li>{numero(resultado.projetos)} filas atualizadas</li>
              {resultado.ignoradas ? (
                <li>{numero(resultado.ignoradas)} linha(s) sem número ou sem grupo — ignoradas</li>
              ) : null}
              <li>
                processado em {numero(resultado.duracao_seg)}s ·{' '}
                {dataHora(new Date().toISOString())}
              </li>
            </ul>
          </div>
        ) : null}
      </Secao>

      <Secao
        titulo="O que o arquivo precisa ter"
        explicacao="Cada tarefa precisa de dois campos para entrar: o número dela e o grupo (projeto)."
      >
        <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">
          {`{
  "coletado_em": "2026-11-24T23:00:00Z",
  "tarefas": [
    {
      "id": 12345,
      "GROUP_ID": 331,
      "TITLE": "Revisar integração do convênio",
      "STATUS": 2,
      "DEADLINE": "2026-11-10T18:00:00Z",
      "CREATED_DATE": "2026-09-01T12:00:00Z",
      "CLOSED_DATE": null,
      "RESPONSIBLE_ID": 42,
      "RESPONSIBLE_NAME": "Fulano de Tal"
    }
  ]
}`}
        </pre>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          Também aceita os nomes já em português (id_bitrix, projeto_group_id, titulo, prazo,
          criada_em, responsavel_nome). Status 5 é tarefa concluída; os outros contam como aberta.
          Sem data de prazo, a tarefa entra como “sem prazo” — e aparece em âmbar, nunca em verde.
        </p>
      </Secao>
    </div>
  )
}
