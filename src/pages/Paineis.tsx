/* PAINÉIS DE TV — criar, editar, duplicar, apagar e pegar o link de cada painel.
 *
 * POR QUE ESTA TELA EXISTE: a TV da parede mostra um recorte, e recorte é
 * decisão de gestão. Antes existia UMA chave e UM recorte; mudar a TV da
 * diretoria mudava a da operação. Agora cada painel tem nome, projetos
 * marcados, ritmo próprio e chave própria, e revogar o link de um não toca nos
 * outros.
 *
 * SELEÇÃO POR CHECKBOX com busca e contador "X de N": com 57 projetos, um
 * <select multiple> é armadilha (ctrl+clique apaga a seleção anterior e no
 * celular não funciona).
 *
 * A GRAVAÇÃO PASSA POR /backend/v1/bhc-paineis: bhc_paineis tem updateRule null
 * de propósito (PATCH dá 403). É a rota que valida e registra.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  Copy as CopyIcon,
  ExternalLink,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { useSessao } from '@/lib/auth'
import { Secao, Vazio } from '@/components/bi/pecas'

type Painel = {
  id: string
  nome: string
  /** texto do cabeçalho da TV; separado do nome interno da lista */
  titulo?: string
  slug: string
  grupos: number[]
  token: string
  tv_segundos_slide: number
  tv_blocos: string
  ativo: boolean
}
type Projeto = {
  group_id: number
  nome: string
  abertas: number
  /** true = está entre os 10 maiores; false = só aparece porque já está no painel */
  no_topo?: boolean
  total?: number
}
type Resposta = {
  ok: boolean
  paineis: Painel[]
  projetos: Projeto[]
  total_projetos: number
  total_com_fila?: number
  sem_projeto_abertas?: number
  limite_lista?: number
  max_projetos?: number
  ritmo?: { padrao: number; min: number; max: number }
  padrao: { segundos_slide: number; blocos: Record<string, boolean> }
}

/* Limites de produto, iguais aos da rota /backend/v1/bhc-paineis. Duplicados
   aqui de propósito: a tela precisa travar o 6º antes de o pedido sair, e o
   servidor precisa recusar mesmo que a tela mude. Os dois lados concordam. */
/* A lista oferece SÓ os 10 projetos com mais abertas, em ordem decrescente —
   o corte é do servidor, e aqui só se fatia o que veio. Ordem fixa no código
   ficaria errada no dia em que a fila de um projeto crescer. */
const LIMITE_LISTA = 10
const MAX_PROJETOS = 5
const RITMO_MIN = 30
const RITMO_MAX = 600
const RITMO_PADRAO = 60
const TITULO_MAX = 60

const BLOCOS = [
  { chave: 'numeros', nome: 'Os cinco números' },
  { chave: 'aging', nome: 'Idade da fila' },
  { chave: 'carga', nome: 'Carga por pessoa' },
  { chave: 'serie', nome: 'Backlog ao longo do tempo' },
  { chave: 'risco', nome: 'O que explica os números' },
]

function urlDoToken(token: string): string {
  if (typeof window === 'undefined' || !token) return ''
  return `${window.location.origin}/tv?k=${encodeURIComponent(token)}`
}

