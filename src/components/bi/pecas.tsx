/* Peças visuais do painel. A cor tem significado fixo em todo o app:
   vermelho = atrasado, âmbar = sem prazo, verde = em dia. Nunca use essas cores para outra coisa. */
import { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  abrirTarefaNoApp,
  DEEP_LINK_TAREFA_CONFIRMADO,
  linkBitrixTarefa,
  MOTIVO_SEM_DEEP_LINK,
  numero,
  pct,
} from '@/lib/bi'

export type Tom = 'vermelho' | 'ambar' | 'verde' | 'neutro'

const TOM_CAIXA: Record<Tom, string> = {
  vermelho: 'bg-red-50 text-red-700 border-red-200',
  ambar: 'bg-amber-50 text-amber-800 border-amber-200',
  verde: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  neutro: 'bg-slate-50 text-slate-600 border-slate-200',
}

const TOM_BARRA: Record<Tom, string> = {
  vermelho: 'bg-red-500',
  ambar: 'bg-amber-500',
  verde: 'bg-emerald-500',
  neutro: 'bg-slate-300',
}

const TOM_TEXTO: Record<Tom, string> = {
  vermelho: 'text-red-600',
  ambar: 'text-amber-600',
  verde: 'text-emerald-600',
  neutro: 'text-slate-500',
}

