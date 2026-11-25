import { AlertCircle, Clock } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { dataHora } from '@/lib/bi'

/** Estado vazio honesto: nunca mostra zero sem explicar por quê,
    e diz quando o dado deve chegar. */
export function SemDados({
  titulo,
  descricao,
  proximaColeta,
  erro,
}: {
  titulo: string
  descricao?: string
  proximaColeta?: string | null
  erro?: string | null
}) {
  return (
    <Card>
      <CardContent className="py-14 text-center">
        {erro ? (
          <AlertCircle className="mx-auto mb-3 h-8 w-8 text-red-500" />
        ) : (
          <Clock className="mx-auto mb-3 h-8 w-8 text-amber-500" />
        )}
        <p className="font-medium">{titulo}</p>
        {descricao && (
          <p className="mx-auto mt-1 max-w-xl text-sm text-muted-foreground">{descricao}</p>
        )}
        {erro && <p className="mx-auto mt-3 max-w-xl text-xs text-red-600">{erro}</p>}
        {proximaColeta && (
          <p className="mt-4 text-xs text-muted-foreground">
            Próxima coleta prevista: <span className="font-medium">{dataHora(proximaColeta)}</span>
          </p>
        )}
        <p className="mt-1 text-[11px] text-muted-foreground">
          Nenhum número é exibido antes do primeiro carregamento — zero aqui seria mentira, não
          ausência de dado.
        </p>
      </CardContent>
    </Card>
  )
}

/** Rodapé de procedência: de onde veio o número e de quando ele é. */
export function Procedencia({ coletadoEm }: { coletadoEm: string | null }) {
  return (
    <p className="mt-6 text-center text-xs text-muted-foreground">
      {coletadoEm
        ? `Dados coletados em ${dataHora(coletadoEm)} (America/Sao_Paulo) · sincronização diária às 03:00`
        : 'Aguardando a primeira sincronização'}
    </p>
  )
}
