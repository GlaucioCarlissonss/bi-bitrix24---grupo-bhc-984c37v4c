/* Equipe: quem está com a fila. Concentração de carga é risco operacional. */
import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useDados } from '@/hooks/useDados'
import { cargas, coletadoEm, dataHora, numero, pct, resumir } from '@/lib/bi'
import { BarraTom, Etiqueta, Numero, Secao, Tabela, Vazio } from '@/components/bi/pecas'

/* Encurta o nome para o eixo: "Maria Aparecida Silva" vira "Maria A.".
   O nome inteiro continua na tabela e no tooltip — no gráfico ele viraria
   texto sobreposto e ninguém leria. */
function nomeCurto(nome: string): string {
  const partes = nome.trim().split(/\s+/)
  if (partes.length === 1) return partes[0]
  return `${partes[0]} ${partes[partes.length - 1].charAt(0).toUpperCase()}.`
}

/* Gráfico comparativo entre pessoas.
   Compara DUAS coisas na mesma pessoa — quantas tarefas abertas ela carrega e
   quantas dessas estão vencidas — com barras lado a lado, na mesma escala.
   Escala única importa: com eixos independentes, uma pessoa com 3 abertas e 3
   vencidas pareceria igual a uma com 30 abertas e 3 vencidas. */
function ComparativoPessoas({
  lista,
  totalAbertas,
}: {
  lista: ReturnType<typeof cargas>
  totalAbertas: number
}) {
  const dados = useMemo(
    () =>
      lista
        .filter((c) => c.abertas > 0 || c.fechadas30 > 0)
        .slice(0, 12)
        .map((c) => ({
          nome: nomeCurto(c.nome),
          completo: c.nome,
          abertas: c.abertas,
          vencidas: c.vencidas,
          semPrazo: c.semPrazo,
          fechadas30: c.fechadas30,
          fracao: totalAbertas ? Math.round((c.abertas / totalAbertas) * 1000) / 10 : 0,
        })),
    [lista, totalAbertas],
  )

  if (dados.length < 2) {
    return (
      <Vazio
        titulo="Comparação precisa de mais de uma pessoa"
        explicacao="Só há uma pessoa com fila nesta coleta. Comparar uma pessoa com ela mesma não mostra nada — a comparação aparece quando a fila se divide."
      />
    )
  }

  const estourou = lista.filter((c) => c.abertas > 0 || c.fechadas30 > 0).length > dados.length

  return (
    <div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dados} margin={{ top: 6, right: 6, left: -18, bottom: 0 }} barGap={2}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis
              dataKey="nome"
              tick={{ fontSize: 10, fill: '#64748b' }}
              tickLine={false}
              axisLine={false}
              interval={0}
              // nomes longos inclinados: na horizontal eles se sobrepõem
              angle={dados.length > 5 ? -30 : 0}
              textAnchor={dados.length > 5 ? 'end' : 'middle'}
              height={dados.length > 5 ? 54 : 30}
            />
            <YAxis
              tick={{ fontSize: 10, fill: '#64748b' }}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
            />
            <Tooltip
              contentStyle={{ fontSize: 11, borderRadius: 8, borderColor: '#e2e8f0' }}
              labelFormatter={(_v, p: any) => p?.[0]?.payload?.completo || ''}
              formatter={(valor: any, chave: any) => [
                numero(Number(valor)),
                chave === 'abertas' ? 'abertas' : chave === 'vencidas' ? 'vencidas' : String(chave),
              ]}
            />
            <Legend
              wrapperStyle={{ fontSize: 11 }}
              formatter={(v) => (v === 'abertas' ? 'Abertas' : v === 'vencidas' ? 'Vencidas' : v)}
            />
            <Bar dataKey="abertas" fill="#0f172a" radius={[3, 3, 0, 0]} maxBarSize={26} />
            {/* vermelho só para vencida: mesma cor que significa atraso no painel todo */}
            <Bar dataKey="vencidas" fill="#dc2626" radius={[3, 3, 0, 0]} maxBarSize={26} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {estourou ? (
        <p className="mt-1 text-[11px] text-muted-foreground">
          Mostrando as {dados.length} maiores filas. A tabela abaixo tem todas.
        </p>
      ) : null}
    </div>
  )
}