export function Etiqueta({
  tom,
  children,
  className,
}: {
  tom: Tom
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-5 whitespace-nowrap',
        TOM_CAIXA[tom],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function Ponto({ tom }: { tom: Tom }) {
  return <span className={cn('inline-block h-2 w-2 shrink-0 rounded-full', TOM_BARRA[tom])} />
}

export function Numero({
  rotulo,
  valor,
  casas = 0,
  sufixo,
  tom = 'neutro',
  quando,
  detalhe,
  para,
}: {
  rotulo: string
  valor: number | null
  casas?: number
  sufixo?: string
  tom?: Tom
  quando?: string | null
  detalhe?: ReactNode
  para?: string
}) {
  const corpo = (
    <div className="flex h-full flex-col justify-between rounded-xl border bg-card p-3 shadow-subtle sm:p-4">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:text-xs">
        {rotulo}
      </div>
      <div className={cn('mt-1 flex items-baseline gap-1', TOM_TEXTO[tom])}>
        <span className="text-2xl font-semibold leading-none tabular-nums sm:text-3xl">
          {valor === null ? '—' : numero(valor, casas)}
        </span>
        {sufixo ? <span className="text-sm font-medium">{sufixo}</span> : null}
      </div>
      {detalhe ? <div className="mt-1 text-[11px] text-muted-foreground">{detalhe}</div> : null}
      {quando ? <div className="mt-1 text-[10px] text-muted-foreground/80">de {quando}</div> : null}
    </div>
  )
  return para ? (
    <Link to={para} className="block h-full transition hover:opacity-80">
      {corpo}
    </Link>
  ) : (
    corpo
  )
}

export function Secao({
  titulo,
  explicacao,
  quando,
  acao,
  children,
  className,
}: {
  titulo: string
  explicacao?: ReactNode
  quando?: string | null
  acao?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('rounded-xl border bg-card shadow-subtle', className)}>
      <header className="flex flex-wrap items-start justify-between gap-2 border-b px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold sm:text-base">{titulo}</h2>
          {explicacao ? (
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground sm:text-xs">
              {explicacao}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {quando ? <span className="text-[10px] text-muted-foreground">de {quando}</span> : null}
          {acao}
        </div>
      </header>
      <div className="p-3 sm:p-4">{children}</div>
    </section>
  )
}

export function BarraTom({ partes }: { partes: { valor: number; tom: Tom; rotulo: string }[] }) {
  const total = partes.reduce((s, p) => s + p.valor, 0)
  if (!total) return <div className="h-2 rounded-full bg-slate-100" />
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-slate-100">
      {partes.map((p) =>
        p.valor > 0 ? (
          <div
            key={p.rotulo}
            title={`${p.rotulo}: ${p.valor}`}
            className={cn(TOM_BARRA[p.tom], 'h-full')}
            style={{ width: `${(p.valor / total) * 100}%` }}
          />
        ) : null,
      )}
    </div>
  )
}

export function Vazio({ titulo, explicacao }: { titulo: string; explicacao: string }) {
  return (
    <div className="rounded-lg border border-dashed px-4 py-8 text-center">
      <p className="text-sm font-medium">{titulo}</p>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
        {explicacao}
      </p>
    </div>
  )
}

export function Tabela({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
      <table className="w-full min-w-[560px] border-collapse text-left text-sm">{children}</table>
    </div>
  )
}

export function ThOrdenavel({
  rotulo,
  ativo,
  direcao,
  onClick,
  alinhamento = 'left',
}: {
  rotulo: string
  ativo: boolean
  direcao: 'asc' | 'desc'
  onClick: () => void
  alinhamento?: 'left' | 'right'
}) {
  return (
    <th
      className={cn(
        'sticky top-0 z-10 whitespace-nowrap border-b bg-card px-2 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground',
        alinhamento === 'right' ? 'text-right' : 'text-left',
      )}
    >
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1 hover:text-foreground"
      >
        {rotulo}
        <span className={cn('text-[9px]', ativo ? 'opacity-100' : 'opacity-30')}>
          {ativo && direcao === 'asc' ? '▲' : '▼'}
        </span>
      </button>
    </th>
  )
}

/* Abrir a tarefa: os DOIS botões que a documentação do Bitrix24 recomenda,
   porque não existe forma de o site saber se o desktop está instalado.
   "Abrir no app" fica desabilitado enquanto o formato do deep link de tarefa
   não for confirmado em teste — com o motivo no title, não em silêncio. */
export function AbrirTarefa({
  portal,
  idBitrix,
  compacto = false,
}: {
  portal: string
  idBitrix: number | string
  compacto?: boolean
}) {
  const link = linkBitrixTarefa(portal, idBitrix)
  if (!link) {
    return <span className="shrink-0 text-[10px] text-muted-foreground">link não configurado</span>
  }
  return (
    <div className="inline-flex shrink-0 items-center gap-1">
      <button
        type="button"
        onClick={() => abrirTarefaNoApp(portal, idBitrix)}
        disabled={!DEEP_LINK_TAREFA_CONFIRMADO}
        title={DEEP_LINK_TAREFA_CONFIRMADO ? 'Abrir no aplicativo Bitrix24' : MOTIVO_SEM_DEEP_LINK}
        className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Abrir no app
      </button>
      <a
        href={link}
        target="_blank"
        rel="noreferrer"
        title={`Abrir a tarefa #${idBitrix} no navegador`}
        className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
      >
        {compacto ? 'web' : 'Abrir no navegador'} <ArrowUpRight className="h-3 w-3" />
      </a>
    </div>
  )
}

/* Selo de atualização automática.
   Só diz "ao vivo" quando a inscrição de realtime foi ACEITA pelo servidor.
   Se o servidor recusar, mostra "manual" — a tela não promete atualização
   que não vai acontecer, e a diferença fica visível em vez de silenciosa. */
export function SeloAoVivo({ ativo, className }: { ativo: boolean; className?: string }) {
  return (
    <span
      title={
        ativo
          ? 'A tela recarrega sozinha quando chega coleta nova'
          : 'Sem atualização automática nesta sessão: use Reler'
      }
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium',
        ativo
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
          : 'border-slate-200 bg-slate-50 text-slate-500',
        className,
      )}
    >
      <span
        className={cn(
          'inline-block h-1.5 w-1.5 rounded-full',
          ativo ? 'bg-emerald-500' : 'bg-slate-400',
        )}
      />
      {ativo ? 'ao vivo' : 'manual'}
    </span>
  )
}

export function TextoPct({ valor, base }: { valor: number | null; base?: string }) {
  return (
    <>
      {pct(valor)}
      {base ? <span className="ml-1 text-[10px] text-muted-foreground">({base})</span> : null}
    </>
  )
}
