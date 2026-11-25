/* Configuração do Modo TV: quais blocos aparecem na televisão da diretoria.
 *
 * POR QUE ESTA TELA EXISTE SEPARADA DA TV: a TV fica na parede, sem ninguém
 * para clicar. Escolher o que aparece nela é decisão de gestão, feita uma vez,
 * com sessão de administrador. Misturar as duas coisas faria a TV precisar de
 * login (que é o que ela não pode ter) ou a configuração ficar aberta.
 *
 * A gravação passa por /backend/v1/bhc-tv-config porque bhc_config tem
 * updateRule null: nem a conta admin do painel grava PATCH na coleção. Isso é
 * proposital — a rota valida e registra quem mandou.
 *
 * O endereço completo com a chave NUNCA é escrito no código nem na memória:
 * ele vem do servidor para quem tem sessão de administrador, e daqui vai para
 * a área de transferência ou para o QR da parede.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, ExternalLink, MonitorPlay, RefreshCw } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { useSessao } from '@/lib/auth'
import { Secao, Vazio } from '@/components/bi/pecas'

type Bloco = 'numeros' | 'aging' | 'carga' | 'serie' | 'risco'

const BLOCOS: { chave: Bloco; nome: string; explicacao: string }[] = [
  {
    chave: 'numeros',
    nome: 'Os cinco números',
    explicacao:
      'Em aberto, fora do prazo, sem prazo, mais de 90 dias e aderência. Número grande, lido de longe.',
  },
  {
    chave: 'aging',
    nome: 'Idade da fila',
    explicacao:
      'Quantas tarefas em cada faixa de envelhecimento (0-30, 31-90, mais de 90, sem prazo).',
  },
  {
    chave: 'carga',
    nome: 'Carga por pessoa',
    explicacao: 'As seis maiores filas individuais, com quantas estão atrasadas.',
  },
  {
    chave: 'serie',
    nome: 'Backlog ao longo do tempo',
    explicacao: 'A série diária consolidada: a fila está crescendo ou sendo consumida.',
  },
  {
    chave: 'risco',
    nome: 'O que explica os números',
    explicacao: 'As causas prováveis do número: atraso, envelhecimento, concentração, tendência.',
  },
]

export default function TvConfig() {
  const usuario = useSessao()
  const [blocos, setBlocos] = useState<Record<Bloco, boolean>>({
    numeros: true,
    aging: true,
    carga: true,
    serie: true,
    risco: true,
  })
  const [segundos, setSegundos] = useState(20)
  const [chave, setChave] = useState('')
  const [temChave, setTemChave] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)

  async function carregar() {
    setCarregando(true)
    setErro(null)
    try {
      const r = await pb.send('/backend/v1/bhc-tv-config', { method: 'GET' })
      if (r?.blocos) setBlocos(r.blocos)
      if (r?.segundos_slide) setSegundos(r.segundos_slide)
      setChave(r?.chave || '')
      setTemChave(!!r?.tem_chave)
    } catch (err: any) {
      setErro(err?.response?.mensagem || 'Não consegui ler a configuração da TV.')
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    if (usuario?.admin) carregar()
  }, [usuario?.admin])

  async function salvar() {
    setSalvando(true)
    setErro(null)
    setOk(null)
    try {
      const r = await pb.send('/backend/v1/bhc-tv-config', {
        method: 'POST',
        body: { blocos, segundos_slide: segundos },
      })
      if (!r?.ok) throw new Error(r?.mensagem || 'Não foi possível salvar.')
      setOk('Salvo. A TV aplica na próxima leitura, em até 30 segundos.')
      window.setTimeout(() => setOk(null), 6000)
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

  const endereco = chave ? `${window.location.origin}/tv?k=${encodeURIComponent(chave)}` : ''

  async function copiar() {
    if (!endereco) return
    try {
      await navigator.clipboard.writeText(endereco)
      setCopiado(true)
      window.setTimeout(() => setCopiado(false), 3000)
    } catch {
      setErro('O navegador não deixou copiar. Selecione o endereço e copie à mão.')
    }
  }

  if (!usuario?.admin) {
    return (
      <Vazio
        titulo="Somente o administrador abre esta tela"
        explicacao="O modo TV expõe número agregado sem senha. Por isso só o administrador escolhe o que aparece nele e obtém o endereço com a chave."
      />
    )
  }

  if (carregando) return <div className="h-40 animate-pulse rounded-xl border bg-white" />

  const algumLigado = blocos.numeros || blocos.aging || blocos.carga || blocos.serie || blocos.risco

  return (
    <div className="space-y-3">
      <Secao
        titulo="Modo TV"
        explicacao="Uma tela para a televisão da parede: número grande, sem tabela, para ler de 3 a 5 metros. A TV não pede senha — usa um endereço com chave só de leitura, que devolve apenas número agregado, nunca título de tarefa. Ela alterna sozinha entre a visão geral e uma visão por projeto."
        acao={
          endereco ? (
            <a
              href={endereco}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Abrir a TV
            </a>
          ) : null
        }
      >
        {!temChave ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="text-xs font-semibold text-amber-900">
              A chave da TV não está configurada
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
              O modo TV depende de uma chave de leitura no servidor (<code>BHC_TV_TOKEN</code>). Sem
              ela, a televisão mostra a tela de instrução em vez de número — o que é o comportamento
              correto, mas não é o que você quer na parede. Isso é configuração de segredo e precisa
              de aprovação do dono da conta.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="text-[11px] font-medium text-slate-600" htmlFor="endereco-tv">
              Endereço desta TV (com a chave)
            </label>
            <div className="flex flex-wrap items-stretch gap-2">
              <input
                id="endereco-tv"
                readOnly
                value={endereco}
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700"
              />
              <button
                type="button"
                onClick={copiar}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white"
              >
                {copiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiado ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Abra este endereço na televisão uma vez e deixe fixo. A chave é só de leitura: quem
              tiver o link vê os números agregados, e nada mais — não abre o painel, não abre
              configuração, não mostra tarefa. Se o link vazar, a chave é trocada no servidor e este
              endereço para de valer.
            </p>
          </div>
        )}
      </Secao>

      <Secao
        titulo="Rodízio de slides"
        explicacao="A TV mostra a visão geral e depois uma visão por projeto, alternando sozinha. Aqui você escolhe por quanto tempo cada slide fica na tela."
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="segundos-slide" className="text-[11px] font-medium text-slate-600">
                Segundos por slide
              </label>
              <input
                id="segundos-slide"
                type="number"
                min={10}
                max={600}
                step={5}
                value={segundos}
                onChange={(e) => setSegundos(Number(e.target.value))}
                className="mt-1 block w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {[10, 15, 20, 30, 45, 60].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSegundos(s)}
                  className={
                    segundos === s
                      ? 'rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white'
                      : 'rounded-lg border px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50'
                  }
                >
                  {s}s
                </button>
              ))}
            </div>
          </div>
          {segundos < 10 ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
              O mínimo é 10 segundos: abaixo disso a tela troca antes de o olho terminar de ler o
              número grande.
            </p>
          ) : null}
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            No teclado da TV: <strong className="text-slate-700">setas</strong> ou{' '}
            <strong className="text-slate-700">PageUp/PageDown</strong> trocam de slide, e{' '}
            <strong className="text-slate-700">espaço</strong> pausa e retoma. Ao navegar à mão o
            rodízio para e volta sozinho depois de 60 segundos sem toque.
          </p>
        </div>
      </Secao>

      <Secao
        titulo="Blocos na tela"
        explicacao="Marque o que aparece na televisão — vale para todos os slides, a visão geral e cada projeto. Menos bloco é melhor: a TV precisa ser lida de longe, em segundos."
        acao={
          <button
            type="button"
            onClick={carregar}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Reler
          </button>
        }
      >
        <ul className="divide-y">
          {BLOCOS.map((b) => (
            <li key={b.chave} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
              <input
                id={`bloco-${b.chave}`}
                type="checkbox"
                checked={blocos[b.chave]}
                onChange={(e) => setBlocos((v) => ({ ...v, [b.chave]: e.target.checked }))}
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <label htmlFor={`bloco-${b.chave}`} className="min-w-0 cursor-pointer">
                <span className="block text-sm font-medium">{b.nome}</span>
                <span className="block text-[11px] leading-snug text-muted-foreground">
                  {b.explicacao}
                </span>
              </label>
            </li>
          ))}
        </ul>

        {!algumLigado ? (
          <p className="mt-2 rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
            A TV precisa de pelo menos um bloco ligado — tela preta não é configuração.
          </p>
        ) : null}
        {erro ? (
          <p className="mt-2 rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
            {erro}
          </p>
        ) : null}
        {ok ? (
          <p className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-xs text-emerald-800">
            {ok}
          </p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={salvar}
            disabled={salvando || !algumLigado || segundos < 10 || segundos > 600}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            <MonitorPlay className="h-3.5 w-3.5" />
            {salvando ? 'Salvando…' : 'Salvar blocos'}
          </button>
          <span className="text-[11px] text-muted-foreground">
            A TV aplica em até 30 segundos, sem precisar recarregar.
          </span>
        </div>
      </Secao>

      <Secao
        titulo="Se a TV parar de atualizar"
        explicacao="A TV avisa em vermelho quando não consegue ler. A faixa vermelha é a informação mais importante da tela: significa que o número ali é velho."
      >
        <ul className="space-y-2 text-[11px] leading-relaxed text-muted-foreground">
          <li>
            <span className="font-semibold text-slate-700">Faixa vermelha “SEM ATUALIZAR”</span> —
            três ciclos de 30 s sem resposta. O número continua na tela, mas com a idade dele ao
            lado. Não confie nele até a faixa sair.
          </li>
          <li>
            <span className="font-semibold text-slate-700">Cabeçalho “atualizado há Ns”</span> —
            correndo ao segundo. Se esse contador congelar, a própria TV travou: recarregue com F5,
            o endereço com a chave se mantém.
          </li>
          <li>
            <span className="font-semibold text-slate-700">“coleta de HH:MM”</span> — quando o N8N
            gravou o dado no banco. É diferente de quando a TV leu: leitura recente de dado velho
            continua sendo dado velho.
          </li>
          <li>
            <span className="font-semibold text-slate-700">Tela de instrução</span> — endereço sem a
            chave, chave trocada ou chave não configurada no servidor. Cada caso tem texto próprio;
            nenhum deles mostra erro técnico na parede.
          </li>
        </ul>
      </Secao>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        O modo TV não altera nada no Bitrix e não mostra título de tarefa: título no Bitrix do
        cliente pode conter nome de paciente, e a TV é uma tela aberta numa sala. Se um dia a gestão
        precisar do título na parede, isso é decisão explícita com o dono da conta e revisão de LGPD
        — não um ajuste de tela.{' '}
        <Link to="/" className="font-medium underline">
          Voltar ao painel
        </Link>
      </p>
    </div>
  )
}