export default function Paineis() {
  const usuario = useSessao()
  const [dados, setDados] = useState<Resposta | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [recado, setRecado] = useState<string | null>(null)
  const [editando, setEditando] = useState<Painel | 'novo' | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const r: Resposta = await pb.send('/backend/v1/bhc-paineis', {
        method: 'POST',
        body: { action: 'list' },
      })
      if (!r?.ok) throw new Error('A lista de painéis não veio.')
      setDados(r)
    } catch (err: any) {
      setErro(err?.response?.mensagem || err?.message || 'Não consegui ler os painéis.')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    if (usuario?.admin) carregar()
  }, [usuario?.admin, carregar])

  async function agir(corpo: Record<string, unknown>, mensagemOk: string) {
    setErro(null)
    try {
      const r = await pb.send('/backend/v1/bhc-paineis', { method: 'POST', body: corpo })
      if (!r?.ok) throw new Error(r?.mensagem || 'A ação não completou.')
      setRecado(mensagemOk)
      window.setTimeout(() => setRecado(null), 6000)
      await carregar()
    } catch (err: any) {
      setErro(
        err?.response?.mensagem ||
          err?.response?.data?.mensagem ||
          err?.message ||
          'A ação não completou.',
      )
    }
  }

  if (!usuario?.admin) {
    return (
      <Vazio
        titulo="Somente o administrador abre esta tela"
        explicacao="O painel de TV mostra número sem senha, e o link é a chave. Por isso só o administrador cria, edita e revoga painel."
      />
    )
  }
  if (carregando && !dados) return <div className="h-40 animate-pulse rounded-xl border bg-white" />

  return (
    <div className="space-y-3">
      <Secao
        titulo="Painéis de TV"
        explicacao="Cada painel tem o seu link e mostra só os projetos marcados nele. Uma TV na diretoria e outra na operação podem ver recortes diferentes, e trocar o link de uma não mexe na outra."
        acao={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={carregar}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Reler
            </button>
            <button
              type="button"
              onClick={() => setEditando('novo')}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Novo painel
            </button>
          </div>
        }
      >
        {erro ? (
          <p className="mb-2 rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
            {erro}
          </p>
        ) : null}
        {recado ? (
          <p className="mb-2 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-xs text-emerald-800">
            {recado}
          </p>
        ) : null}

        {!dados?.paineis?.length ? (
          <Vazio
            titulo="Nenhum painel criado"
            explicacao="Crie o primeiro painel para ter um link de TV."
          />
        ) : (
          <ul className="space-y-2">
            {dados.paineis.map((p) => (
              <CartaoPainel
                key={p.id}
                painel={p}
                projetos={dados.projetos}
                onEditar={() => setEditando(p)}
                onDuplicar={() =>
                  agir(
                    { action: 'duplicar', id: p.id, nome: `${p.nome} (cópia)` },
                    'Painel duplicado. O link da cópia é novo, o do original não mudou.',
                  )
                }
                onRevogar={() =>
                  agir(
                    { action: 'novo_token', id: p.id },
                    'Link trocado: o endereço antigo deste painel deixou de valer. Os outros painéis não foram afetados.',
                  )
                }
                onApagar={() =>
                  agir(
                    { action: 'apagar', id: p.id },
                    'Painel apagado. O link dele deixou de valer.',
                  )
                }
              />
            ))}
          </ul>
        )}
      </Secao>

      {editando ? (
        <EditorPainel
          painel={editando === 'novo' ? null : editando}
          projetos={dados?.projetos || []}
          padrao={dados?.padrao}
          semProjeto={dados?.sem_projeto_abertas}
          onFechar={() => setEditando(null)}
          onSalvo={async (msg) => {
            setEditando(null)
            setRecado(msg)
            window.setTimeout(() => setRecado(null), 6000)
            await carregar()
          }}
        />
      ) : null}

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        O link com a chave é só de leitura: quem tiver o endereço vê o número agregado do painel, e
        nada mais — não abre o painel, não edita, não mostra título de tarefa. Trate o link como a
        chave da sala: se ele circular, use <strong className="text-slate-700">Trocar link</strong>{' '}
        e cole o endereço novo na televisão.
      </p>
    </div>
  )
}