export default function Equipe() {
  const { dados, erro, carregando } = useDados()

  const lista = useMemo(
    () => (dados ? cargas(dados.tarefas).sort((a, b) => b.abertas - a.abertas) : []),
    [dados],
  )
  const abertasTotal = useMemo(
    () => (dados ? dados.tarefas.filter((t) => t.aberta).length : 0),
    [dados],
  )
  const resumo = useMemo(() => resumir(dados?.tarefas || []), [dados])
  const quando = dados ? coletadoEm(dados.tarefas, dados.logs, dados.projetos) : null

  if (carregando) return <div className="h-56 animate-pulse rounded-xl border bg-white" />
  if (erro)
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        {erro}
      </div>
    )
  if (!dados) return null

  if (!dados.tarefas.length) {
    return (
      <Secao titulo="Equipe" explicacao="Carga por responsável">
        <Vazio
          titulo="Aguardando a primeira sincronização"
          explicacao="A carga por pessoa aparece aqui depois que as tarefas do Bitrix24 chegam ao painel. Sem coleta, não há número — nem zero."
        />
      </Secao>
    )
  }

  const maior = lista[0]
  const concentracao = abertasTotal ? Math.round((maior.abertas / abertasTotal) * 1000) / 10 : null

  return (
    <div className="space-y-3">
      {concentracao !== null && concentracao >= 40 ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-800 sm:text-sm">
          <strong>Risco de pessoa única:</strong> {maior.nome} responde por {pct(concentracao)} das
          tarefas abertas ({maior.abertas} de {abertasTotal}). Se essa pessoa sair de férias ou
          adoecer, a fila para.
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <Numero rotulo="Pessoas com fila" valor={lista.filter((c) => c.abertas > 0).length} />
        <Numero rotulo="Abertas no total" valor={abertasTotal} />
        <Numero rotulo="Maior fila" valor={maior.abertas} detalhe={maior.nome} tom="vermelho" />
        <Numero
          rotulo="Concentração"
          valor={concentracao}
          sufixo="%"
          tom={concentracao >= 40 ? 'vermelho' : 'neutro'}
        />
      </div>

      <Secao
        titulo="Comparação entre pessoas"
        explicacao="Barra escura é o total de tarefas abertas; vermelha é quanto disso já venceu. Mesma escala para todos, então a altura diz o tamanho da fila e o vermelho diz o quanto dela está atrasada."
        quando={quando ? dataHora(quando) : null}
      >
        <ComparativoPessoas lista={lista} totalAbertas={abertasTotal} />
      </Secao>

      <Secao
        titulo="Carga por responsável"
        explicacao="Quem tem mais tarefa aberta, quanto disso já venceu e há quanto tempo está parado. Ordenado pela fila."
        quando={quando ? dataHora(quando) : null}
      >
        <Tabela>
          <thead>
            <tr>
              <th className="sticky top-0 z-10 border-b bg-card px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Responsável
              </th>
              <th className="sticky top-0 z-10 border-b bg-card px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Abertas
              </th>
              <th className="sticky top-0 z-10 border-b bg-card px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                % da fila
              </th>
              <th className="sticky top-0 z-10 border-b bg-card px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Vencidas
              </th>
              <th className="sticky top-0 z-10 border-b bg-card px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                +90 dias
              </th>
              <th className="sticky top-0 z-10 border-b bg-card px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Sem prazo
              </th>
              <th className="sticky top-0 z-10 border-b bg-card px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Concluídas 30d
              </th>
              <th className="sticky top-0 z-10 border-b bg-card px-2 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Idade mediana
              </th>
              <th className="sticky top-0 z-10 border-b bg-card px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Composição
              </th>
            </tr>
          </thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id} className="border-b last:border-0">
                <td className="px-2 py-2 text-sm font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    {c.nome}
                    {c.id === maior.id &&
                    c.abertas > 1 &&
                    concentracao !== null &&
                    concentracao >= 40 ? (
                      <Etiqueta tom="ambar">concentra a fila</Etiqueta>
                    ) : null}
                  </span>
                </td>
                <td className="px-2 py-2 text-right text-sm tabular-nums">{numero(c.abertas)}</td>
                <td className="px-2 py-2 text-right text-xs tabular-nums text-muted-foreground">
                  {pct(abertasTotal ? Math.round((c.abertas / abertasTotal) * 1000) / 10 : null)}
                </td>
                <td className="px-2 py-2 text-right text-sm tabular-nums text-red-600">
                  {numero(c.vencidas)}
                </td>
                <td className="px-2 py-2 text-right text-xs tabular-nums">{numero(c.acima90)}</td>
                <td className="px-2 py-2 text-right text-xs tabular-nums">{numero(c.semPrazo)}</td>
                <td className="px-2 py-2 text-right text-xs tabular-nums">
                  {numero(c.fechadas30)}
                </td>
                <td className="px-2 py-2 text-right text-xs tabular-nums">
                  {c.idadeMediana === null ? '—' : `${numero(c.idadeMediana, 0)} d`}
                </td>
                <td className="px-2 py-2">
                  <div className="w-24">
                    <BarraTom
                      partes={[
                        { valor: Math.max(0, c.vencidas), tom: 'vermelho', rotulo: 'vencidas' },
                        { valor: Math.max(0, c.semPrazo), tom: 'ambar', rotulo: 'sem prazo' },
                        {
                          valor: Math.max(0, c.abertas - c.vencidas - c.semPrazo),
                          tom: 'verde',
                          rotulo: 'em dia',
                        },
                      ]}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </Tabela>
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          {numero(resumo.abertas)} tarefas abertas, {numero(resumo.vencidas)} com prazo vencido e{' '}
          {numero(resumo.semPrazo)} sem prazo definido. A barra de composição usa a mesma cor do
          resto do painel: vermelho atrasado, âmbar sem prazo, verde em dia.
        </p>
      </Secao>
    </div>
  )
}