function CartaoPainel({
  painel,
  projetos,
  onEditar,
  onDuplicar,
  onRevogar,
  onApagar,
}: {
  painel: Painel
  projetos: Projeto[]
  onEditar: () => void
  onDuplicar: () => void
  onRevogar: () => void
  onApagar: () => void
}) {
  const [copiado, setCopiado] = useState(false)
  const [confirmando, setConfirmando] = useState<'apagar' | 'revogar' | null>(null)
  const endereco = urlDoToken(painel.token)
  const nomes = painel.grupos
    .map((g) => projetos.find((p) => p.group_id === g)?.nome || `Projeto ${g}`)
    .slice(0, 4)
  const abertas = painel.grupos.reduce(
    (s, g) => s + (projetos.find((p) => p.group_id === g)?.abertas || 0),
    0,
  )

  async function copiar() {
    try {
      await navigator.clipboard.writeText(endereco)
      setCopiado(true)
      window.setTimeout(() => setCopiado(false), 3000)
    } catch {
      setCopiado(false)
    }
  }

  return (
    <li className="rounded-xl border bg-white p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{painel.nome}</span>
            {!painel.ativo ? (
              <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                desativado
              </span>
            ) : null}
            <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-600">
              {painel.grupos.length} de {MAX_PROJETOS} projetos · {abertas} em aberto
            </span>
            <span
              className={
                painel.tv_segundos_slide < RITMO_MIN
                  ? 'rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-amber-800'
                  : 'rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-600'
              }
              title={
                painel.tv_segundos_slide < RITMO_MIN
                  ? `Salvo antes do mínimo de ${RITMO_MIN}s. Continua assim na TV até você salvar outro valor.`
                  : undefined
              }
            >
              {painel.tv_segundos_slide}s por slide
            </span>
          </div>
          <p className="mt-1 truncate text-[11px] text-slate-700">
            <span className="font-medium text-slate-500">título na TV:</span>{' '}
            {painel.titulo || painel.nome}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {nomes.join(' · ')}
            {painel.grupos.length > 4 ? ` · +${painel.grupos.length - 4}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onEditar}
            className="rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
          >
            Editar
          </button>
          <button
            type="button"
            onClick={onDuplicar}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
          >
            <CopyIcon className="h-3 w-3" /> Duplicar
          </button>
          <button
            type="button"
            onClick={() => setConfirmando('revogar')}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-50"
          >
            <KeyRound className="h-3 w-3" /> Trocar link
          </button>
          <button
            type="button"
            onClick={() => setConfirmando('apagar')}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
          >
            <Trash2 className="h-3 w-3" /> Apagar
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-stretch gap-2">
        <input
          readOnly
          value={endereco}
          onFocus={(e) => e.currentTarget.select()}
          aria-label={`Endereço do painel ${painel.nome}`}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700"
        />
        <button
          type="button"
          onClick={copiar}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white"
        >
          {copiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copiado ? 'Copiado' : 'Copiar link'}
        </button>
        <a
          href={endereco}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Abrir
        </a>
      </div>

      {confirmando ? (
        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2">
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {confirmando === 'apagar'
              ? `Apagar o painel "${painel.nome}"? A TV que usa este link mostra a tela de "chave não vale mais" e precisa de um link novo. Os outros painéis não mudam.`
              : `Trocar o link do painel "${painel.nome}"? O endereço que está na televisão para de funcionar e você vai precisar colar o novo lá. Os outros painéis não mudam.`}
          </p>
          <div className="mt-1.5 flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (confirmando === 'apagar') onApagar()
                else onRevogar()
                setConfirmando(null)
              }}
              className="rounded-md bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white"
            >
              {confirmando === 'apagar' ? 'Apagar painel' : 'Trocar link'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmando(null)}
              className="rounded-md border px-2 py-1 text-[11px] font-medium"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : null}
    </li>
  )
}

function EditorPainel({
  painel,
  projetos,
  padrao,
  semProjeto,
  onFechar,
  onSalvo,
}: {
  painel: Painel | null
  projetos: Projeto[]
  padrao?: { segundos_slide: number; blocos: Record<string, boolean> }
  semProjeto?: number
  onFechar: () => void
  onSalvo: (msg: string) => void
}) {
  const [nome, setNome] = useState(painel?.nome || '')
  const [grupos, setGrupos] = useState<number[]>(painel?.grupos || [])
  /* Ritmo: o do painel, senão o da casa (60 por padrão). NÃO normalizo para a
     faixa 30..600 aqui — um painel antigo de 20 s precisa continuar mostrando
     20 s, e o servidor aceita esse valor porque não mudou. Quem digitar outro
     número fica preso na faixa. */
  const [segundos, setSegundos] = useState(
    painel?.tv_segundos_slide || padrao?.segundos_slide || RITMO_PADRAO,
  )
  const [titulo, setTitulo] = useState(painel?.titulo || painel?.nome || '')
  const [blocos, setBlocos] = useState<Record<string, boolean>>(() => {
    const inicial: Record<string, boolean> = {
      numeros: true,
      aging: true,
      carga: true,
      serie: true,
      risco: true,
    }
    let fonte: any = padrao?.blocos
    if (painel?.tv_blocos) {
      try {
        fonte = JSON.parse(painel.tv_blocos)
      } catch {
        fonte = padrao?.blocos
      }
    }
    if (fonte && typeof fonte === 'object') {
      for (const b of BLOCOS) inicial[b.chave] = fonte[b.chave] !== false
    }
    return inicial
  })
  const [busca, setBusca] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  /* A LISTA oferece os 10 maiores (o servidor já corta). Mas projeto JÁ SALVO
     que caiu fora do top 10 também aparece, marcado como "fora dos 10 maiores":
     escondê-lo faria o painel perder esse projeto na próxima gravação, sem
     ninguém ter desmarcado nada — apagar em silêncio é pior que mostrar a
     verdade. A busca filtra esse conjunto, não a base inteira. */
  const topo = useMemo(() => projetos.filter((p) => p.no_topo !== false), [projetos])
  const foraDoTop10 = useMemo(() => projetos.filter((p) => p.no_topo === false), [projetos])
  const disponiveis = useMemo(() => [...topo, ...foraDoTop10], [topo, foraDoTop10])
  const total = topo.length
  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return disponiveis
    return disponiveis.filter(
      (p) => p.nome.toLowerCase().includes(q) || String(p.group_id).includes(q),
    )
  }, [disponiveis, busca])
  const marcadosNoFiltro = filtrados.filter((p) => grupos.includes(p.group_id)).length
  const cheio = grupos.length >= MAX_PROJETOS

  /* O 6º fica TRAVADO, não some: desmarcado e desabilitado, com o motivo à
     vista. Um checkbox que desaparece faz o admin achar que o projeto não
     existe; travado, ele entende que o limite é a regra. Desmarcar é sempre
     permitido — o limite vale para o que fica marcado. */
  function alternar(gid: number) {
    setGrupos((atual) => {
      if (atual.includes(gid)) return atual.filter((g) => g !== gid)
      if (atual.length >= MAX_PROJETOS) return atual
      return [...atual, gid]
    })
  }

  const algumBloco = BLOCOS.some((b) => blocos[b.chave])

  async function salvar() {
    setSalvando(true)
    setErro(null)
    try {
      const r = await pb.send('/backend/v1/bhc-paineis', {
        method: 'POST',
        body: {
          action: 'salvar',
          id: painel?.id || '',
          nome: nome.trim(),
          titulo: titulo.trim(),
          grupos,
          segundos_slide: segundos,
          blocos,
        },
      })
      if (!r?.ok) throw new Error(r?.mensagem || 'Não foi possível salvar.')
      onSalvo(
        painel
          ? 'Painel salvo. A TV aplica em até 30 segundos.'
          : 'Painel criado. Copie o link abaixo e cole na televisão.',
      )
    } catch (err: any) {
      setErro(
        err?.response?.mensagem ||
          err?.response?.data?.mensagem ||
          err?.message ||
          'Não foi possível salvar.',
      )
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Secao
      titulo={painel ? `Editar "${painel.nome}"` : 'Novo painel de TV'}
      explicacao="Marque os projetos que esta TV deve mostrar. O primeiro slide é sempre a soma deles; depois vem um slide por projeto marcado."
      acao={
        <button
          type="button"
          onClick={onFechar}
          className="rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
        >
          Fechar
        </button>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[180px] flex-1">
            <label htmlFor="nome-painel" className="text-[11px] font-medium text-slate-600">
              Nome do painel (lista interna)
            </label>
            <input
              id="nome-painel"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Diretoria, Operação, Sala de TI"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </div>
          <div className="min-w-[220px] flex-1">
            <label htmlFor="titulo-painel" className="text-[11px] font-medium text-slate-600">
              Título na TV (cabeçalho)
            </label>
            <input
              id="titulo-painel"
              value={titulo}
              maxLength={TITULO_MAX}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Grupo BHC · Gestão à vista"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">
              Até {TITULO_MAX} caracteres. Fica fixo no topo da TV e é igual em todos os slides —
              vazio usa o nome acima. Títulos longos diminuem a fonte em vez de serem cortados.
            </p>
          </div>
          <div>
            <label htmlFor="seg-painel" className="text-[11px] font-medium text-slate-600">
              Segundos por slide
            </label>
            <input
              id="seg-painel"
              type="number"
              min={RITMO_MIN}
              max={RITMO_MAX}
              step={5}
              value={segundos}
              onChange={(e) => setSegundos(Number(e.target.value))}
              className="mt-1 block w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">
              De {RITMO_MIN} a {RITMO_MAX} s. Padrão {RITMO_PADRAO} s.
              {painel && painel.tv_segundos_slide < RITMO_MIN
                ? ` Este painel está salvo com ${painel.tv_segundos_slide} s e continua assim até você mudar.`
                : ''}
            </p>
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="busca-proj" className="text-[11px] font-medium text-slate-600">
              Projetos neste painel
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={
                  cheio
                    ? 'text-[11px] font-bold tabular-nums text-amber-800'
                    : 'text-[11px] font-semibold tabular-nums text-slate-700'
                }
              >
                {grupos.length} de {Math.min(total, LIMITE_LISTA)} marcados
              </span>
              <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                máximo {MAX_PROJETOS}
              </span>
            </div>
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
            A lista traz os {LIMITE_LISTA} projetos com mais chamadas em aberto, do maior para o
            menor. “Sem projeto” (tarefa sem grupo no Bitrix) não entra na conta — são{' '}
            {semProjeto ?? 0} abertas sem grupo hoje.
          </p>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="busca-proj"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar projeto por nome ou número"
              className="block w-full rounded-lg border border-slate-300 py-1.5 pl-7 pr-2.5 text-sm"
            />
          </div>
          {busca ? (
            <p className="mt-1 text-[10px] text-muted-foreground">
              {marcadosNoFiltro} de {filtrados.length} marcados neste filtro
            </p>
          ) : null}

          {grupos.length > MAX_PROJETOS ? (
            <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-2 py-1.5 text-[11px] leading-relaxed text-amber-900">
              Este painel está salvo com <strong>{grupos.length} projetos</strong> e o máximo agora
              é {MAX_PROJETOS}. Nada muda na TV até você salvar: desmarque{' '}
              {grupos.length - MAX_PROJETOS} para poder gravar.
            </p>
          ) : null}

          <div className="mt-2 max-h-64 divide-y overflow-y-auto rounded-lg border">
            {filtrados.length === 0 ? (
              <p className="px-3 py-4 text-center text-[11px] text-muted-foreground">
                Nenhum projeto com esse nome.
              </p>
            ) : (
              filtrados.map((p) => {
                const marcado = grupos.includes(p.group_id)
                // TRAVADO = desmarcado e a lista está cheia. O motivo fica no
                // próprio item: "no máximo 5 projetos".
                const travado = !marcado && cheio
                const foraDoTopo = p.no_topo === false
                return (
                  <label
                    key={p.group_id}
                    htmlFor={`proj-${p.group_id}`}
                    className={
                      travado
                        ? 'flex cursor-not-allowed items-center gap-2 bg-slate-50/60 px-3 py-1.5 opacity-60'
                        : 'flex cursor-pointer items-center gap-2 px-3 py-1.5 hover:bg-slate-50'
                    }
                  >
                    <input
                      id={`proj-${p.group_id}`}
                      type="checkbox"
                      checked={marcado}
                      disabled={travado}
                      onChange={() => alternar(p.group_id)}
                      className="h-4 w-4 shrink-0"
                    />
                    <span
                      className={
                        foraDoTopo
                          ? 'min-w-0 flex-1 truncate text-xs italic text-slate-500'
                          : 'min-w-0 flex-1 truncate text-xs'
                      }
                      title={p.nome}
                    >
                      {p.nome}
                    </span>
                    {foraDoTopo ? (
                      <span className="shrink-0 rounded border border-amber-300 bg-amber-50 px-1 py-0.5 text-[9px] font-medium text-amber-800">
                        fora dos 10 maiores
                      </span>
                    ) : null}
                    <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                      {p.group_id} · {p.abertas} abertas
                    </span>
                    {travado ? (
                      <span className="shrink-0 rounded border border-slate-300 bg-white px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-600">
                        no máximo {MAX_PROJETOS} projetos
                      </span>
                    ) : null}
                  </label>
                )
              })
            )}
          </div>
        </div>

        <div>
          <p className="text-[11px] font-medium text-slate-600">Blocos na tela</p>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {BLOCOS.map((b) => (
              <label key={b.chave} className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={blocos[b.chave] !== false}
                  onChange={(e) => setBlocos((v) => ({ ...v, [b.chave]: e.target.checked }))}
                  className="h-4 w-4"
                />
                <span className="text-xs">{b.nome}</span>
              </label>
            ))}
          </div>
          {!algumBloco ? (
            <p className="mt-1 text-[11px] text-red-700">
              A TV precisa de pelo menos um bloco ligado — tela preta não é configuração.
            </p>
          ) : null}
        </div>

        {erro ? (
          <p className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
            {erro}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={salvar}
            disabled={
              salvando ||
              nome.trim().length < 2 ||
              grupos.length === 0 ||
              grupos.length > MAX_PROJETOS ||
              !algumBloco ||
              // valor já salvo fora da faixa passa (painel antigo de 20 s);
              // valor DIFERENTE tem que respeitar 30..600
              (segundos !== (painel?.tv_segundos_slide ?? segundos) &&
                (segundos < RITMO_MIN || segundos > RITMO_MAX))
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            {salvando ? 'Salvando…' : painel ? 'Salvar painel' : 'Criar painel'}
          </button>
          {grupos.length === 0 ? (
            <span className="text-[11px] text-muted-foreground">
              Marque pelo menos um projeto: o painel precisa mostrar alguma coisa.
            </span>
          ) : null}
          {grupos.length > MAX_PROJETOS ? (
            <span className="text-[11px] font-medium text-amber-800">
              Desmarque {grupos.length - MAX_PROJETOS} projeto(s): o máximo é {MAX_PROJETOS}.
            </span>
          ) : null}
          {segundos !== (painel?.tv_segundos_slide ?? segundos) &&
          (segundos < RITMO_MIN || segundos > RITMO_MAX) ? (
            <span className="text-[11px] font-medium text-amber-800">
              O rodízio vai de {RITMO_MIN} a {RITMO_MAX} segundos.
            </span>
          ) : null}
        </div>
      </div>
    </Secao>
  )
}
