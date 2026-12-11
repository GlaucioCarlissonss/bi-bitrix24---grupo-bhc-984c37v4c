      <div className="flex min-w-0 shrink-0 items-center justify-between">
=======
            </section>
      <div className="flex min-w-0 shrink-0 items-center justify-between">
        <span className="flex min-w-0 items-center gap-2">
          )
        })}
      </div>
=======
            </section>
          )
        })}
      </div>
    </>
  )
}

function SemPayload({ nome }: { nome: string }) {
  return (
    <VazioDoTemplate
      titulo={`O slide de ${nome} não veio nesta leitura`}
      texto="A TV tenta de novo em instantes e mantém os outros slides no rodízio."
    />
  )
}/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
 *
 * Quem define o que a TV mostra é o PAINEL do endereço (?k=<token>), não esta
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
 *
 * Quem define o que a TV mostra é o PAINEL do endereço (?k=<token>), não esta
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
 *=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
REPLACE
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
 *
=======
REPLACE
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
 *
=======

=======
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
REPLACE
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
 *
=======
REPLACE
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
 *
=======
=======
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
REPLACE
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
 *
=======
REPLACE
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
 *
=======

=======
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
REPLACE
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* MODO TV — gestão à vista, UM PAINEL POR LINK.
=======
/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()/* MODO TV — gestão à vista, UM PAINEL POR LINK.
 *
 * Quem define o que a TV mostra é o PAINEL do endereço (?k=<token>), não esta
 * tela: o servidor responde o manifesto (visão geral + um slide por projeto
 * marcado) e cada slide é um pedido próprio (&slide=geral|<gid>). A conta é
 * feita no servidor, em SQL, e o navegador recebe SÓ agregado — com 3.585
 * abertas, carregar linha aqui seria inviável e seria dado pessoal na parede
 * (título de tarefa no Bitrix do cliente carrega nome de paciente).
 *
 * REGRAS QUE NÃO PODEM SER AFROUXADAS:
 *  - não digita senha: a chave do painel no endereço é a autorização;
 *  - não mente: o selo fala da IDADE DA COLETA (40 min = ao vivo), e a faixa
 *    vermelha aparece quando ESTE slide falhou 3 ciclos — o número anterior
 *    continua na tela e o rodízio segue nos outros slides;
 *  - o relógio é setTimeout no fim da resposta, nunca setInterval (setInterval
 *    empilha pedido em rede ruim e trava a TV);
 *  - a troca de slide é estado de React, sem navegação e sem F5;
 *  - layout: raiz fixed + overflow-hidden, todo card min-h-0/min-w-0/overflow-
 *    hidden, tipografia presa à ALTURA (vh). Medido em 25/11 com
 *    scripts/medir_tv.py: scrollHeight == innerHeight em 1920x1080, 1366x768 e
 *    2550x1036.
 */
import {
  Children,
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useSearchParams } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { useRealtime } from '@/hooks/use-realtime'

const CICLO_MS = 30000
const RECARGA_POR_EVENTO_MS = 900
const LIMITE_FALHAS = 3
const IDADE_MAXIMA_MS = CICLO_MS * LIMITE_FALHAS
const FRESCO_MS = 40 * 60 * 1000
/* acima disto o dado não é só "não fresco": é PARADO, e a TV avisa por escrito.
   Uma hora porque o painel roda de dia: duas sincronizações perdidas seguidas. */
const PARADO_MS = 60 * 60 * 1000
const RETOMADA_MS = 60000
const SEGUNDOS_PADRAO = 60
/* Piso de SEGURANÇA desta tela, não o piso de produto: 30 s é a regra de quem
   SALVA o painel (servidor, tarefa de 25/11). A parede que já está ligada com
   20 s não pode acelerar sozinha só porque esta tela foi publicada — o valor
   que veio do servidor é respeitado. Aqui o 5 s só evita rodízio instantâneo
   com dado corrompido. */
const SEGUNDOS_MINIMO = 5
const TZ = 'America/Sao_Paulo'

type Bloco = 'numeros' | 'aging' | 'carga' | 'serie' | 'risco'
/* TEMPLATES DE VISUAL (26/11/2026): cada projeto marcado no painel pode ter 1+
 * templates e cada template é um slide. O slide diz qual é o seu; a tela só
 * desenha o que veio pronto do servidor — nada de recalcular aqui, senão a
 * parede de um projeto passa a discordar da de outro.
 */
type Template = 'resumo' | 'gantt' | 'kanban_prazo' | 'kanban_basico' | 'grafico' | 'lista_escada'
type ItemTarefa = {
  id: number
  titulo: string
  sem_descricao?: boolean
  resp: string
  prazo?: string
  criada?: string
  fechado?: string
  atraso_dias: number | null
  fila_dias?: number | null
}
type GanttItem = {
  id: number
  titulo: string
  /* título que a máscara não reduziu a nada útil: a parede escreve
     "sem descrição" em itálico cinza, não uma linha em branco */
  sem_descricao?: boolean
  inicio: string
  fim: string
  inicio_ms: number
  fim_ms: number
  atraso_dias: number | null
  vencida: boolean
  /* cor da barra decidida pelo SERVIDOR: vermelho só é prazo vencido,
     âmbar vence hoje, azul ainda no prazo */
  tom?: 'vencida' | 'hoje' | 'futuro'
  resp: string
}
type GanttSemPrazo = {
  id: number
  titulo: string
  sem_descricao?: boolean
  criada: string
  idade: number | null
  resp: string
}
type Gantt = {
  itens: GanttItem[]
  sem_prazo_itens?: GanttSemPrazo[]
  com_prazo: number
  sem_prazo: number
  restantes: number
  janela_de: number | null
  janela_ate: number | null
}
type Kanban = {
  colunas: {
    chave: string
    /* O SERVIDOR já mandou `titulo` e a tela lia só `rotulo`: nenhuma coluna
       tinha nome na parede (corrigido em 27/11/2026 mandando os dois). A tela
       aceita os dois nomes para não quebrar com painel antigo em cache. */
    rotulo?: string
    titulo?: string
    total: number
    itens: ItemTarefa[]
    restantes: number
    nota?: string
    /* cor do cabeçalho definida pelo SERVIDOR: o vermelho de "Pendentes e
       atrasados" e o azul de "Em andamento" são regra de produto, não gosto
       de tela — a parede de um projeto não pode discordar da de outro */
    tom?: 'vermelho' | 'azul' | 'neutro' | 'cinza' | 'verde'
  }[]
  sem_prazo?: number
  outros_status?: number
  total: number
}
type Barras = {
  criadas: { dia: string; total: number }[]
  criadas_total: number
  mes: { dia: string; abertas: number; fechadas: number }[]
  mes_rotulo: string
  mes_abertas: number
  mes_fechadas: number
  mes_dias: number
  movimentadas: null
  movimentadas_nota: string
}
/* BRIEF C (26/11/2026 — pedido do Glaucio): "TOTAL ATRIBUÍDO x RESOLVIDO NO
   MÊS". A fila de uma pessoa ao lado do que ela ENTREGOU no mês. O card antigo
   ("Carga por pessoa") só mostrava a fila: quem tem 120 abertas e entrega 24
   aparecia igual a quem tem 120 e entrega zero. */
type CargaMes = {
  pessoas: { nome: string; nome_curto: string; atribuido: number; resolvido: number }[]
  pessoas_total: number
  restantes: number
  restantes_atribuido: number
  restantes_resolvido: number
  total_atribuido: number
  total_resolvido: number
  total_do_projeto: boolean
  mes_rotulo: string
  erro: string | null
}
type Grafico = {
  status: { rotulo: string; total: number }[]
  responsaveis: { nome: string; total: number; vencidas: number; pct?: number | null }[]
  responsaveis_restantes: number
  responsaveis_restantes_tarefas?: number
  total: number
  barras?: Barras
  carga_mes?: CargaMes | null
}
type ColunaLista = {
  chave: string
  /* mesmo caso do kanban: o servidor manda `titulo`, a tela lia `rotulo`.
     Aceitar os dois evita coluna sem nome (e coluna sem nome aqui vira
     `undefined` na tela, não só texto vazio). */
  rotulo?: string
  titulo?: string
  total: number
  itens: ItemTarefa[]
  nota?: string
}
type Lista = {
  itens: ItemTarefa[]
  /* O servidor chama de `filas`; a tela lia `colunas`. Com o nome errado, a
     lista de escada caía no fallback de uma coluna só ("Todas") e a parede
     perdia as 4 filas — o mesmo tipo de chave torta do kanban (27/11/2026).
     Aceita os dois nomes. */
  filas?: ColunaLista[]
  colunas?: ColunaLista[]
  total: number
  restantes: number
}
type Numeros = {
  abertas: number
  vencidas: number
  sem_prazo: number
  acima90: number
  em_dia: number
  aderencia: number | null
  base_aderencia: number
}
type Manifesto = {
  ok: boolean
  painel: { id: string; nome: string; titulo?: string; slug: string }
  segundos_slide: number
  blocos: Record<Bloco, boolean>
  coletado_em: string | null
  tela_privada?: boolean
  slides: {
    chave: string
    tipo: 'geral' | 'projeto'
    template?: Template
    template_nome?: string
    nome: string
    gid: number | null
  }[]
  vazio: boolean
}
type Agregados = {
  ok: boolean
  painel: { id: string; nome: string; titulo?: string; slug: string }
  coletado_em: string | null
  slide: string
  slide_nome: string
  slide_tipo: 'geral' | 'projeto'
  segundos_slide: number
  blocos: Record<Bloco, boolean>
  grupos: number[]
  de_cache?: boolean
  numeros: Numeros
  aging: { faixa: string; rotulo: string; total: number; tom: string }[]
  aging_sem_idade?: number
  carga: { nome: string; abertas: number; vencidas: number; pct?: number | null }[]
  carga_restante: number
  carga_restante_tarefas?: number
  concentracao_pct: number | null
  serie: { data: string; abertas: number }[]
  serie_dias?: number
  /* série semanal do card de gestão (26/11/2026): vem de criada_em/fechada_em
     das tarefas, não da tabela de snapshot (que só tem 3 dias). */
  serie_semanal?: {
    semana: string
    chave?: string
    criadas: number
    fechadas: number
    media_criadas: number
    media_fechadas: number
  }[]
  risco: { texto: string; tom: string }[]
  vazio: boolean
  total_recorte: number
  /* template do slide + o payload DELE. Só um vem preenchido, mas os tipos
     ficam todos opcionais: assim a tela não quebra se o servidor mandar
     outro template no lugar. */
  template?: Template
  template_nome?: string
  gantt?: Gantt
  kanban?: Kanban
  grafico?: Grafico
  lista?: Lista
  fechadas_7d?: number
}
type EstadoSlide = { dados: Agregados | null; lidoEm: number | null; falhas: number }

function msUtc(iso?: string | null): number | null {
  if (!iso) return null
  const s = iso.includes('T') ? iso : iso.replace(' ', 'T')
  const temFuso = /Z$|[+-]\d\d:?\d\d$/.test(s)
  const t = new Date(temFuso ? s : s + 'Z').getTime()
  return isNaN(t) ? null : t
}
function horaMin(iso?: string | null): string {
  const t = msUtc(iso)
  if (t === null) return '—'
  return new Date(t).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TZ,
  })
}
function durCurta(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}min`
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}
function fs(vh: number, minRem: number, maxRem: number): string {
  return `clamp(${minRem}rem, ${vh}vh, ${maxRem}rem)`
}
/* TÍTULO DO PAINEL: "cabe inteiro na TV" é requisito, então a fonte cede
   espaço em vez de o texto ser cortado. Até 18 caracteres o título fica MAIOR
   que o cabeçalho antigo; a partir daí ele desce por degraus, e o menor degrau
   ainda é maior que a linha pequena de antes. Nada de `truncate` no título: o
   texto quebra em duas linhas se precisar, nunca vira "Painel da pare…". */
function tamanhoTitulo(texto: string): string {
  const n = (texto || '').length
  if (n <= 18) return fs(4.4, 1.6, 3)
  if (n <= 28) return fs(3.9, 1.45, 2.6)
  if (n <= 40) return fs(3.3, 1.3, 2.2)
  if (n <= 52) return fs(2.9, 1.15, 1.9)
  return fs(2.5, 1.05, 1.7)
}
/* "0:42" — contagem para a próxima leitura. Zero é "lendo agora": não inventa
   número negativo nem some com o contador quando ele chega em zero. */
function contarParaBaixo(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

const VERMELHO = '#ef4444'
const AMBAR = '#f59e0b'
const VERDE = '#22c55e'
function corDeTom(tom: string): string {
  if (tom === 'vermelho') return VERMELHO
  if (tom === 'ambar') return AMBAR
  if (tom === 'verde') return VERDE
  return '#94a3b8'
}

/* CÉLULA de grade (26/11/2026, tarefa da DONA): rótulo caixa-alta em cima,
   número grande embaixo e divisória entre as células. É o desenho pedido para
   a visão geral, para a idade da fila e para o topo do backlog: na parede,
   célula se lê de longe; lista com barrinha se lê de perto. */
function Celula({
  rotulo,
  valor,
  cor,
  detalhe,
  sufixo,
  divisoria = true,
}: {
  rotulo: string
  valor: number | null
  cor?: string
  detalhe?: string
  sufixo?: string
  divisoria?: boolean
}) {
  return (
    <div
      className="flex min-h-0 min-w-0 flex-col justify-center overflow-hidden"
      style={{
        padding: '0.7vh 0.7vw',
        borderLeft: divisoria ? '1px solid #1e293b' : 'none',
      }}
    >
      <span
        className="truncate font-semibold uppercase text-slate-400"
        style={{ fontSize: fs(1.35, 0.56, 0.98), letterSpacing: '0.07em' }}
      >
        {rotulo}
      </span>
      <span className="flex min-w-0 items-baseline gap-1">
        <span
          className="font-extrabold leading-none tabular-nums"
          style={{ fontSize: fs(5, 1.4, 3.4), color: cor || '#e2e8f0' }}
        >
          {valor === null ? '—' : valor.toLocaleString('pt-BR')}
        </span>
        {sufixo ? (
          <span className="font-bold text-slate-400" style={{ fontSize: fs(2, 0.78, 1.4) }}>
            {sufixo}
          </span>
        ) : null}
      </span>
      {detalhe ? (
        <span className="truncate text-slate-500" style={{ fontSize: fs(1.2, 0.5, 0.88) }}>
          {detalhe}
        </span>
      ) : null}
    </div>
  )
}

function Titulo({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="shrink-0 truncate font-semibold uppercase text-slate-400"
      style={{ fontSize: fs(1.9, 0.78, 1.35), letterSpacing: '0.08em' }}
    >
      {children}
    </div>
  )
}
function Caixa({
  titulo,
  children,
  tom,
}: {
  titulo: string
  children: React.ReactNode
  tom?: string
}) {
  return (
    <section
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border bg-slate-900/70"
      style={{ borderColor: tom ? corDeTom(tom) : '#1e293b', padding: '1.1vh 0.9vw' }}
    >
      <Titulo>{titulo}</Titulo>
      <div className="mt-[0.6vh] flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {children}
      </div>
    </section>
  )
}
function Linha({
  children,
  className,
  style,
}: {
  children: React.ReactNode
  className?: string
  style?: React.CSSProperties
}) {
  const itens = Children.toArray(children)
  if (!itens.length) return null
  return (
    <div
      className={`grid min-h-0 min-w-0 ${className || ''}`}
      style={{
        gap: '0.9vw',
        gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))`,
        gridAutoRows: 'minmax(0, 1fr)',
        ...(style || {}),
      }}
    >
      {itens}
    </div>
  )
}
function Instrucao({
  titulo,
  texto,
  detalhe,
}: {
  titulo: string
  texto: string
  detalhe?: string
}) {
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-6 overflow-hidden bg-slate-950 px-10 text-center">
      <div className="rounded-2xl bg-white/10 px-4 py-2 text-2xl font-bold tracking-widest text-white">
        BHC
      </div>
      <h1 className="text-3xl font-semibold text-white xl:text-4xl">{titulo}</h1>
      <p className="max-w-4xl text-lg leading-relaxed text-slate-400 xl:text-xl">{texto}</p>
      {detalhe ? <p className="text-sm text-slate-500">{detalhe}</p> : null}
    </div>
  )
}

export default function Tv() {
  const [params] = useSearchParams()
  const chave = (params.get('k') || '').trim()
  const [porSlide, setPorSlide] = useState<Record<string, EstadoSlide>>({})
  const [manifesto, setManifesto] = useState<Manifesto | null>(null)
  const [motivoChave, setMotivoChave] = useState<'ok' | 'invalida' | 'servidor' | 'inativo'>('ok')
  const [motivoTexto, setMotivoTexto] = useState('')
  const [aoVivo, setAoVivo] = useState(false)
  const [agora, setAgora] = useState(Date.now())
  /* Quando a PRÓXIMA leitura está marcada. O cabeçalho conta para trás a partir
     daqui: contador que só soma "há Ns" não diz quando o dado vai chegar. */
  const [proximaEm, setProximaEm] = useState<number | null>(null)
  const [indice, setIndice] = useState(0)
  const [pausa, setPausa] = useState<'nenhuma' | 'manual' | 'explicita'>('nenhuma')

  const vivo = useRef(true)
  const timer = useRef<number | null>(null)
  const lendo = useRef(false)
  const pendente = useRef(false)

  /* A chave fica também no armazenamento da TV: se o navegador da televisão
     reabrir no endereço base (sem ?k=), ela continua funcionando. Não expõe
     nada novo — a chave já está na barra do endereço e só devolve agregado. */
  const CHAVE_LOCAL = 'bhc.tv.chave'
  const chaveEfetiva =
    chave || (typeof localStorage !== 'undefined' ? localStorage.getItem(CHAVE_LOCAL) || '' : '')
  useEffect(() => {
    if (chave && typeof localStorage !== 'undefined') localStorage.setItem(CHAVE_LOCAL, chave)
  }, [chave])

  /* parar = a TV não deve mais pedir: chave recusada ou painel desativado.
     Insistir a cada 30 s não conserta nenhum dos dois. */
  const parar = useRef(false)

  const agendar = useCallback((ms: number) => {
    if (timer.current) window.clearTimeout(timer.current)
    setProximaEm(Date.now() + ms)
    timer.current = window.setTimeout(() => {
      timer.current = null
      setProximaEm(null)
      cicloRef.current()
    }, ms)
  }, [])

  const gravar = useCallback((alvo: string, dados: Agregados) => {
    setPorSlide((atual) => ({ ...atual, [alvo]: { dados, lidoEm: Date.now(), falhas: 0 } }))
  }, [])

  /* Falha de um slide não apaga o que estava na tela: incrementa o contador e
     mantém o dado e a hora da última leitura boa. */
  const falhar = useCallback((alvo: string) => {
    setPorSlide((atual) => {
      const antes = atual[alvo]
      return {
        ...atual,
        [alvo]: {
          dados: antes?.dados ?? null,
          lidoEm: antes?.lidoEm ?? null,
          falhas: (antes?.falhas ?? 0) + 1,
        },
      }
    })
  }, [])

  const ciclo = useCallback(async () => {
    if (!chaveEfetiva || parar.current) return
    if (lendo.current) {
      pendente.current = true
      return
    }
    lendo.current = true
    const q = `k=${encodeURIComponent(chaveEfetiva)}`
    let espera = CICLO_MS
    try {
      // 1) manifesto: quais slides este painel tem (muda quando alguém edita)
      const man = (await pb.send(`/backend/v1/bhc-tv?${q}`, { method: 'GET' })) as Manifesto
      if (!vivo.current) return
      if (!man?.ok) throw new Error('manifesto')
      setManifesto(man)
      const chaves = (man.slides || []).map((s) => s.chave)
      if (chaves.length) {
        // 2) um pedido por slide, EM PARALELO, allSettled: um slide fora do ar
        //    não pode derrubar os outros do rodízio
        /* TIMEOUT POR SLIDE (01/12/2026, DONA)
           Defeito medido pelo bot Sistemas: o ciclo espera TODOS os slides sem
           prazo. Um slide lento (o backend chegou a 100 s numa chamada fria)
           segurava a atualização inteira, e o banner vermelho acusava o slide
           errado — o que falhou foi o tempo, não aquele slide.
           Com 15 s por pedido, um slide travado conta falha e o rodízio segue. */
        const respostas = await Promise.allSettled(
          chaves.map((c) => {
            const ctl = new AbortController()
            const t = setTimeout(() => ctl.abort(), 15000)
            return pb
              .send(`/backend/v1/bhc-tv?${q}&slide=${encodeURIComponent(c)}`, {
                method: 'GET',
                signal: ctl.signal,
              })
              .finally(() => clearTimeout(t))
          }),
        )
        if (!vivo.current) return
        respostas.forEach((r, i) => {
          if (r.status === 'fulfilled') gravar(chaves[i], r.value as Agregados)
          else falhar(chaves[i])
        })
      }
      setMotivoChave('ok')
    } catch (err: any) {
      if (!vivo.current) return
      const status = err?.status ?? err?.response?.status ?? 0
      const motivo = err?.response?.motivo || err?.data?.motivo || ''
      /* Só paro quando o PRÓPRIO servidor recusou (motivo no corpo): um 401/503
         do proxy da plataforma num reinício é passageiro. */
      if (status === 401) {
        parar.current = true
        setMotivoChave(motivo === 'inativo' ? 'inativo' : 'invalida')
        setMotivoTexto(err?.response?.mensagem || err?.data?.mensagem || '')
        return
      }
      /* 503 SÓ PARA A TELA QUANDO O SERVIDOR DIZ O MOTIVO (01/12/2026, DONA)
         Defeito medido pelo bot Sistemas: o proxy da plataforma devolve 503/502
         num reinício, SEM `motivo` no corpo. A condição antiga aceitava
         `motivo === ''` e parava a parede para sempre — a TV ficava escrito
         "modo TV não ativado" até alguém apertar F5 na sala. Naquela semana o
         proxy devolveu 502/504 com frequência; faltava pouco para travar em
         produção. Agora só para quando o PRÓPRIO servidor recusa e explica
         (`sem_chave`, `inativo`, `invalida`); 503 sem motivo é tratado como
         instabilidade passageira: conta falha e tenta de novo em 10 s. */
      if (status === 503 && motivo !== '' && motivo !== 'ok') {
        parar.current = true
        setMotivoChave('servidor')
        return
      }
      falhar('geral')
      espera = Math.min(CICLO_MS, 10000)
    } finally {
      lendo.current = false
      if (vivo.current && !parar.current) {
        if (pendente.current) {
          pendente.current = false
          agendar(RECARGA_POR_EVENTO_MS)
        } else {
          agendar(espera)
        }
      }
    }
  }, [chaveEfetiva, agendar, gravar, falhar])

  const cicloRef = useRef(ciclo)
  cicloRef.current = ciclo

  useEffect(() => {
    vivo.current = true
    cicloRef.current()
    return () => {
      vivo.current = false
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [chaveEfetiva])

  // relógio de 1 s: move "lido há Ns", a hora da parede e o frescor do dado
  useEffect(() => {
    let t: number
    const passo = () => {
      setAgora(Date.now())
      t = window.setTimeout(passo, 1000)
    }
    passo()
    return () => window.clearTimeout(t)
  }, [])

  /* Atalho por evento: só vale quando o servidor aceita a inscrição (a TV sem
     sessão costuma ser recusada, e aí o ciclo de 30 s cobre). */
  const aoEvento = useCallback(() => {
    if (!vivo.current) return
    if (lendo.current) {
      pendente.current = true
      return
    }
    if (timer.current) window.clearTimeout(timer.current)
    setProximaEm(Date.now() + RECARGA_POR_EVENTO_MS)
    timer.current = window.setTimeout(() => {
      timer.current = null
      setProximaEm(null)
      cicloRef.current()
    }, RECARGA_POR_EVENTO_MS)
  }, [])
  useRealtime('bhc_sync_log', aoEvento, !!chaveEfetiva, setAoVivo)

  const slides = useMemo(() => manifesto?.slides || [], [manifesto])
  useEffect(() => {
    if (indice > slides.length - 1) setIndice(0)
  }, [slides.length, indice])

  const atual = slides[Math.min(indice, slides.length - 1)]
  const estado = porSlide[atual?.chave || 'geral'] || { dados: null, lidoEm: null, falhas: 0 }
  const dados = estado.dados
  const lidoEm = estado.lidoEm
  const falhas = estado.falhas

  const retomada = useRef<number | null>(null)
  const limparRetomada = () => {
    if (retomada.current) window.clearTimeout(retomada.current)
    retomada.current = null
  }
  const irPara = useCallback((novo: number, total: number) => {
    if (total <= 0) return
    setIndice(((novo % total) + total) % total)
  }, [])

  useEffect(() => {
    function aoTeclar(ev: KeyboardEvent) {
      const total = slides.length
      if (ev.key === 'ArrowRight' || ev.key === 'PageDown') {
        ev.preventDefault()
        irPara(indice + 1, total)
        setPausa('manual')
        limparRetomada()
        retomada.current = window.setTimeout(() => setPausa('nenhuma'), RETOMADA_MS)
      } else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') {
        ev.preventDefault()
        irPara(indice - 1, total)
        setPausa('manual')
        limparRetomada()
        retomada.current = window.setTimeout(() => setPausa('nenhuma'), RETOMADA_MS)
      } else if (ev.key === ' ' || ev.key === 'Spacebar') {
        // espaço pausa E retoma, e cancela a retomada automática
        ev.preventDefault()
        limparRetomada()
        setPausa((p) => (p === 'nenhuma' ? 'explicita' : 'nenhuma'))
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [indice, slides.length, irPara])
  useEffect(() => () => limparRetomada(), [])

  const segundos = Math.max(
    SEGUNDOS_MINIMO,
    Number(dados?.segundos_slide || manifesto?.segundos_slide || SEGUNDOS_PADRAO) ||
      SEGUNDOS_PADRAO,
  )
  useEffect(() => {
    if (pausa !== 'nenhuma') return
    if (slides.length < 2) return
    const t = window.setTimeout(() => setIndice((i) => (i + 1) % slides.length), segundos * 1000)
    return () => window.clearTimeout(t)
    // depende do ÍNDICE de propósito: dado novo não reinicia a contagem
  }, [indice, pausa, segundos, slides.length])

  if (!chaveEfetiva) {
    return (
      <Instrucao
        titulo="Esta TV precisa do endereço completo"
        texto="O modo TV usa um endereço com chave, só de leitura, e cada painel tem o seu. Peça ao administrador o link do painel desta televisão (Painéis de TV) e abra exatamente esse endereço."
        detalhe="Um link de painel não abre o outro: a chave escolhe o painel."
      />
    )
  }
  if (motivoChave === 'invalida') {
    return (
      <Instrucao
        titulo="A chave deste endereço não vale mais"
        texto="O link deste painel foi trocado. Peça ao administrador o link novo em Painéis de TV, nesta mesma televisão."
        detalhe={motivoTexto || undefined}
      />
    )
  }
  if (motivoChave === 'inativo') {
    return (
      <Instrucao
        titulo="Este painel foi desativado"
        texto="O painel desta TV está desligado no servidor. Enquanto isso ele não mostra número — dado desligado não deve aparecer na parede."
        detalhe={motivoTexto || undefined}
      />
    )
  }
  if (motivoChave === 'servidor') {
    return (
      <Instrucao
        titulo="O modo TV ainda não foi ativado no servidor"
        texto="Falta um painel configurado do lado do servidor. Peça ao administrador para abrir Painéis de TV e criar o painel desta parede."
      />
    )
  }

  const n = dados?.numeros
  const blocos = dados?.blocos || manifesto?.blocos
  const idadeLeitura = lidoEm === null ? null : agora - lidoEm
  const travada =
    falhas >= LIMITE_FALHAS || (idadeLeitura !== null && idadeLeitura > IDADE_MAXIMA_MS)
  const idadeDado = dados?.coletado_em ? agora - (msUtc(dados.coletado_em) ?? agora) : null
  const dadoFresco = idadeDado !== null && idadeDado < FRESCO_MS
  const horaColeta = horaMin(dados?.coletado_em)
  const ehGeral = atual?.tipo !== 'projeto'
  const semTarefasNoRecorte = !!dados && !dados.vazio && (dados.total_recorte ?? 0) === 0
  /* Título do cabeçalho: vem do painel (tv_titulo) e NÃO muda com o slide. O
     fallback em cascata cobre a primeira leitura (antes do manifesto) e painel
     antigo sem o campo. */
  const painelTitulo =
    manifesto?.painel?.titulo || dados?.painel?.titulo || manifesto?.painel?.nome || 'Painel'
  const gruposNoSlide = dados?.grupos?.length ?? 0

  return (
    <div
      className="fixed inset-0 flex flex-col overflow-hidden bg-slate-950 text-white"
      style={{ cursor: 'none' }}
    >
      {travada ? (
        <div
          className="flex shrink-0 items-center justify-between gap-6 px-[1.2vw] py-[0.8vh]"
          style={{ backgroundColor: VERMELHO }}
        >
          <span
            className="font-extrabold uppercase"
            style={{ fontSize: fs(3.2, 1.2, 2.4), letterSpacing: '0.06em' }}
          >
            Sem atualizar
          </span>
          <span className="text-right font-semibold" style={{ fontSize: fs(2.1, 0.85, 1.4) }}>
            {falhas > 0 ? `${falhas} tentativa(s) sem resposta` : 'a leitura parou de responder'} ·
            última leitura {lidoEm ? horaMin(new Date(lidoEm).toISOString()) : 'nenhuma'}
          </span>
        </div>
      ) : null}

      {/* CABEÇALHO FIXO — é o PAINEL, não o slide: título, hora e a contagem
          para a próxima leitura continuam idênticos enquanto o slide troca. O
          nome do projeto desceu para dentro do slide (quem muda é o slide). */}
      <header className="flex shrink-0 items-start justify-between gap-[1.5vw] px-[1.2vw] pb-[0.4vh] pt-[1vh]">
        <h1
          className="min-w-0 flex-1 font-bold leading-[1.04] text-white"
          style={{ fontSize: tamanhoTitulo(painelTitulo) }}
          title={painelTitulo}
        >
          {painelTitulo}
        </h1>
        <div className="shrink-0 text-right">
          <div
            className="font-bold leading-none tabular-nums"
            style={{ fontSize: fs(3.4, 1.3, 2.4) }}
          >
            {new Date(agora).toLocaleTimeString('pt-BR', { timeZone: TZ })}
          </div>
          {/* DOIS RELÓGIOS DIFERENTES — o número sozinho confundia (26/11/2026).
              "próxima leitura em 0:15" conta até a TV BUSCAR dado novo;
              "lido há 17s" conta desde a última busca. Eles nunca coincidem, e
              lado a lado pareciam contradição. Agora cada um diz o que é, e o
              rótulo do segundo sai do selo: o selo diz a IDADE DO DADO, e o
              "lido há" diz quando a TELA perguntou. */}
          <div
            className="mt-[0.4vh] font-semibold tabular-nums text-slate-300"
            style={{ fontSize: fs(2.1, 0.95, 1.45) }}
          >
            {proximaEm === null
              ? 'buscando agora'
              : `busca da tela em ${contarParaBaixo(proximaEm - agora)}`}
          </div>
        </div>
      </header>

      {/* abaixo do cabeçalho: a permanência do slide e o estado da leitura.
          A permanência muda só quando o admin salva outro ritmo — e é o que
          explica por que o slide ainda não trocou. */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-[1.2vw] gap-y-[0.3vh] px-[1.2vw] pb-[0.6vh]">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-[1vw]">
          <span
            className="whitespace-nowrap font-bold uppercase text-slate-300"
            style={{ fontSize: fs(2, 0.9, 1.4), letterSpacing: '0.06em' }}
          >
            {segundos}s por slide
          </span>
          <span
            className="whitespace-nowrap font-medium text-slate-500"
            style={{ fontSize: fs(1.9, 0.85, 1.3) }}
          >
            {ehGeral
              ? `${gruposNoSlide} projeto(s) neste painel`
              : `${indice + 1} de ${slides.length}`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {/* DADO PARADO — aviso explícito (26/11/2026). Antes, com o dado velho,
              o único sinal era o selo trocar de "ao vivo" para "dado de 14:31":
              discreto demais para uma parede. Quando passou de uma hora, quem
              olha de longe precisa SABER que o número não é de agora. */}
          {dados && idadeDado !== null && idadeDado >= PARADO_MS ? (
            <span
              className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md bg-red-500 px-2 font-bold uppercase text-white"
              style={{ fontSize: fs(1.75, 0.75, 1.15), letterSpacing: '0.05em' }}
              title="O dado desta tela não é de agora: a sincronização não rodou"
            >
              dado parado há {durCurta(idadeDado)}
            </span>
          ) : null}
          {/* o selo fala da IDADE DO DADO, e a trava vence o frescor: um slide
              que parou de ler não pode dizer "ao vivo" sob a faixa vermelha */}
          <span
            className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2 font-bold uppercase"
            style={{
              fontSize: fs(1.75, 0.75, 1.15),
              letterSpacing: '0.05em',
              color: travada ? '#ffffff' : '#0b1220',
              backgroundColor: travada ? VERMELHO : !dados ? '#94a3b8' : dadoFresco ? VERDE : AMBAR,
            }}
            title={
              travada
                ? 'Esta tela parou de ler: o número é o último que chegou'
                : dados
                  ? `Última coleta: ${horaColeta} (${durCurta(idadeDado || 0)} atrás) · leitura desta tela: ${durCurta(idadeLeitura || 0)} atrás`
                  : 'Aguardando a primeira leitura'
            }
          >
            {travada
              ? 'sem atualizar'
              : !dados
                ? 'lendo'
                : dadoFresco
                  ? 'ao vivo'
                  : `dado de ${horaColeta}`}
          </span>
          <span
            className="truncate font-medium text-slate-400"
            style={{ fontSize: fs(1.8, 0.8, 1.2) }}
          >
            tela leu há {lidoEm === null ? '—' : durCurta(idadeLeitura || 0)}
          </span>
        </div>
      </div>

      {/* pb extra: o selo fixo "Criado com o Skip" ocupa 36 px no canto inferior
          direito; a faixa dele é reservada em vez de escondida */}
      <main
        className="flex min-h-0 flex-1 flex-col gap-[0.9vh] px-[1.2vw]"
        style={{ paddingBottom: 'calc(1vh + 2.6rem)' }}
      >
        {/* NOME DO SLIDE — dentro do slide, porque é o que muda no rodízio.
            Na visão geral é a fila somada; num projeto, o nome dele; num slide
            de template, o nome do projeto E o do visual (é o que diz por que
            este slide existe ao lado de outro do mesmo projeto). */}
        {dados && !dados.vazio && !semTarefasNoRecorte ? (
          <div className="flex min-w-0 shrink-0 items-baseline gap-[0.9vw]">
            <span
              className="min-w-0 truncate font-bold text-slate-100"
              style={{ fontSize: fs(3.1, 1.25, 2.2) }}
              title={ehGeral ? 'Visão geral' : dados.slide_nome}
            >
              {ehGeral ? 'Visão geral' : dados.slide_nome}
            </span>
            {!ehGeral && dados.template && dados.template !== 'resumo' ? (
              <span
                className="shrink-0 rounded-md bg-sky-500/15 px-[0.6vw] font-bold uppercase text-sky-300"
                style={{
                  fontSize: fs(1.9, 0.85, 1.35),
                  letterSpacing: '0.06em',
                  paddingTop: '0.25vh',
                  paddingBottom: '0.25vh',
                }}
              >
                {dados.template_nome || dados.template}
              </span>
            ) : null}
            <span
              className="shrink-0 font-semibold tabular-nums text-slate-300"
              style={{ fontSize: fs(2.6, 1.05, 1.9) }}
            >
              {n?.abertas ?? 0} em aberto
            </span>
          </div>
        ) : null}

        {!dados ? (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <div className="text-center">
              <p className="font-semibold text-slate-300" style={{ fontSize: fs(3.4, 1.3, 2.4) }}>
                {falhas > 0
                  ? `Não consegui ler ${ehGeral ? 'a visão geral' : 'este projeto'}`
                  : 'Lendo o painel…'}
              </p>
              {falhas > 0 ? (
                <p className="mt-2 text-slate-400" style={{ fontSize: fs(2, 0.9, 1.4) }}>
                  {falhas} tentativa(s) sem resposta · a TV segue para os outros slides e volta a
                  tentar em até 30 segundos
                </p>
              ) : null}
            </div>
          </div>
        ) : dados.vazio ? (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <div className="text-center">
              <p className="font-semibold" style={{ fontSize: fs(4.4, 1.6, 3) }}>
                Nenhuma tarefa no banco ainda
              </p>
              <p className="mt-3 text-slate-400" style={{ fontSize: fs(2.2, 0.95, 1.6) }}>
                A coleta alimenta esta tela. Até lá, todo número seria zero — e zero não é
                informação.
              </p>
            </div>
          </div>
        ) : semTarefasNoRecorte ? (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <div className="text-center">
              <p className="font-semibold" style={{ fontSize: fs(4.4, 1.6, 3) }}>
                Nenhuma tarefa neste {ehGeral ? 'painel' : 'projeto'}
              </p>
              <p className="mt-3 text-slate-400" style={{ fontSize: fs(2.2, 0.95, 1.6) }}>
                A coleta rodou e não trouxe tarefa para este recorte. Os outros slides continuam no
                rodízio.
              </p>
            </div>
          </div>
        ) : (
          <CorpoDoSlide dados={dados} blocos={blocos} ehGeral={ehGeral} />
        )}
      </main>

      {slides.length > 1 ? (
        <footer
          className="pointer-events-none absolute inset-x-0 flex items-center justify-center gap-[0.6vw]"
          style={{ bottom: '0.9vh' }}
        >
          {slides.map((s, i) => (
            <span
              key={s.chave}
              title={s.nome}
              className="rounded-full"
              style={{
                width: i === indice ? '1.5vh' : '0.8vh',
                height: '0.8vh',
                minWidth: i === indice ? '10px' : '6px',
                minHeight: '6px',
                backgroundColor: i === indice ? '#e2e8f0' : '#334155',
              }}
            />
          ))}
          <span
            className="ml-[0.6vw] font-semibold uppercase text-slate-500"
            style={{ fontSize: fs(1.3, 0.6, 0.95), letterSpacing: '0.1em' }}
          >
            {pausa === 'nenhuma'
              ? `${indice + 1}/${slides.length}`
              : `${indice + 1}/${slides.length} · pausado (espaço retoma)`}
          </span>
        </footer>
      ) : null}
    </div>
  )
}

/* CORPO DO SLIDE — um despachante por template. O servidor manda o recorte
   pronto; aqui só se escolhe o desenho. Nada recalculado na tela: se a parede
   desenhasse a conta por si, dois slides do mesmo projeto poderiam discordar
   um do outro. */
/* BARREIRA DE ERRO POR SLIDE (27/11/2026).
 *
 * Uma TV na parede não pode ficar em branco porque UM dos slides recebeu um
 * payload com campo faltando. Era o que acontecia: o React desmonta a árvore
 * inteira quando um componente lança durante o render, e o resultado na parede
 * é página preta — pior que mostrar o slide anterior.
 *
 * Aqui cada slide é envolvido numa barreira própria. Se o template do slide
 * quebrar, aparece um aviso legível NO LUGAR do slide e o rodízio continua.
 *
 * Isto não substitui a correção de um template quebrado: é a rede que impede o
 * defeito de um de virar defeito de todos. */
class BarreiraDoSlide extends Component<
  { chave: string; children: ReactNode },
  { erro: string | null }
> {
  state: { erro: string | null } = { erro: null }

  static getDerivedStateFromError(erro: unknown) {
    return { erro: erro instanceof Error ? erro.message : String(erro) }
  }

  componentDidUpdate(anterior: { chave: string }) {
    /* troca de slide limpa o erro anterior: o próximo slide tem payload novo */
    if (anterior.chave !== this.props.chave && this.state.erro !== null) {
      this.setState({ erro: null })
    }
  }

  render() {
    if (this.state.erro) {
      return (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[1vh] text-center">
          <p className="font-semibold" style={{ fontSize: fs(3.2, 1.2, 2.2), color: AMBAR }}>
            Este slide não pôde ser desenhado
          </p>
          <p className="text-slate-400" style={{ fontSize: fs(1.9, 0.8, 1.35) }}>
            O dado chegou incompleto para este modelo. O rodízio continua nos outros slides.
          </p>
          <p className="font-mono text-slate-600" style={{ fontSize: fs(1.3, 0.55, 0.95) }}>
            {this.state.erro.slice(0, 140)}
          </p>
        </div>
      )
    }
    return this.props.children
  }
}

function CorpoDoSlide({
  dados,
  blocos,
  ehGeral,
}: {
  dados: Agregados
  blocos?: Record<Bloco, boolean>
  ehGeral: boolean
}) {
  const t = (dados.template || 'resumo') as Template
  const corpo = (() => {
    if (t === 'gantt') return <GanttSlide dados={dados} />
    if (t === 'kanban_prazo' || t === 'kanban_basico') return <KanbanSlide dados={dados} />
    if (t === 'grafico') return <GraficoSlide dados={dados} />
    if (t === 'lista_escada') return <ListaSlide dados={dados} />
    return <Resumo dados={dados} blocos={blocos} ehGeral={ehGeral} />
  })()
  return <BarreiraDoSlide chave={`${dados.slide}-${t}`}>{corpo}</BarreiraDoSlide>
}

/* O slide de resumo: o MESMO componente desenha a visão geral e a de um
   projeto. O que muda é só o recorte, que já vem calculado do servidor. */
function Resumo({
  dados,
  blocos,
  ehGeral,
}: {
  dados: Agregados
  blocos?: Record<Bloco, boolean>
  ehGeral: boolean
}) {
  const n = dados.numeros
  const ligado = (b: Bloco) => blocos?.[b] !== false
  return (
    <>
      {/* VISÃO GERAL EM GRADE DE CÉLULAS (tarefa da DONA, 26/11/2026): cinco
          células com divisória, rótulo caixa-alta acima e número grande abaixo.
          Antes eram cinco cartões separados: na parede, cartão solto lê como
          aviso; grade lê como painel, e a divisória dá o alinhamento. */}
      {ligado('numeros') ? (
        <section
          className="grid shrink-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70"
          style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}
        >
          <Celula
            rotulo="Em aberto"
            valor={n.abertas}
            cor="#e2e8f0"
            detalhe="fila agora"
            divisoria={false}
          />
          <Celula
            rotulo="Fora do prazo"
            valor={n.vencidas}
            cor={n.vencidas > 0 ? VERMELHO : VERDE}
            detalhe={n.abertas ? `${Math.round((n.vencidas / n.abertas) * 100)}% da fila` : ''}
          />
          <Celula
            rotulo="Sem prazo"
            valor={n.sem_prazo}
            cor={n.sem_prazo > 0 ? AMBAR : VERDE}
            detalhe="sem data no Bitrix"
          />
          <Celula
            rotulo="Mais de 90 dias"
            valor={n.acima90}
            cor={n.acima90 > 0 ? VERMELHO : VERDE}
            detalhe="pela data de criação"
          />
          <Celula
            rotulo="Aderência ao prazo"
            valor={n.aderencia}
            sufixo="%"
            cor={
              n.aderencia === null
                ? '#94a3b8'
                : n.aderencia >= 80
                  ? VERDE
                  : n.aderencia >= 50
                    ? AMBAR
                    : VERMELHO
            }
            /* RÓTULO CORRIGIDO (30/11/2026, DONA): dizia "N concluídas", mas a
               base da aderência NÃO é o total de concluídas — é o que já tem
               sentença: fechadas com prazo e data + abertas com prazo vencido.
               Chamar 443 de "concluídas" quando 121 dessas ainda estão abertas
               era mentira de leitura, do mesmo tipo que o percentual inflado. */
            detalhe={n.base_aderencia ? `${n.base_aderencia} com prazo decidido` : ''}
          />
        </section>
      ) : null}

      <Linha className="min-h-0 flex-1">
        {ligado('aging') ? (
          <Caixa titulo="Idade da fila">
            {/* GRADE DE CÉLULAS (tarefa da DONA, 26/11/2026): era lista com
                barrinha de proporção. Na parede a barra não é lida e o número
                ficava solto no meio da linha. Agora cada faixa é uma célula com
                rótulo em cima, número grande embaixo e divisória. */}
            <div
              className="grid min-h-0 flex-1 items-stretch overflow-hidden rounded-xl border border-slate-800"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, (dados.aging || []).length)}, minmax(0, 1fr))`,
              }}
            >
              {(dados.aging || []).map((f, i) => (
                <Celula
                  key={f.faixa}
                  rotulo={f.rotulo}
                  valor={f.total}
                  divisoria={i > 0}
                  cor={f.faixa === '>90' ? '#c4b5fd' : '#e2e8f0'}
                  detalhe={f.faixa === '>90' ? 'mais antigas' : undefined}
                />
              ))}
            </div>
            {dados.aging_sem_idade ? (
              <p
                className="shrink-0 truncate text-slate-500"
                style={{ fontSize: fs(1.35, 0.62, 1) }}
              >
                + {dados.aging_sem_idade} sem data de criação
              </p>
            ) : null}
          </Caixa>
        ) : null}

        {ligado('carga') ? (
          <Caixa titulo="Carga por pessoa">
            {dados.carga.length ? (
              <ul
                className="grid min-h-0 flex-1 content-start"
                style={{
                  gap: '0.3vh',
                  gridTemplateColumns: 'minmax(0,1fr) 8em 4.2em 4.2em',
                  alignItems: 'center',
                }}
              >
                {/* COLUNAS ALINHADAS (tarefa da DONA, 26/11/2026): com flex e
                    largura automática, cada linha alinhava no seu próprio
                    número e a parede ficava em escada. Aqui as quatro colunas
                    têm largura fixa e o cabeçalho diz o que é cada uma. */}
                <li
                  className="col-span-4 grid items-center text-slate-500"
                  style={{
                    gridTemplateColumns: 'minmax(0,1fr) 8em 4.2em 4.2em',
                    gap: '0.5vw',
                    fontSize: fs(1.2, 0.5, 0.86),
                  }}
                >
                  <span className="uppercase tracking-wider">Pessoa</span>
                  <span className="text-right uppercase tracking-wider">Atrasadas</span>
                  <span className="text-right uppercase tracking-wider">% fila</span>
                  <span className="text-right uppercase tracking-wider">Total</span>
                </li>
                {(dados.carga || []).map((c) => (
                  <li
                    key={c.nome}
                    className="col-span-4 grid min-h-0 min-w-0 items-center overflow-hidden"
                    style={{ gridTemplateColumns: 'minmax(0,1fr) 8em 4.2em 4.2em', gap: '0.5vw' }}
                  >
                    <span
                      className="min-w-0 truncate font-medium leading-none"
                      title={c.nome}
                      style={{ fontSize: fs(2.1, 0.9, 1.45) }}
                    >
                      {c.nome}
                    </span>
                    <span
                      className="justify-self-end whitespace-nowrap rounded-md font-bold leading-none tabular-nums"
                      title={`${c.vencidas} fora do prazo`}
                      style={{
                        backgroundColor: c.vencidas > 0 ? VERMELHO : '#1e293b',
                        color: c.vencidas > 0 ? '#ffffff' : '#64748b',
                        fontSize: fs(1.55, 0.62, 1.05),
                        padding: '0.3vh 0.5vw',
                      }}
                    >
                      {c.vencidas}
                    </span>
                    {/* PERCENTUAL DA FILA (26/11/2026): o número cru não diz se
                        é muito. 118 sozinho é "muita tarefa"; 78% é "o
                        projeto depende de uma pessoa" — é essa a leitura. */}
                    <span
                      className="text-right font-bold leading-none tabular-nums"
                      style={{ fontSize: fs(1.9, 0.78, 1.35), color: '#94a3b8' }}
                    >
                      {c.pct === null || c.pct === undefined ? '—' : `${c.pct}%`}
                    </span>
                    <span
                      className="text-right font-bold leading-none tabular-nums"
                      style={{ fontSize: fs(3.1, 1.15, 2.3) }}
                    >
                      {c.abertas}
                    </span>
                  </li>
                ))}
                {dados.carga_restante > 0 ? (
                  // A CONTA TEM DE FECHAR NA PAREDE (26/11/2026): o teto é 7
                  // linhas, então o resto precisa aparecer com quantas tarefas
                  // ele carrega — senão a soma das linhas não dá o total do
                  // card e o número grande fica sem explicação.
                  <li
                    className="min-h-0 shrink-0 truncate text-slate-500"
                    style={{ fontSize: fs(1.4, 0.62, 1) }}
                  >
                    + {dados.carga_restante} pessoa(s) com {dados.carga_restante_tarefas || 0}{' '}
                    tarefa(s)
                  </li>
                ) : null}
              </ul>
            ) : (
              <p className="text-slate-400" style={{ fontSize: fs(2, 0.9, 1.4) }}>
                Nenhuma tarefa atribuída.
              </p>
            )}
          </Caixa>
        ) : null}
      </Linha>

      {/* O CARD "O QUE EXPLICA OS NÚMEROS" SAIU (tarefa da DONA, 26/11/2026).
          Ele repetia em texto os mesmos números que os cards acima já mostram
          como número — numa parede, texto que repete número ocupa o espaço que
          falta para o gráfico. Sem ele a linha do backlog fica com a largura
          toda e as duas faixas (aging+carga e série) esticam até o rodapé. */}
      {ligado('serie') ? (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <Caixa
            titulo={
              ehGeral
                ? 'Backlog do painel · criadas x resolvidas por semana'
                : 'Backlog do projeto · criadas x resolvidas por semana'
            }
          >
            {/* CARD NOVO (26/11/2026, DONA): o gráfico antigo lia `serie`, que só
                tem os 3 dias de snapshot — e por isso dizia "histórico curto" e
                desenhava quase nada. A tabela de snapshot nasceu em 24/11.
                O histórico real está nas próprias tarefas: `criada_em` e
                `fechada_em` dão 13 semanas. O servidor agora manda
                `serie_semanal` (criadas, fechadas e as duas médias móveis) e
                este card desenha as barras das duas séries mais as médias. */}
            {(dados.serie_semanal || []).length ? (
              <BarrasSemanais
                semanas={dados.serie_semanal || []}
                total={dados.total_recorte || 0}
                abertas={dados.numeros ? dados.numeros.abertas : null}
              />
            ) : (
              <Serie itens={dados.serie || []} dias={dados.serie_dias} />
            )}
          </Caixa>
        </div>
      ) : null}
    </>
  )
}

/* BARRAS SEMANAIS — criadas x resolvidas, com as duas médias móveis.
   Pedido do Glácio (26/11): "um período maior, o número total de tarefas do
   projeto, uma linha do tempo de 3 meses com colunas e uma linha de média
   móvel do que foi aberto e do que foi resolvido na semana".
   Desenho: 13 colunas por semana, duas barras por semana (azul = criada,
   verde = resolvida), e duas linhas por cima (média móvel de cada série).
   SVG com preserveAspectRatio="none" e barras por rect: nada de `height: N%`
   em pai de altura automática — foi esse o defeito que deixou o gráfico
   anterior em branco. */
/* ALTURA EXPLÍCITA (26/11/2026, tarefa da DONA): o svg deste card media
   height=0 no DOM. A causa não era o svg: era um `flex-1` dentro de um pai cuja
   altura vinha de conteúdo, e `h-full` de altura percentual em pai automático dá
   zero. Agora o desenho mora num wrapper com altura em vh (constante, medida na
   parede) e o svg é absoluto dentro dele — não depende mais de o pai ter
   altura. Provado: height do svg > 100 px em 2550x1036. */
const ALTURA_GRAFICO = '14vh'

function BarrasSemanais({
  semanas,
  total,
  abertas,
}: {
  semanas: {
    semana: string
    chave?: string
    criadas: number
    fechadas: number
    media_criadas: number
    media_fechadas: number
  }[]
  total: number
  abertas: number | null
}) {
  const n = semanas.length
  const maxBarra = Math.max(1, ...semanas.map((s) => Math.max(s.criadas, s.fechadas)))
  const somaC = semanas.reduce((a, s) => a + s.criadas, 0)
  const somaF = semanas.reduce((a, s) => a + s.fechadas, 0)
  /* topo livre para o número em cima da barra */
  const TETO = 78
  const alturaPct = (v: number) => (v / maxBarra) * TETO
  const larguraCol = 100 / Math.max(1, n)
  const larguraBarra = larguraCol * 0.34
  /* MÉDIA MÓVEL das duas séries, na mesma escala das barras: é uma linha que
     flutua sobre elas, não um segundo eixo. */
  const caminho = (sel: (s: (typeof semanas)[number]) => number) =>
    semanas
      .map((s, i) => {
        const x = (i + 0.5) * larguraCol
        const y = 100 - alturaPct(sel(s))
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`
      })
      .join(' ')
  const dCriadas = caminho((s) => s.media_criadas)
  const dFechadas = caminho((s) => s.media_fechadas)
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-[0.3vh] overflow-hidden">
      {/* TRÊS CÉLULAS NO TOPO (tarefa da DONA, 26/11/2026): eram dois números
          soltos no canto ("252 criadas / 206 resolvidas") que não fechavam com
          as barras do gráfico — inflados, porque contavam semanas repetidas.
          Agora as três células saem da SOMA DAS PRÓPRIAS BARRAS desenhadas:
          o que está escrito acima é o que se pode contar embaixo. */}
      <div
        className="grid shrink-0 overflow-hidden rounded-xl border border-slate-800"
        style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
      >
        <Celula rotulo="Aberto" valor={abertas} cor="#e2e8f0" divisoria={false} />
        <Celula rotulo="Criadas" valor={somaC} cor="#38bdf8" detalhe={`em ${n} semanas`} />
        <Celula rotulo="Resolvidas" valor={somaF} cor="#34d399" detalhe={`no mesmo período`} />
      </div>
      {/* ENQUADRAMENTO DA FAIXA DE DATAS (relato 16/12): o wrapper era
          `shrink-0` com altura fixa — quando o card ficava curto, o flex
          empurrava a faixa de datas para fora e o `overflow-hidden` do card
          cortava exatamente as datas de cada barra. Agora o desenho é `flex-1`
          (cede altura antes de cortar vizinho) com piso de 72 px, e a faixa de
          datas é `shrink-0`: ela SEMPRE tem espaço. */}
      <div
        className="relative min-h-0 w-full flex-1"
        style={{ height: ALTURA_GRAFICO, minHeight: '72px' }}
      >
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{ overflow: 'visible' }}
        >
          <line
            x1="0"
            y1="100"
            x2="100"
            y2="100"
            stroke="#334155"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          {semanas.map((s, i) => {
            const xC = i * larguraCol + larguraCol * 0.14
            const xF = xC + larguraBarra + larguraCol * 0.04
            const hC = alturaPct(s.criadas)
            const hF = alturaPct(s.fechadas)
            return (
              <g key={s.chave || s.semana}>
                <rect
                  x={xC}
                  y={100 - hC}
                  width={larguraBarra}
                  height={Math.max(hC, 0.6)}
                  fill="#38bdf8"
                />
                <rect
                  x={xF}
                  y={100 - hF}
                  width={larguraBarra}
                  height={Math.max(hF, 0.6)}
                  fill="#34d399"
                />
              </g>
            )
          })}
          <path
            d={dCriadas}
            fill="none"
            stroke="#7dd3fc"
            strokeWidth="1.6"
            strokeDasharray="5 3"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={dFechadas}
            fill="none"
            stroke="#6ee7b7"
            strokeWidth="1.6"
            strokeDasharray="5 3"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {/* NÚMERO EM CIMA DE CADA BARRA (tarefa da DONA): em HTML, sobre o svg,
            porque `preserveAspectRatio="none"` deforma texto dentro do svg. */}
        {semanas.map((s, i) => {
          const xC = i * larguraCol + larguraCol * 0.14 + larguraBarra / 2
          const xF = xC + larguraBarra + larguraCol * 0.04
          /* PISO DE 9 (26/11/2026, DONA): com barra de 1 unidade a base do
             número caía quase no eixo e o texto encostava na linha do zero,
             ficando ilegível na parede. O número agora nunca desce de 9% da
             altura — continua colado no topo da barra quando ela é alta e
             sobe o mínimo necessário quando é rasa. */
          const PISO = 9
          return (
            <span key={`n-${s.chave || s.semana}`} className="pointer-events-none absolute inset-0">
              <span
                className="absolute font-bold tabular-nums text-sky-300"
                style={{
                  left: `${xC}%`,
                  bottom: `${Math.max(alturaPct(s.criadas), PISO)}%`,
                  transform: 'translate(-50%, -0.5vh)',
                  fontSize: fs(1.35, 0.56, 0.95),
                  textShadow: '0 0 4px #020617, 0 0 4px #020617',
                }}
              >
                {s.criadas}
              </span>
              <span
                className="absolute font-bold tabular-nums text-emerald-300"
                style={{
                  left: `${xF}%`,
                  bottom: `${Math.max(alturaPct(s.fechadas), PISO)}%`,
                  transform: 'translate(-50%, -0.5vh)',
                  fontSize: fs(1.35, 0.56, 0.95),
                  textShadow: '0 0 4px #020617, 0 0 4px #020617',
                }}
              >
                {s.fechadas}
              </span>
            </span>
          )
        })}
      </div>
      {/* RÓTULO dd/mm EM TODAS AS BARRAS (tarefa da DONA): antes só a primeira e
          a última semana tinham data, e a janela podia começar em qualquer mês.
          ENQUADRAMENTO (relato 16/12): grade com UMA coluna por semana (a mesma
          largura da coluna de barras), fonte que desce um degrau quando há
          muitas semanas e `title` com o rótulo completo — cada data cabe na
          própria coluna em vez de o `truncate` cortá-la na metade. */}
      <div
        className="grid w-full shrink-0"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, n)}, minmax(0, 1fr))` }}
      >
        {semanas.map((s) => (
          <span
            key={`r-${s.chave || s.semana}`}
            title={s.semana}
            className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-center tabular-nums text-slate-500"
            style={{ fontSize: n > 10 ? fs(1.05, 0.45, 0.78) : fs(1.2, 0.5, 0.86) }}
          >
            {s.semana}
          </span>
        ))}
      </div>
      <div
        className="flex shrink-0 flex-wrap items-center justify-center gap-[1vw] text-slate-500"
        style={{ fontSize: fs(1.25, 0.52, 0.9) }}
      >
        <span className="flex items-center gap-[0.3vw]">
          <span
            className="inline-block rounded"
            style={{ width: '1.1vw', height: '0.8vh', backgroundColor: '#38bdf8' }}
          />
          criadas
        </span>
        <span className="flex items-center gap-[0.3vw]">
          <span
            className="inline-block rounded"
            style={{ width: '1.1vw', height: '0.8vh', backgroundColor: '#34d399' }}
          />
          resolvidas
        </span>
        <span className="flex items-center gap-[0.3vw]">
          <span style={{ width: '1.6vw', borderTop: '2px dashed #7dd3fc' }} />
          média móvel de criadas
        </span>
        <span className="flex items-center gap-[0.3vw]">
          <span style={{ width: '1.6vw', borderTop: '2px dashed #6ee7b7' }} />
          média móvel de resolvidas
        </span>
        {/* RÓTULO CORRIGIDO (26/11/2026, DONA): aqui dizia "155 tarefas no
            total · 3 meses", mas `total` é o número de tarefas ABERTAS — o
            Glaucio leu como se o projeto tivesse 155 tarefas em três meses.
            O total do projeto é outro (1.691 nos dois grupos do painel) e o
            que ele quer ver é a fila aberta e o tamanho do período. */}
        <span className="text-slate-600">
          3 meses · {n} semanas · fila aberta hoje: {abertas === null ? '—' : abertas}
        </span>
      </div>
    </div>
  )
}
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()
  return (
    <div
      key={`${it.id}-${i}`}
      className="flex min-w-0 shrink-0 items-center border-b border-slate-800/70"
      style={{ gap: '0.45vw', paddingTop: '0.44vh', paddingBottom: '0.44vh' }}
    >
      <span
        className="shrink-0 text-right font-bold tabular-nums"
        style={{ width: '1.7em', fontSize: fs(1.5, 0.62, 1.02), color: tom }}
      >
        {i + 1}
      </span>
      <span
        className="min-w-0 flex-1 truncate"
        style={{ fontSize: fs(1.55, 0.66, 1.08) }}
        title={`#${it.id} ${titulo || 'sem descrição'}`}
      >
        <span className="font-mono text-slate-500">#{it.id}</span>{' '}
        {titulo ? (
          <span className="text-slate-200">{titulo}</span>
        ) : (
          <span className="italic text-slate-500">sem descrição</span>
        )}
      </span>
      <span
        className="shrink-0 truncate text-slate-500"
        style={{ width: '22%', fontSize: fs(1.4, 0.58, 0.98) }}
        title={it.resp}
      >
        {it.resp}
      </span>
      <span
        className="shrink-0 text-right font-semibold tabular-nums"
        style={{
          width: '5.4em',
          fontSize: fs(1.4, 0.58, 0.98),
          color: atraso ? VERMELHO : '#64748b',
        }}
      >
        {it.prazo ? `prazo ${it.prazo}` : 'sem prazo'}
      </span>
    </div>
  )
}

function Numero({
  rotulo,
  valor,
  cor,
  sufixo,
  detalhe,
}: {
  rotulo: string
  valor: number | null
  cor: string
  sufixo?: string
  detalhe?: string
}) {
  return (
    <div
      className="flex min-h-0 min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70"
      style={{ padding: '0.9vh 0.8vw' }}
    >
      <Titulo>{rotulo}</Titulo>
      <div className="flex min-w-0 items-baseline gap-1" style={{ color: cor }}>
        <span
          className="font-extrabold leading-none tabular-nums"
          style={{ fontSize: fs(7.2, 2.2, 6.4) }}
        >
          {valor === null ? '—' : valor.toLocaleString('pt-BR')}
        </span>
        {sufixo ? (
          <span className="font-bold" style={{ fontSize: fs(2.4, 0.9, 2.2) }}>
            {sufixo}
          </span>
        ) : null}
      </div>
      <div
        className="truncate text-slate-400"
        style={{ fontSize: fs(1.5, 0.62, 1.05), minHeight: '0.9em' }}
      >
        {detalhe || ''}
      </div>
    </div>
  )
}

/* ESCADA ROLANTE (26/11/2026): rolagem vertical contínua, ~1 linha a cada 2 s,
   volta ao início no fim. Vale para a lista e para kanban/gantt quando o
   conteúdo passa da altura da tela.
 *
 * POR QUE NÃO scrollTop nem CSS: scrollTop com step de 2 s salta (a parede lê
 * de longe e o salto parece falha); a animação tem que ser CONTÍNUA, então o
 * movimento é `transform: translateY` com transição linear do MESMO tempo do
 * passo — um passo termina exatamente quando o próximo começa.
 *
 * ARMADILHA QUE CUSTA A TELA INTEIRA: a tela redesenha a cada 1 s por causa do
 * relógio do cabeçalho. Se o efeito dependesse de `children`, ele reiniciaria a
 * cada segundo e a escada nunca sairia do lugar — por isso a dependência é só
 * `passoPx` + `versao` (um número), nunca o conteúdo. */
function Rolagem({
  children,
  className,
  gap,
  versao = 0,
  passoPx,
}: {
  children: React.ReactNode
  className?: string
  gap?: string
  versao?: number
  passoPx?: number
}) {
  const caixa = useRef<HTMLDivElement | null>(null)
  const conteudo = useRef<HTMLDivElement | null>(null)
  const [est, setEst] = useState({ y: 0, anim: true, max: 0 })
  useEffect(() => {
    let y = 0
    let subindo = true
    const t = window.setInterval(() => {
      const c = caixa.current
      const k = conteudo.current
      if (!c || !k) return
      const max = Math.max(0, k.scrollHeight - c.clientHeight)
      if (max <= 2) {
        y = 0
        setEst({ y: 0, anim: false, max: 0 })
        return
      }
      if (!subindo) {
        // fim da lista: volta ao topo SEM animação (senão a volta seria uma
        // subida gigante e ilegível) e retoma o passo seguinte
        subindo = true
        y = 0
        setEst({ y: 0, anim: false, max })
        return
      }
      const umaLinha = (k.firstElementChild as HTMLElement | null)?.getBoundingClientRect().height
      const passo = Math.max(12, passoPx ?? (umaLinha ? umaLinha + 3 : 24))
      if (y + passo >= max) {
        subindo = false
        y = max
        setEst({ y: max, anim: true, max })
      } else {
        y += passo
        setEst({ y, anim: true, max })
      }
    }, 2000)
    return () => window.clearInterval(t)
  }, [passoPx, versao])
  return (
    <div ref={caixa} className={`relative min-h-0 min-w-0 overflow-hidden ${className || ''}`}>
      <div
        ref={conteudo}
        className="flex min-w-0 flex-col"
        style={{
          gap: gap || '0.22vh',
          transform: `translateY(${-est.y}px)`,
          transition: est.anim ? 'transform 2s linear' : 'none',
          willChange: 'transform',
        }}
      >
        {children}
      </div>
    </div>
  )
}

/* Série sem biblioteca: uma parede precisa de direção, não de tooltip.
 *
 * O BUG DA ÁREA EM BRANCO (corrigido em 26/11/2026): as barras usavam
 * `height: N%` dentro de uma coluna de altura automática. Percentual de altura
 * em pai de altura automática resolve para auto, então as barras nasciam com
 * zero de altura — o card existia, o gráfico não. Agora é um SVG posicionado em
 * `absolute inset-0`, que não depende de percentual de altura do pai.
 *
 * ESTADO HONESTO: com 1 coleta não existe "linha" — existe um número. Com 2+
 * pontos a linha aparece; com menos de 5 dias o card DIZ que o histórico é
 * curto, em vez de deixar o leitor supor tendência onde há três pontos. */
function Serie({ itens, dias }: { itens: { data: string; abertas: number }[]; dias?: number }) {
  if (!itens.length) {
    return (
      <div className="flex min-h-0 flex-1 items-center">
        <p className="text-slate-400" style={{ fontSize: fs(2, 0.9, 1.4) }}>
          Sem série ainda: a primeira coleta grava o primeiro ponto.
        </p>
      </div>
    )
  }
  const ultima = itens[itens.length - 1].abertas
  const primeira = itens[0].abertas
  const delta = ultima - primeira
  const cor = delta > 0 ? VERMELHO : delta < 0 ? VERDE : '#94a3b8'
  const n = dias ?? itens.length
  const curto = n < 5

  if (itens.length === 1) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-center gap-[0.6vh]">
        <div className="flex items-baseline gap-3">
          <span
            className="font-extrabold leading-none tabular-nums"
            style={{ fontSize: fs(7, 2.2, 4.6) }}
          >
            {ultima}
          </span>
          <span className="font-semibold text-slate-400" style={{ fontSize: fs(2.1, 0.9, 1.5) }}>
            em aberto em {itens[0].data}
          </span>
        </div>
        <p className="text-slate-500" style={{ fontSize: fs(1.9, 0.85, 1.3) }}>
          Histórico curto: 1 dia. A linha aparece na segunda coleta.
        </p>
      </div>
    )
  }

  const teto = Math.max(...itens.map((i) => i.abertas))
  const piso = Math.min(...itens.map((i) => i.abertas))
  const folga = Math.max(1, teto - piso)
  const pontos = itens
    .map((i, idx) => {
      const x = itens.length === 1 ? 50 : (idx / (itens.length - 1)) * 100
      const y = 92 - ((i.abertas - piso) / folga) * 78
      return `${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-[0.4vh] overflow-hidden">
      <div className="flex shrink-0 items-baseline gap-3">
        <span
          className="font-extrabold leading-none tabular-nums"
          style={{ fontSize: fs(5.4, 1.7, 3.6) }}
        >
          {ultima}
        </span>
        <span className="truncate font-semibold" style={{ fontSize: fs(2, 0.85, 1.5), color: cor }}>
          {delta === 0 ? 'estável' : delta > 0 ? `+${delta} no período` : `${delta} no período`}
        </span>
        {curto ? (
          <span
            className="ml-auto shrink-0 rounded-md bg-slate-800 px-2 font-semibold uppercase text-slate-300"
            style={{ fontSize: fs(1.6, 0.68, 1.1), letterSpacing: '0.04em' }}
            title="Poucos dias coletados: a linha existe, mas ainda não é tendência"
          >
            histórico curto: {n} {n === 1 ? 'dia' : 'dias'}
          </span>
        ) : null}
      </div>
      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line x1="0" y1="92" x2="100" y2="92" stroke="#334155" strokeWidth="1" />
          <polyline points={`0,92 ${pontos} 100,92`} fill="rgba(56,189,248,0.10)" stroke="none" />
          <polyline
            points={pontos}
            fill="none"
            stroke={AZUL}
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      {/* DATAS DA SÉRIE (relato 16/12): `justify-between` com `truncate`
          sobrepunha as datas quando a coleta passava de 4 pontos. Grade de
          colunas iguais (uma por ponto), fonte que desce com a quantidade e
          `title` com a data inteira.
          INTERVALO CALCULADO (relato 16/12, 2ª rodada): quando a coleta tem
          muitos pontos, uma coluna por data vira colisão de texto — o passo
          salta `de` em `de` rótulos (sempre incluindo o último) e a coluna
          pulada fica vazia, preservando o alinhamento com o ponto do gráfico. */}
      <div
        className="grid w-full shrink-0"
        style={{ gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))` }}
      >
        {(() => {
          const passo = Math.max(1, Math.ceil(itens.length / 8))
          return itens.map((i, idx) => {
            const exibe = idx % passo === 0 || idx === itens.length - 1
            return (
              <span
                key={`${i.data}-${idx}`}
                title={i.data}
                className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-center tabular-nums text-slate-500"
                style={{ fontSize: itens.length > 6 ? fs(1.2, 0.5, 0.86) : fs(1.5, 0.6, 1.05) }}
              >
                {exibe ? i.data : ''}
              </span>
            )
          })
        })()}
      </div>
    </div>
  )
}

/* ==========================================================================
 * TEMPLATES DE VISUAL (26/11/2026)
 *
 * Todo slide desenha o que o servidor já calculou: contagem, corte e máscara de
 * título acontecem lá. Aqui só se escolhe o desenho — dois slides do MESMO
 * projeto não podem discordar de número.
 *
 * Regras de layout que valem para todos (medidas com scripts/medir_tv.py):
 *  - o corpo é flex-1 min-h-0 e cada linha é flex-1 min-h-0 overflow-hidden,
 *    então a lista distribui a altura em vez de empurrar a página. Nunca
 *    rolar: scrollHeight tem que ser igual a innerHeight;
 *  - nada de justify-center em conteúdo variável (foi o que estourou o card na
 *    v0.0.41);
 *  - tipografia em vh com teto em rem: em tela larga e baixa, vw estoura;
 *  - o que passa do teto aparece como contador (+N), nunca como silêncio.
 * ========================================================================== */

const AZUL = '#38bdf8'
const CINZA_SEM_PRAZO = '#64748b'

/* LARGURAS DE COLUNA DO GANTT — declaradas aqui porque FALTAVAM (26/11/2026).
   `G_ID`, `G_DESC`, `G_FIM` e `fsMini` eram usadas no JSX e nunca existiram:
   cada uma derrubava o slide com ReferenceError e a TV ficava branca. Uma
   variável ausente só aparece na hora de renderizar, então passou pelo build,
   pelo type-check e pelos testes — e só o navegador de verdade pegou.
   Largura fixa para ID e término; o miolo (descrição + barra) fica com o resto. */
const G_ID = '4.2vw'
const G_DESC = '26vw'
const G_FIM = '6vw'
const fsMini = '1.05rem'

/* COR DA BARRA DO GANTT — a função existia só como CHAMADA (26/11/2026).
   `corBarra(it)` era usada em dois lugares e nunca foi declarada, então o
   componente inteiro explodia com "ReferenceError: corBarra is not defined".
   Como o erro acontece na renderização do slide, o React derrubava a árvore
   toda e a TV ficava BRANCA — o print mostrando só o selo do Skip é isso.
   Quem olha a parede não vê erro: vê uma tela em branco.
   Regra: vencida = vermelho; com prazo no futuro = azul; sem prazo = cinza
   (nunca vermelho — sem prazo não é atraso). */
function corBarra(it: { vencida?: boolean; sem_prazo?: boolean }): string {
  if (it.sem_prazo) return CINZA_SEM_PRAZO
  return it.vencida ? VERMELHO : AZUL
}
const VIOLETA = '#7c3aed'

/* Legenda do recorte: explica o teto SEM esconder o total. "18 de 667" é a
   informação — sem ela a parede mentiria que o projeto tem 18 tarefas. */
function Legenda({ esquerda, direita }: { esquerda: string; direita?: string }) {
  return (
    <div className="flex min-w-0 shrink-0 items-baseline justify-between gap-[1vw]">
      <span
        className="min-w-0 truncate font-medium text-slate-400"
        style={{ fontSize: fs(1.85, 0.8, 1.3) }}
      >
        {esquerda}
      </span>
      {direita ? (
        <span
          className="shrink-0 font-semibold tabular-nums text-slate-300"
          style={{ fontSize: fs(1.85, 0.8, 1.3) }}
        >
          {direita}
        </span>
      ) : null}
    </div>
  )
}

/* EIXO DE DATAS DO GANTT (26/11/2026)
   Desenha a régua temporal acima das barras: meses em cima, dias embaixo.
   As posições são calculadas a partir de `janela_de`/`janela_ate` — a MESMA
   janela que o servidor usa para posicionar as barras — então o rótulo cai
   debaixo do trecho certo. Marca de 5 em 5 dias: 1, 5, 10, 15, 20, 25, que é
   o suficiente para ler sem virar textura numa parede. */
const MESES_CURTOS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
]

/* EIXO DE DATAS — corrigido em 27/11/2026 a pedido do Glaucio.
 *
 * Defeito que estava na parede: as marcas de dia eram MÚLTIPLOS DE 5 DIAS
 * contados desde 1970 (Math.ceil(de/passo)*passo). Isso produz 2, 7, 12, 17,
 * 22, 27 em abril — números que não significam nada no calendário — e, pior,
 * o 27 de abril vinha seguido do 2 de maio sem nada marcando a virada do mês.
 * Quem olhava não sabia a que dia correspondia cada trecho da barra.
 *
 * Agora: as marcas são os DIAS REAIS do mês (1, 5, 10, 15, 20, 25), cada uma
 * ancorada no seu próprio dia, e a virada de mês ganha uma linha vertical mais
 * clara que atravessa a régua. O mês é escrito na linha de cima, na posição
 * exata do dia 1.
 *
 * Só entra marca que caiba: com a janela curta, o passo sobe para não virar
 * uma sopa de números sobrepostos.
 */
function EixoDeDatas({ de, ate }: { de: number; ate: number }) {
  if (!de || !ate || ate <= de) return null
  const janela = ate - de
  const dia = 86400000

  /* Âncora: primeiro dia do mês de `de`, à meia-noite UTC. */
  const inicio = new Date(de)
  let cursor = Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth(), 1)

  const dias: { pos: number; dia: number; mes: number; primeiroDoMes: boolean }[] = []
  const meses: { pos: number; nome: string }[] = []
  const viradas: { pos: number; nome: string }[] = []

  /* Percorre dia a dia do começo da janela até o fim. O limite de 400 dias
   * evita laço infinito se vier uma janela absurda (ex.: 1970..2100). */
  for (let i = 0; i < 400 && cursor <= ate; i++) {
    const d = new Date(cursor)
    const primeiroDoMes = d.getUTCDate() === 1

    if (primeiroDoMes) {
      const pos = ((cursor - de) / janela) * 100
      const nome = MESES_CURTOS[d.getUTCMonth()] + '/' + String(d.getUTCFullYear()).slice(2)
      meses.push({ pos, nome })
      if (cursor > de) viradas.push({ pos, nome })
    }

    /* Marca os dias 1, 5, 10, 15, 20, 25 — o dia 1 coincide com a virada de
     * mês e ganha o nome do mês na linha de cima. */
    const diaDoMes = d.getUTCDate()
    if (diaDoMes === 1 || diaDoMes % 5 === 0) {
      if (cursor >= de) {
        dias.push({
          pos: ((cursor - de) / janela) * 100,
          dia: diaDoMes,
          mes: d.getUTCMonth(),
          primeiroDoMes,
        })
      }
    }
    cursor += dia
  }

  /* DENSIDADE DA RÉGUA — depende do tamanho da janela, não de um número fixo.
   * Numa janela de 1 ano cada dia ocupa ~0,17% da largura: qualquer número
   * escrito ali vira sopa. Foi o que aconteceu na primeira versão desta
   * correção — a parede mostrou "11111111111" (só o dia 1 de cada mês, um por
   * mês), que informa menos que o defeito anterior.
   *
   * Regra: só escreve número de dia se houver espaço real entre dois deles
   * (>= 4% da largura). Sem espaço, a régua mostra só as marcas de mês na
   * linha de cima e os traços de virada embaixo — que é o que dá para ler de
   * longe. */
  /* Duas regras, nesta ordem — e a segunda é a que importa quando os números
   * ficariam lado a lado sem folga:
   *  1. entre duas marcas tem de haver espaço para o número (>= 4%);
   *  2. se DUAS marcas consecutivas caírem a menos de 2,2% uma da outra, a
   *     primeira sai. O "11530153015301" que apareceu na parede em 27/11/2026
   *     era exatamente isto: o dia 1 e o dia 5 de um mês com 30 dias ficam a
   *     ~1% um do outro e os dois eram escritos, colados. */
  const passoMinimo = 4
  const passoColado = 2.2
  const espacadas: typeof dias = []
  dias.forEach((m) => {
    const ultimo = espacadas[espacadas.length - 1]
    if (!ultimo) {
      espacadas.push(m)
      return
    }
    const distancia = m.pos - ultimo.pos
    if (distancia < passoColado) return // colado no anterior: descarta
    if (distancia >= passoMinimo) {
      espacadas.push(m)
      return
    }
    // entre 2,2% e 4%: só entra se for virada de mês (o dia 1 escrito)
    if (m.primeiroDoMes && distancia >= passoColado) espacadas.push(m)
  })

  return (
    <div className="flex shrink-0 flex-col" style={{ marginLeft: '30%', paddingRight: '6vw' }}>
      {/* linha 1: meses */}
      <div className="relative w-full" style={{ height: '1.9vh' }}>
        {meses.map((m) => (
          <span
            key={`mes-${m.pos}-${m.nome}`}
            className="absolute whitespace-nowrap font-bold uppercase text-slate-400"
            style={{
              left: `${m.pos}%`,
              fontSize: fs(1.5, 0.6, 1),
              letterSpacing: '0.06em',
              transform: 'translateX(-2px)',
            }}
          >
            {m.nome}
          </span>
        ))}
      </div>
      {/* linha 2: dias do mês + separador na virada */}
      <div className="relative w-full" style={{ height: '1.8vh', borderLeft: '1px solid #475569' }}>
        <div className="absolute inset-x-0 bottom-0" style={{ borderTop: '1px solid #475569' }} />
        {/* SEPARADOR DE MÊS (pedido do Glaucio, 27/11/2026): faixa de fundo
            alternada por mês + linha vertical clara na virada. Numa janela de um
            ano o olho não acha onde outubro termina e novembro começa sem isso. */}
        {meses.map((m, i) => {
          const fim = i + 1 < meses.length ? meses[i + 1].pos : 100
          return i % 2 === 1 ? (
            <span
              key={`fx-${m.pos}`}
              className="absolute top-0 bottom-0"
              style={{
                left: `${m.pos}%`,
                width: `${Math.max(0, fim - m.pos)}%`,
                backgroundColor: 'rgba(148,163,184,0.12)',
              }}
            />
          ) : null
        })}
        {viradas.map((v) => (
          <span
            key={`v-${v.pos}-${v.nome}`}
            className="absolute top-0 bottom-0"
            style={{ left: `${v.pos}%`, width: '1px', backgroundColor: '#94a3b8' }}
          />
        ))}
        {espacadas.map((m) => (
          <span
            key={`d-${m.pos}-${m.dia}-${m.mes}`}
            className={`absolute bottom-0 tabular-nums ${
              m.primeiroDoMes ? 'font-bold text-slate-300' : 'font-semibold text-slate-500'
            }`}
            style={{
              left: `${m.pos}%`,
              fontSize: fs(1.3, 0.54, 0.92),
              transform: 'translateX(-50%)',
            }}
          >
            {m.dia}
          </span>
        ))}
      </div>
    </div>
  )
}

function GanttSlide({ dados }: { dados: Agregados }) {
  /* fsTitulo DESTE componente. Ele existia só no KanbanSlide (linha ~1614),
     e o Gantt o usava fora de escopo — quinto ReferenceError seguido, mesma
     família: variável usada sem existir no lugar onde o slide renderiza. */
  const fsTitulo = fs(1.5, 0.62, 1.02)
  const g = dados.gantt
  if (!g) return <SemPayload nome="Gantt" />
  if (!g.itens.length) {
    return (
      <VazioDoTemplate
        titulo="Nenhuma tarefa em aberto com prazo"
        texto={
          g.sem_prazo > 0
            ? `${g.sem_prazo} tarefa(s) em aberto sem prazo definido — sem prazo não há barra para desenhar.`
            : 'As tarefas deste projeto estão fechadas ou não têm prazo.'
        }
      />
    )
  }
  /* JANELA ÚNICA: a régua e as barras têm de usar o MESMO `de`/`ate`. Antes o
   * eixo recebia `g.janela_de` (que pode vir null) e as barras usavam um
   * fallback calculado — com janela nula a régua simplesmente não desenhava e
   * o eixo ficava só com o mês. Agora um valor só, calculado aqui e passado
   * adiante. */
  const de = g.janela_de ?? Math.min(...g.itens.map((i) => i.inicio_ms))
  const ate = g.janela_ate ?? Math.max(...g.itens.map((i) => i.fim_ms))
  const janela = Math.max(1, ate - de)
  const posHoje = ((Date.now() - de) / janela) * 100
  return (
    <>
      <Legenda
        esquerda={`${g.itens.length} de ${g.com_prazo} com prazo · da criação ao prazo`}
        direita={
          g.restantes > 0
            ? `+${g.restantes} fora da tela${g.sem_prazo > 0 ? ` · ${g.sem_prazo} sem prazo` : ''}`
            : g.sem_prazo > 0
              ? `${g.sem_prazo} sem prazo`
              : ''
        }
      />
      {/* EIXO DE DATAS — pedido do Glaucio (26/11/2026): a parede mostrava as
          barras e a linha do "hoje", mas ninguém sabia a que dia cada trecho
          correspondia. Agora há uma régua fixa acima da lista: meses na linha
          de cima e o dia 1/5/10/15/20/25 na de baixo, nas MESMAS proporções da
          janela das barras (inicio_ms..fim_ms), então o rótulo cai exatamente
          debaixo da posição que representa. */}
      <EixoDeDatas de={de} ate={ate} />
      <Rolagem className="flex-1" versao={g.itens.length + g.restantes} gap="0.25vh">
        {g.itens.map((it) => {
          const largura = Math.max(0.6, ((it.fim_ms - it.inicio_ms) / janela) * 100)
          const esquerda = Math.max(
            0,
            Math.min(100 - largura, ((it.inicio_ms - de) / janela) * 100),
          )
          return (
            <div
              key={it.id}
              className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
              style={{ gap: '0.7vw' }}
            >
              <span
                className="min-w-0 shrink-0 truncate text-slate-300"
                style={{ width: '30%', fontSize: fs(1.55, 0.66, 1.1) }}
                title={`#${it.id} ${it.titulo}`}
              >
                <span className="font-mono text-slate-500">#{it.id}</span>{' '}
                {it.titulo ? (
                  it.titulo
                ) : (
                  <span className="italic text-slate-500">sem descrição</span>
                )}
              </span>
              <span
                className="relative h-full min-h-0 min-w-0 flex-1 overflow-hidden rounded bg-slate-800/50"
                style={{ minHeight: '1.5vh' }}
              >
                <span
                  className="absolute top-0 h-full rounded"
                  style={{
                    left: `${esquerda}%`,
                    width: `${largura}%`,
                    backgroundColor: corBarra(it),
                    opacity: 0.9,
                  }}
                />
                {posHoje > 0 && posHoje < 100 ? (
                  <span
                    className="absolute top-0 h-full"
                    style={{ left: `${posHoje}%`, width: '1px', backgroundColor: AMBAR }}
                  />
                ) : null}
              </span>
              <span
                className="shrink-0 truncate text-right font-semibold tabular-nums"
                style={{
                  width: G_FIM,
                  fontSize: fsMini,
                  color: corBarra(it) === AZUL ? '#94a3b8' : corBarra(it),
                }}
              >
                {it.vencida && it.atraso_dias !== null ? `${it.atraso_dias}d` : it.fim}
              </span>
            </div>
          )
        })}
        {/* SEM PRAZO no fim, cinza TRACEJADA: antes estas tarefas não apareciam
            no gantt — esconder 24 de 151 era mentir sobre o tamanho da fila —
            e, quando apareciam em outro lugar, saíam vermelhas sem ter vencido. */}
        {(g.sem_prazo_itens || []).map((it) => (
          <div
            key={`sp-${it.id}`}
            className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
            style={{ gap: '0.55vw' }}
          >
            <span
              className="shrink-0 truncate font-mono text-slate-600"
              style={{ width: G_ID, fontSize: fsMini }}
            >
              #{it.id}
            </span>
            <span className="min-w-0 shrink-0 text-slate-400" style={{ width: G_DESC }}>
              <TituloTarefa it={it} tamanho={fsTitulo} />
            </span>
            <span className="flex min-h-0 min-w-0 flex-1 items-center">
              <span className="w-full" style={{ borderTop: '2px dashed #475569', height: 0 }} />
            </span>
            <span
              className="shrink-0 truncate text-right font-semibold uppercase text-slate-500"
              style={{ width: G_FIM, fontSize: fsMini, letterSpacing: '0.05em' }}
            >
              sem prazo
            </span>
          </div>
        ))}
      </Rolagem>
      {/* LEGENDA DE COR: cor com significado fixo precisa do nome ao lado. A
          faixa de aging é neutra de propósito; esta não é. */}{' '}
      <div
        className="flex shrink-0 flex-wrap items-center gap-[1.1vw] pt-[0.2vh] text-slate-400"
        style={{ fontSize: fsMini }}
      >
        <span className="flex items-center gap-[0.3vw]">
          <span
            className="inline-block rounded"
            style={{ width: '1.4vw', height: '0.8vh', backgroundColor: VERMELHO }}
          />
          prazo vencido
        </span>
        <span className="flex items-center gap-[0.3vw]">
          <span
            className="inline-block rounded"
            style={{ width: '1.4vw', height: '0.8vh', backgroundColor: AMBAR }}
          />
          vence hoje
        </span>
        <span className="flex items-center gap-[0.3vw]">
          <span
            className="inline-block rounded"
            style={{ width: '1.4vw', height: '0.8vh', backgroundColor: AZUL }}
          />
          ainda no prazo
        </span>
        <span className="flex items-center gap-[0.3vw]">
          <span
            className="inline-block"
            style={{ width: '1.4vw', borderTop: '2px dashed #475569' }}
          />
          sem prazo no Bitrix
        </span>
      </div>
    </>
  )
}
const CORES_TOM: Record<string, string> = {
  vermelho: VERMELHO,
  ambar: AMBAR,
  azul: AZUL,
  verde: VERDE,
  cinza: '#64748b',
  neutro: '#94a3b8',
}
function corDoTom(tom?: string): string {
  return CORES_TOM[tom || ''] || '#94a3b8'
}

/* Linha de item do kanban: UM formato para todas as colunas (ID + descrição +
   rodapé). Antes a coluna Concluída mostrava só o ID porque a linha não tinha
   o campo; agora o rodapé troca de assunto conforme a coluna — prazo em aberto,
   data de fechamento em Concluída. */
/* TÍTULO DA TAREFA NA PAREDE — mascarado, e a função NÃO EXISTIA (26/11/2026).
   `TituloTarefa` era usada no gantt e no kanban e nunca foi declarada: cada
   slide que tentava desenhá-la derrubava a TV inteira para branco. Esta é a
   peça de LGPD do modo TV, então além de faltar ela é a que mais importa.

   Regra: a TV nunca mostra o título cru. O servidor já manda mascarado quando
   o painel não é tela privada, mas esta tela mascara de novo — defesa em
   profundidade, porque um dia o campo pode voltar inteiro e ninguém notaria.
   Sem descrição útil: "sem descrição" em itálico, que é informação honesta na
   parede (não é o mesmo que tarefa sem assunto). */
function TituloTarefa({ it, tamanho }: { it: { id: number; titulo: string }; tamanho: string }) {
  const bruto = String(it.titulo || '')
    .replace(/\bPAC(IENTE)?\b/gi, '•')
    .replace(/\s+/g, ' ')
    .trim()
  // 28 caracteres: cabe na coluna e não carrega nome próprio inteiro
  const curto = bruto.length > 28 ? bruto.slice(0, 27).trimEnd() + '…' : bruto
  if (!curto || curto.replace(/[^\p{L}\p{N}]/gu, '').length < 3) {
    return (
      <span className="italic text-slate-500" style={{ fontSize: tamanho }}>
        sem descrição
      </span>
    )
  }
  return (
    <span className="truncate text-slate-200" style={{ fontSize: tamanho }} title={`#${it.id}`}>
      {curto}
    </span>
  )
}

/* LINHA DO KANBAN — ID e título em LINHAS SEPARADAS (tarefa da DONA,
   26/11/2026). O defeito: o ID era um `span` mono DENTRO do mesmo `span
   truncate` do título; com a coluna estreita, o espaço era consumido pelo ID e
   o título — que o servidor manda em 100% dos itens (ATRASADOS 89/89) — saía
   cortado a cada caractere, parecendo que não veio. Agora:
     linha 1: #ID em cinza pequeno (mono)
     linha 2: título em largura cheia, até 2 linhas (line-clamp-2)
   Título vazio depois da máscara → "sem descrição" em itálico. */
function ItemDoKanban({ it, tamanho }: { it: ItemTarefa; tamanho: string }) {
  const rodape = [
    it.resp,
    it.fechado ? `fechada ${it.fechado}` : it.prazo ? `prazo ${it.prazo}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const bruto = String(it.titulo || '').trim()
  return (
    <div
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-md bg-slate-800/70"
      style={{ padding: '0.25vh 0.4vw', gap: '0.1vh' }}
    >
      <span
        className="shrink-0 font-mono leading-none text-slate-500"
        style={{ fontSize: fs(1.1, 0.46, 0.8) }}
      >
        #{it.id}
      </span>
      <span
        className="min-w-0 font-semibold leading-[1.15] text-slate-50"
        style={{
          fontSize: tamanho,
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          wordBreak: 'break-word',
        }}
        title={bruto || 'sem descrição'}
      >
        {bruto || <span className="italic text-slate-500">sem descrição</span>}
      </span>
      <span className="min-w-0 truncate text-slate-500" style={{ fontSize: fs(1.1, 0.48, 0.82) }}>
        {rodape || '—'}
      </span>
    </div>
  )
}

/* NOME DA FILA: aceita `rotulo` ou `titulo` e NUNCA devolve vazio. O servidor
   mandou `titulo` por meses e a tela lia `rotulo`, então as colunas apareciam
   sem nome — o usuário olhava os números e não sabia de que fila se tratava.
   Se um dia vier sem nenhum dos dois, mostra a chave em vez de uma coluna nua. */
function rotuloDaColuna(col: { chave: string; rotulo?: string; titulo?: string }): string {
  const nome = (col.rotulo || col.titulo || '').trim()
  return nome || col.chave.replace(/_/g, ' ').toUpperCase()
}

function KanbanSlide({ dados }: { dados: Agregados }) {
  const k = dados.kanban
  if (!k) return <SemPayload nome="Kanban" />
  const porPrazo = dados.template === 'kanban_prazo'
  const fsTitulo = fs(1.42, 0.6, 0.98)
  return (
    <>
      <Legenda
        esquerda={
          porPrazo
            ? 'Cada coluna é o prazo da tarefa · vermelho é o que já venceu'
            : 'Cada coluna é a situação da tarefa · a última conta o que fechou em 7 dias'
        }
        direita={
          porPrazo
            ? k.sem_prazo
              ? `${k.sem_prazo} sem prazo · ${k.total} em aberto`
              : `${k.total} em aberto`
            : k.outros_status
              ? `${k.total} em aberto · ${k.outros_status} fora das colunas`
              : `${k.total} em aberto`
        }
      />
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden" style={{ gap: '0.45vw' }}>
        {(k.colunas || []).map((col) => {
          /* A COR DO CABEÇALHO VEM DO SERVIDOR (tom): vermelho de "Pendentes e
             atrasados" e azul de "Em andamento" são regra de produto, não
             gosto de tela. Sem `tom` (payload antigo), cai no cinza. */
          const tom = corDoTom(col.tom)
          return (
            <section
              key={col.chave}
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-slate-900/60"
              style={{ borderColor: tom, padding: '0.55vh 0.4vw' }}
            >
              <div className="flex min-w-0 shrink-0 items-baseline justify-between gap-[0.25vw]">
                {/* rótulo SEM truncate: informação não pode virar "Pendentes
                    no…"; ele quebra em duas linhas em vez de sumir.
                    ACEITA rotulo OU titulo: o servidor mandava `titulo` e a
                    tela só lia `rotulo`, então a parede mostrava a fila sem
                    nome (corrigido 27/11/2026). */}
                <span
                  className="min-w-0 font-bold uppercase leading-[1.05]"
                  style={{
                    fontSize: fs(1.42, 0.6, 0.98),
                    letterSpacing: '0.03em',
                    color: tom,
                    wordBreak: 'break-word',
                  }}
                  title={col.nota ? `${rotuloDaColuna(col)} — ${col.nota}` : rotuloDaColuna(col)}
                >
                  {rotuloDaColuna(col)}
                </span>
                <span
                  className="shrink-0 font-extrabold leading-none tabular-nums"
                  style={{ fontSize: fs(2.9, 1.05, 2), color: tom }}
                >
                  {col.total}
                </span>
              </div>
              {/* NOTA DA FILA (27/11/2026): uma linha dizendo o critério da
                  coluna. Só aparece quando sobra altura — a fila de cards tem
                  prioridade, e a nota é a segunda informação, não a primeira. */}
              {col.nota ? (
                <span
                  className="mt-[0.1vh] block shrink-0 truncate italic text-slate-500"
                  style={{ fontSize: fs(1.15, 0.5, 0.8) }}
                  title={col.nota}
                >
                  {col.nota}
                </span>
              ) : null}
              <Rolagem className="mt-[0.35vh] flex-1" versao={col.total} gap="0.22vh">
                {col.itens.length === 0 ? (
                  <span
                    className="min-w-0 truncate text-slate-600"
                    style={{ fontSize: fs(1.6, 0.68, 1.1) }}
                  >
                    {col.nota ? 'nada no período' : 'nada aqui'}
                  </span>
                ) : (
                  col.itens.map((it) => (
                    <ItemDoKanban
                      key={`${col.chave}-${it.id}`}
                      it={it}
                      tamanho={fs(1.5, 0.62, 1)}
                    />
                  ))
                )}
                {col.restantes > 0 ? (
                  <span
                    className="min-w-0 shrink-0 truncate font-semibold text-slate-400"
                    style={{ fontSize: fs(1.4, 0.6, 1) }}
                  >
                    +{col.restantes} nesta coluna
                  </span>
                ) : null}
              </Rolagem>
      <div className="flex min-w-0 shrink-0 items-center justify-between">
        <span className="flex min-w-0 items-center gap-2">
=======
            </section>
      <div className="flex min-w-0 shrink-0 items-center justify-between">
        <span className="flex min-w-0 items-center gap-2">
          )
        })}
      </div>
    </>
  )
}

/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()
  return (
    <div
      key={`${it.id}-${i}`}
      className="flex min-w-0 shrink-0 items-center border-b border-slate-800/70"
      style={{ gap: '0.45vw', paddingTop: '0.44vh', paddingBottom: '0.44vh' }}
    >
      <span
        className="shrink-0 text-right font-bold tabular-nums"
        style={{ width: '1.7em', fontSize: fs(1.5, 0.62, 1.02), color: tom }}
      >
        {i + 1}
      </span>
      <span
        className="min-w-0 flex-1 truncate"
        style={{ fontSize: fs(1.55, 0.66, 1.08) }}
        title={`#${it.id} ${titulo || 'sem descrição'}`}
      >
        <span className="font-mono text-slate-500">#{it.id}</span>{' '}
        {titulo ? (
          <span className="text-slate-200">{titulo}</span>
        ) : (
          <span className="italic text-slate-500">sem descrição</span>
        )}
      </span>
      <span
        className="shrink-0 truncate text-slate-500"
        style={{ width: '22%', fontSize: fs(1.4, 0.58, 0.98) }}
        title={it.resp}
      >
        {it.resp}
      </span>
      <span
        className="shrink-0 text-right font-semibold tabular-nums"
        style={{
          width: '5.4em',
          fontSize: fs(1.4, 0.58, 0.98),
          color: atraso ? VERMELHO : '#64748b',
        }}
      >
        {it.prazo ? `prazo ${it.prazo}` : 'sem prazo'}
      </span>
    </div>
  )
}

function ListaSlide({ dados }: { dados: Agregados }) {
  const l = dados.lista
  if (!l) return <SemPayload nome="Lista" />
  if (!l.itens.length) {
    return (
      <VazioDoTemplate
        titulo="Nenhuma tarefa em aberto"
        texto="A coleta rodou e este projeto não tem fila agora."
      />
    )
  }
  /* O servidor manda as FILAS em `filas` (não `colunas`), e cada fila pode vir
   * SEM `itens` — a lista é montada por fila no payload, e uma fila vazia sai
   * sem o campo. Callar `.map` em `undefined` derrubava o slide inteiro (era a
   * página em branco de 27/11/2026). Todo item é normalizado aqui: `itens`
   * sempre array. */
  const filasRecebidas = (l.filas && l.filas.length ? l.filas : l.colunas) || []
  const colunas: ColunaLista[] = (
    filasRecebidas.length
      ? filasRecebidas.map((c) => ({ ...c, itens: Array.isArray(c.itens) ? c.itens : [] }))
      : [
          {
            chave: 'todas',
            rotulo: 'Todas',
            total: l.total,
            itens: Array.isArray(l.itens) ? l.itens : [],
          },
        ]
  ).filter((c) => c.total > 0)
  const tomDe = (chave: string) =>
    chave === 'atrasados'
      ? VERMELHO
      : chave === 'proximos'
        ? AMBAR
        : chave === 'sem_prazo'
          ? '#94a3b8'
          : VERDE
  return (
    <>
      <Legenda
        esquerda="Todas as tarefas em aberto · filas por prazo · rolagem automática"
        direita={
          l.restantes > 0
            ? `${l.itens.length} de ${l.total} · +${l.restantes} não listadas`
            : `${l.total} em aberto`
        }
      />
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden" style={{ gap: '0.7vw' }}>
        {colunas.map((col) => {
          const tom = tomDe(col.chave)
          const itensDaFila = Array.isArray(col.itens) ? col.itens : []
          return (
            <section
              key={col.chave}
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-slate-900/60"
              style={{ borderColor: tom, padding: '0.7vh 0.55vw' }}
            >
              <div className="flex min-w-0 shrink-0 items-baseline justify-between gap-[0.4vw]">
                <span
                  className="min-w-0 truncate font-bold uppercase"
                  style={{ fontSize: fs(1.65, 0.7, 1.15), letterSpacing: '0.04em', color: tom }}
                  title={col.nota ? `${rotuloDaColuna(col)} — ${col.nota}` : rotuloDaColuna(col)}
                >
                  {rotuloDaColuna(col)}
                </span>
                <span
                  className="shrink-0 font-extrabold leading-none tabular-nums"
                  style={{ fontSize: fs(3.1, 1.1, 2.1), color: tom }}
                >
                  {col.total}
                </span>
              </div>
              {/* a rolagem é por coluna: cada fila sobe no seu ritmo, e uma fila
                  curta não fica parada esperando a longa */}
              <Rolagem
                className="mt-[0.35vh] flex-1"
                versao={col.total + dados.total_recorte}
                passoPx={undefined}
              >
                {itensDaFila.map((it, i) => itemLista(it, i, tom))}
              </Rolagem>
              {itensDaFila.length < col.total ? (
                <span
                  className="min-w-0 shrink-0 truncate font-semibold text-slate-400"
                  style={{ fontSize: fs(1.35, 0.6, 0.95) }}
                >
                  +{col.total - col.itens.length} nesta fila
                </span>
              ) : null}
            </section>
          )
        })}
      </div>
    </>
  )
}

function SemPayload({ nome }: { nome: string }) {
  return (
    <VazioDoTemplate
      titulo={`O slide de ${nome} não veio nesta leitura`}
      texto="A TV tenta de novo em instantes e mantém os outros slides no rodízio."
    />
  )
}

function GraficoSlide({ dados }: { dados: Agregados }) {
  const g = dados.grafico
  if (!g) return <SemPayload nome="Status e carga" />
  const totalS = (g.status || []).reduce((s, x) => s + x.total, 0) || 1

  const R = 60
  const C = 2 * Math.PI * R
  let acumulado = 0
  const cores = ['#38bdf8', '#f59e0b', '#22c55e', '#7c3aed', '#ef4444', '#14b8a6', '#94a3b8']
  const b = g.barras
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-[0.9vh]">
      {/* TRÊS GRÁFICOS DE BARRAS (tarefa da DONA, 26/11/2026). Altura em vh e
          não em %: foi percentual de altura em pai automático que deixou o
          gráfico de área em branco na visão principal. Aqui a barra é
          proporção de FLEX (flex-grow), que não depende de o pai ter altura
          definida — se o card encolher, a barra encolhe junto. */}
      {/* 17vh = metade dos 32vh de antes. O espaço liberado vai para o card
          ATRIBUÍDO x RESOLVIDO (BRIEF C, 26/11/2026), que precisa de 7 linhas
          de duas barras e não cabia na altura antiga. O aviso "sem este dado
          no Bitrix" continua, só menor. */}
      <Linha className="shrink-0" style={{ height: '17vh' }}>
        <Caixa titulo="Criadas por dia · 14 dias">
          <BarrasDia
            itens={(b?.criadas || []).map((d) => ({ dia: d.dia, valor: d.total }))}
            cor={AZUL}
            total={b?.criadas_total ?? 0}
            vazio="Nenhuma tarefa criada nos últimos 14 dias."
          />
        </Caixa>
        <Caixa titulo="Movimentadas por dia · 14 dias">
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-[0.5vh]">
            <span className="font-semibold text-slate-300" style={{ fontSize: fs(2, 0.85, 1.4) }}>
              Sem este dado no Bitrix
            </span>
            <span className="text-slate-500" style={{ fontSize: fs(1.7, 0.72, 1.15) }}>
              {b?.movimentadas_nota ||
                'O Bitrix não envia a data da última interação, então este gráfico seria uma linha reta no zero.'}
            </span>
          </div>
        </Caixa>
        <Caixa titulo={`Evolução do mês · ${b?.mes_rotulo || 'mês corrente'}`}>
          <BarrasMes itens={b?.mes || []} />
        </Caixa>
      </Linha>
      <Linha className="min-h-0 flex-1">
        <Caixa titulo="Status do Bitrix">
          {!g.status.length ? (
            <span className="text-slate-400" style={{ fontSize: fs(1.9, 0.82, 1.3) }}>
              Nenhuma tarefa em aberto.
            </span>
          ) : (
            <div
              className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
              style={{ gap: '1vw' }}
            >
              {/* donut desenhado à mão: a parede precisa de proporção, não de
                tooltip — e biblioteca de gráfico em /tv já estourou card */}
              <svg viewBox="0 0 160 160" className="h-full shrink-0" style={{ minWidth: '16vh' }}>
                <circle cx="80" cy="80" r={R} fill="none" stroke="#1e293b" strokeWidth="26" />
                {g.status.map((s, i) => {
                  const frac = s.total / totalS
                  const dash = frac * C
                  const el = (
                    <circle
                      key={s.rotulo}
                      cx="80"
                      cy="80"
                      r={R}
                      fill="none"
                      stroke={cores[i % cores.length]}
                      strokeWidth="26"
                      strokeDasharray={`${dash} ${C - dash}`}
                      strokeDashoffset={-acumulado * C}
                      transform="rotate(-90 80 80)"
                    />
                  )
                  acumulado += frac
                  return el
                })}
                <text
                  x="80"
                  y="76"
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="30"
                  fontWeight="800"
                >
                  {g.total}
                </text>
                <text x="80" y="98" textAnchor="middle" fill="#94a3b8" fontSize="13">
                  em aberto
                </text>
              </svg>
              <ul className="flex min-h-0 min-w-0 flex-1 flex-col" style={{ gap: '0.5vh' }}>
                {(g.status || []).map((s, i) => (
                  <li
                    key={s.rotulo}
                    className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
                    style={{ gap: '0.5vw' }}
                  >
                    <span
                      className="shrink-0 rounded-full"
                      style={{
                        width: '1vh',
                        height: '1vh',
                        minWidth: '7px',
                        minHeight: '7px',
                        backgroundColor: cores[i % cores.length],
                      }}
                    />
                    <span
                      className="min-w-0 flex-1 truncate text-slate-300"
                      style={{ fontSize: fs(1.85, 0.8, 1.35) }}
                    >
                      {s.rotulo}
                    </span>
                    <span
                      className="shrink-0 font-bold tabular-nums text-slate-100"
                      style={{ fontSize: fs(1.85, 0.8, 1.35) }}
                    >
                      {s.total}
                    </span>
                    <span
                      className="shrink-0 text-right tabular-nums text-slate-500"
                      style={{ fontSize: fs(1.5, 0.64, 1.05), width: '3.2em' }}
                    >
                      {Math.round((s.total / totalS) * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Caixa>
        <CargaMesCard dados={g.carga_mes} mes={b?.mes_rotulo} />
      </Linha>
    </div>
  )
}

/* ATRIBUÍDO x RESOLVIDO NO MÊS (BRIEF C, 26/11/2026 — pedido do Glaucio).
   Cada pessoa com DUAS barras: a fila na mão dela hoje (azul) e o que ela
   fechou no mês corrente (verde), com o número em cima de cada barra.
   O que não é estilo, é conteúdo:
   - resolvido = 0 aparece com o zero escrito e a barra de comprimento zero:
     é exatamente o caso que interessa, esconder a barra seria esconder o dado.
   - uma escala só para as duas barras (o maior valor entre todas), senão duas
     barras do mesmo tamanho significariam números diferentes.
   - o rodapé diz se o total é da TELA ou do PROJETO: com gente fora da tela,
     151 embaixo de barras que somam 149 é mentira por omissão.
   - nenhum título de tarefa: é contagem por pessoa (LGPD). */
function CargaMesCard({ dados, mes }: { dados?: CargaMes | null; mes?: string }) {
  const rotuloMes = dados?.mes_rotulo || mes || 'mês corrente'
  const titulo = `Atribuído x resolvido · ${rotuloMes}`
  if (!dados) {
    return (
      <Caixa titulo={titulo}>
        <span className="text-slate-400" style={{ fontSize: fs(1.9, 0.82, 1.3) }}>
          Este slide ainda não trouxe o recorte por pessoa.
        </span>
      </Caixa>
    )
  }
  const P = dados.pessoas || []
  const escala = Math.max(1, ...P.map((p) => Math.max(p.atribuido, p.resolvido)))
  return (
    <Caixa titulo={titulo}>
      {!P.length ? (
        <span className="text-slate-400" style={{ fontSize: fs(1.9, 0.82, 1.3) }}>
          Nenhuma tarefa atribuída.
        </span>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div
            className="flex min-w-0 shrink-0 items-center text-slate-400"
            style={{ gap: '0.9vw', fontSize: fs(1.4, 0.6, 0.98) }}
          >
            <span className="flex items-center" style={{ gap: '0.3vw' }}>
              <span
                className="shrink-0 rounded-sm"
                style={{
                  width: '1.3vh',
                  height: '1.3vh',
                  minWidth: 8,
                  minHeight: 8,
                  backgroundColor: AZUL,
                }}
              />
              atribuído hoje
            </span>
            <span className="flex items-center" style={{ gap: '0.3vw' }}>
              <span
                className="shrink-0 rounded-sm"
                style={{
                  width: '1.3vh',
                  height: '1.3vh',
                  minWidth: 8,
                  minHeight: 8,
                  backgroundColor: VERDE,
                }}
              />
              resolvido no mês
            </span>
          </div>
          <ul className="flex min-h-0 min-w-0 flex-1 flex-col" style={{ gap: '0.5vh' }}>
            {P.map((p) => (
              <li
                key={p.nome}
                className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden"
                style={{ gap: '0.7vw' }}
              >
                <span
                  className="min-w-0 shrink-0 truncate text-slate-300"
                  title={`${p.nome} — ${p.atribuido} atribuídas hoje, ${p.resolvido} resolvidas em ${rotuloMes}`}
                  style={{ width: '25%', fontSize: fs(1.7, 0.72, 1.18) }}
                >
                  {p.nome_curto || p.nome}
                </span>
                <span
                  className="flex min-h-0 min-w-0 flex-1 flex-col justify-center"
                  style={{ gap: '0.3vh' }}
                >
                  <BarraComNumero
                    valor={p.atribuido}
                    escala={escala}
                    cor={AZUL}
                    rotulo="atribuído hoje"
                  />
                  <BarraComNumero
                    valor={p.resolvido}
                    escala={escala}
                    cor={VERDE}
                    rotulo="resolvido no mês"
                  />
                </span>
              </li>
            ))}
          </ul>
          <div
            className="flex min-w-0 shrink-0 items-end justify-between text-slate-500"
            style={{ gap: '0.6vw', fontSize: fs(1.35, 0.58, 0.96) }}
          >
            <span className="min-w-0 truncate">
              {dados.restantes > 0
                ? `+${dados.restantes} pessoa(s) · +${dados.restantes_atribuido} atribuídas · +${dados.restantes_resolvido} resolvidas`
                : 'todos aparecem acima'}
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums text-slate-400">
              {dados.total_do_projeto ? 'total do projeto' : 'total na tela'}:{' '}
              {dados.total_atribuido} atribuídas · {dados.total_resolvido} resolvidas
            </span>
          </div>
        </div>
      )}
    </Caixa>
  )
}

/* Uma barra com o número EM CIMA dela. Zero tem número escrito e barra de
   comprimento zero — nunca "barra que sumiu". */
function BarraComNumero({
  valor,
  escala,
  cor,
  rotulo,
}: {
  valor: number
  escala: number
  cor: string
  rotulo: string
}) {
  const pct = escala > 0 ? Math.max(0, Math.min(100, (valor / escala) * 100)) : 0
  return (
    <span className="flex min-w-0 flex-col justify-end" title={`${rotulo}: ${valor}`}>
      <span
        className="font-bold leading-none tabular-nums text-slate-100"
        style={{ fontSize: fs(1.5, 0.62, 1.05) }}
      >
        {valor}
      </span>
      <span
        className="mt-[0.2vh] w-full min-w-0 overflow-hidden rounded-full bg-slate-800"
        style={{ height: '0.85vh', minHeight: '7px' }}
      >
        <span
          className="block h-full rounded-full"
          style={{ width: `${pct}%`, backgroundColor: cor, minWidth: valor > 0 ? 3 : 0 }}
        />
      </span>
    </span>
  )
}

/* Barra sem biblioteca e sem percentual de altura: a coluna tem um espaço
   vazio com flex-grow do tamanho do que FALTA e a barra com flex-grow do
   valor. A proporção sai certa mesmo que o pai mude de altura. */
function BarrasDia({
  itens,
  cor,
  total,
  vazio,
}: {
  itens: { dia: string; valor: number }[]
  cor: string
  total: number
  vazio: string
}) {
  if (!itens.length) {
    return (
      <span className="text-slate-400" style={{ fontSize: fs(1.9, 0.82, 1.3) }}>
        {vazio}
      </span>
    )
  }
  const teto = Math.max(1, ...itens.map((i) => i.valor))
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-1 items-end gap-[0.25vw]">
        {itens.map((i, idx) => (
          <div
            key={`${i.dia}-${idx}`}
            className="flex h-full min-h-0 min-w-0 flex-1 flex-col justify-end"
            title={`${i.dia}: ${i.valor}`}
          >
            <div style={{ flexGrow: Math.max(0, teto - i.valor), flexShrink: 1 }} />
            <div
              className="w-full"
              style={{
                flexGrow: Math.max(i.valor, 0),
                flexBasis: i.valor > 0 ? 0 : '2px',
                minHeight: i.valor > 0 ? 2 : 0,
                backgroundColor: cor,
                borderTopLeftRadius: 3,
                borderTopRightRadius: 3,
              }}
            />
            <span
              className="w-full truncate text-center tabular-nums text-slate-300"
              style={{ fontSize: fs(1.5, 0.6, 1) }}
            >
              {i.valor}
            </span>
          </div>
        ))}
      </div>
      {/* FAIXA DE DATAS POR COLUNA (relato 16/12): antes a faixa era uma linha
          `justify-between` com só a primeira e a última data — as barras do
          meio ficavam sem dia. Grade com UMA coluna por dia (a mesma largura da
          coluna de barras), degrau de fonte quando há muitos dias, `title` com
          o dia inteiro e um passo calculado quando 14 colunas não têm espaço
          para texto em todas. O contador "N em 14 dias" vai para cima, no
          título do card, e a linha fica só com datas. */}
      <div
        className="grid w-full shrink-0"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, itens.length)}, minmax(0, 1fr))` }}
      >
        {(() => {
          const dias = itens.length
          const passo = Math.max(1, Math.ceil(dias / 7))
          return itens.map((i, idx) => {
            const exibe = idx % passo === 0 || idx === dias - 1
            return (
              <span
                key={`d-${i.dia}-${idx}`}
                title={i.dia}
                className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-center tabular-nums text-slate-500"
                style={{ fontSize: dias > 10 ? fs(1.05, 0.45, 0.78) : fs(1.2, 0.5, 0.86) }}
              >
                {exibe ? i.dia : ''}
              </span>
            )
          })
        })()}
      </div>
    </div>
  )
}

function BarrasMes({ itens }: { itens: { dia: string; abertas: number; fechadas: number }[] }) {
  if (!itens.length) {
    return (
      <span className="text-slate-400" style={{ fontSize: fs(1.9, 0.82, 1.3) }}>
        Sem movimento neste mês.
      </span>
    )
  }
  const teto = Math.max(1, ...itens.map((i) => Math.max(i.abertas, i.fechadas)))
  const somaA = itens.reduce((s, i) => s + i.abertas, 0)
  const somaF = itens.reduce((s, i) => s + i.fechadas, 0)
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-1 items-end gap-[0.3vw]">
        {itens.map((i, idx) => (
          <div
            key={`${i.dia}-${idx}`}
            className="flex h-full min-h-0 min-w-0 flex-1 items-end justify-center gap-[1px]"
            title={`${i.dia}: ${i.abertas} abertas, ${i.fechadas} fechadas`}
          >
            <div className="flex h-full min-h-0 flex-1 flex-col justify-end">
              <div style={{ flexGrow: Math.max(0, teto - i.abertas) }} />
              <div
                style={{
                  flexGrow: Math.max(i.abertas, 0),
                  flexBasis: i.abertas > 0 ? 0 : '2px',
                  backgroundColor: AMBAR,
                }}
              />
            </div>
            <div className="flex h-full min-h-0 flex-1 flex-col justify-end">
              <div style={{ flexGrow: Math.max(0, teto - i.fechadas) }} />
              <div
                style={{
                  flexGrow: Math.max(i.fechadas, 0),
                  flexBasis: i.fechadas > 0 ? 0 : '2px',
                  backgroundColor: VERDE,
                }}
              />
            </div>
          </div>
        ))}
      </div>
      {/* RODAPÉ SEM DATE TRUNCADA (relato 16/12): o intervalo "dd/mm a dd/mm"
          ficava no MESMO flex que a legenda e o `truncate` cortava a data final
          em tela estreita. A legenda fica na linha de cima (flex-wrap, sem
          competir) e o rodapé fica SÓ com o intervalo completo, centrado. */}
      <div
        className="flex w-full shrink-0 flex-wrap items-center justify-center gap-x-[1.2vw] text-slate-400"
        style={{ fontSize: fs(1.4, 0.58, 0.95) }}
      >
        <span className="flex shrink-0 items-center gap-[0.4vw]">
          <span
            className="inline-block shrink-0 rounded-sm"
            style={{ width: '1vh', height: '1vh', minWidth: 7, minHeight: 7, backgroundColor: AMBAR }}
          />
          abertas {somaA}
        </span>
        <span className="flex shrink-0 items-center gap-[0.4vw]">
          <span
            className="inline-block shrink-0 rounded-sm"
            style={{ width: '1vh', height: '1vh', minWidth: 7, minHeight: 7, backgroundColor: VERDE }}
          />
          fechadas {somaF}
        </span>
        <span className="shrink-0 tabular-nums text-slate-500">
          {itens[0].dia} a {itens[itens.length - 1].dia}
        </span>
      </div>
    </div>
  )
}

function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()
  return (
    <div
      key={`${it.id}-${i}`}
      className="flex min-w-0 shrink-0 items-center border-b border-slate-800/70"
      style={{ gap: '0.45vw', paddingTop: '0.44vh', paddingBottom: '0.44vh' }}
    >
      <span
        className="shrink-0 text-right font-bold tabular-nums"
        style={{ width: '1.7em', fontSize: fs(1.5, 0.62, 1.02), color: tom }}
      >
        {i + 1}
      </span>
      <span
        className="min-w-0 flex-1 truncate"
        style={{ fontSize: fs(1.55, 0.66, 1.08) }}
        title={`#${it.id} ${titulo || 'sem descrição'}`}
      >
        <span className="font-mono text-slate-500">#{it.id}</span>{' '}
        {titulo ? (
          <span className="text-slate-200">{titulo}</span>
        ) : (
          <span className="italic text-slate-500">sem descrição</span>
        )}
      </span>
      <span
        className="shrink-0 truncate text-slate-500"
        style={{ width: '22%', fontSize: fs(1.4, 0.58, 0.98) }}
        title={it.resp}
      >
        {it.resp}
      </span>
      <span
        className="shrink-0 text-right font-semibold tabular-nums"
        style={{
          width: '5.4em',
          fontSize: fs(1.4, 0.58, 0.98),
          color: atraso ? VERMELHO : '#64748b',
        }}
      >
        {it.prazo ? `prazo ${it.prazo}` : 'sem prazo'}
      </span>
    </div>
  )
}

function ListaSlide({ dados }: { dados: Agregados }) {
  const l = dados.lista
  if (!l) return <SemPayload nome="Lista" />
  if (!l.itens.length) {
    return (
      <VazioDoTemplate
        titulo="Nenhuma tarefa em aberto"
        texto="A coleta rodou e este projeto não tem fila agora."
      />
    )
  }
  /* O servidor manda as FILAS em `filas` (não `colunas`), e cada fila pode vir
   * SEM `itens` — a lista é montada por fila no payload, e uma fila vazia sai
   * sem o campo. Callar `.map` em `undefined` derrubava o slide inteiro (era a
   * página em branco de 27/11/2026). Todo item é normalizado aqui: `itens`
   * sempre array. */
  const filasRecebidas = (l.filas && l.filas.length ? l.filas : l.colunas) || []
  const colunas: ColunaLista[] = (
    filasRecebidas.length
      ? filasRecebidas.map((c) => ({ ...c, itens: Array.isArray(c.itens) ? c.itens : [] }))
      : [
          {
            chave: 'todas',
            rotulo: 'Todas',
            total: l.total,
            itens: Array.isArray(l.itens) ? l.itens : [],
          },
        ]
  ).filter((c) => c.total > 0)
  const tomDe = (chave: string) =>
    chave === 'atrasados'
      ? VERMELHO
      : chave === 'proximos'
        ? AMBAR
        : chave === 'sem_prazo'
          ? '#94a3b8'
          : VERDE
  return (
    <>
      <Legenda
        esquerda="Todas as tarefas em aberto · filas por prazo · rolagem automática"
        direita={
          l.restantes > 0
            ? `${l.itens.length} de ${l.total} · +${l.restantes} não listadas`
            : `${l.total} em aberto`
        }
      />
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden" style={{ gap: '0.7vw' }}>
        {colunas.map((col) => {
          const tom = tomDe(col.chave)
          const itensDaFila = Array.isArray(col.itens) ? col.itens : []
          return (
            <section
              key={col.chave}
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-slate-900/60"
              style={{ borderColor: tom, padding: '0.7vh 0.55vw' }}
            >
              <div className="flex min-w-0 shrink-0 items-baseline justify-between gap-[0.4vw]">
                <span
                  className="min-w-0 truncate font-bold uppercase"
                  style={{ fontSize: fs(1.65, 0.7, 1.15), letterSpacing: '0.04em', color: tom }}
                  title={col.nota ? `${rotuloDaColuna(col)} — ${col.nota}` : rotuloDaColuna(col)}
                >
                  {rotuloDaColuna(col)}
                </span>
                <span
                  className="shrink-0 font-extrabold leading-none tabular-nums"
                  style={{ fontSize: fs(3.1, 1.1, 2.1), color: tom }}
                >
                  {col.total}
                </span>
              </div>
              {/* a rolagem é por coluna: cada fila sobe no seu ritmo, e uma fila
                  curta não fica parada esperando a longa */}
              <Rolagem
                className="mt-[0.35vh] flex-1"
                versao={col.total + dados.total_recorte}
                passoPx={undefined}
              >
                {itensDaFila.map((it, i) => itemLista(it, i, tom))}
              </Rolagem>
              {itensDaFila.length < col.total ? (
                <span
                  className="min-w-0 shrink-0 truncate font-semibold text-slate-400"
                  style={{ fontSize: fs(1.35, 0.6, 0.95) }}
                >
                  +{col.total - col.itens.length} nesta fila
                </span>
              ) : null}
            </section>

/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()
  return (
    <div
      key={`${it.id}-${i}`}
      className="flex min-w-0 shrink-0 items-center border-b border-slate-800/70"
      style={{ gap: '0.45vw', paddingTop: '0.44vh', paddingBottom: '0.44vh' }}
    >
      <span
        className="shrink-0 text-right font-bold tabular-nums"
        style={{ width: '1.7em', fontSize: fs(1.5, 0.62, 1.02), color: tom }}
      >
        {i + 1}
      </span>
      <span
        className="min-w-0 flex-1 truncate"
        style={{ fontSize: fs(1.55, 0.66, 1.08) }}
        title={`#${it.id} ${titulo || 'sem descrição'}`}
      >
        <span className="font-mono text-slate-500">#{it.id}</span>{' '}
        {titulo ? (
          <span className="text-slate-200">{titulo}</span>
        ) : (
          <span className="italic text-slate-500">sem descrição</span>
        )}
      </span>
      <span
        className="shrink-0 truncate text-slate-500"
        style={{ width: '22%', fontSize: fs(1.4, 0.58, 0.98) }}
        title={it.resp}
      >
        {it.resp}
      </span>
      <span
        className="shrink-0 text-right font-semibold tabular-nums"
        style={{
          width: '5.4em',
          fontSize: fs(1.4, 0.58, 0.98),
          color: atraso ? VERMELHO : '#64748b',
        }}
      >
        {it.prazo ? `prazo ${it.prazo}` : 'sem prazo'}
      </span>
    </div>
  )
}

function ListaSlide({ dados }: { dados: Agregados }) {
  const l = dados.lista
  if (!l) return <SemPayload nome="Lista" />
  if (!l.itens.length) {
    return (
      <VazioDoTemplate
        titulo="Nenhuma tarefa em aberto"
        texto="A coleta rodou e este projeto não tem fila agora."
      />
    )
  }
  /* O servidor manda as FILAS em `filas` (não `colunas`), e cada fila pode vir
   * SEM `itens` — a lista é montada por fila no payload, e uma fila vazia sai
   * sem o campo. Callar `.map` em `undefined` derrubava o slide inteiro (era a
   * página em branco de 27/11/2026). Todo item é normalizado aqui: `itens`
   * sempre array. */
  const filasRecebidas = (l.filas && l.filas.length ? l.filas : l.colunas) || []
  const colunas: ColunaLista[] = (
    filasRecebidas.length
      ? filasRecebidas.map((c) => ({ ...c, itens: Array.isArray(c.itens) ? c.itens : [] }))
      : [
          {
            chave: 'todas',
            rotulo: 'Todas',
            total: l.total,
            itens: Array.isArray(l.itens) ? l.itens : [],
          },
        ]
  ).filter((c) => c.total > 0)
  const tomDe = (chave: string) =>
    chave === 'atrasados'
      ? VERMELHO
      : chave === 'proximos'
        ? AMBAR
        : chave === 'sem_prazo'
          ? '#94a3b8'
          : VERDE
  return (
    <>
      <Legenda
        esquerda="Todas as tarefas em aberto · filas por prazo · rolagem automática"
        direita={
          l.restantes > 0
            ? `${l.itens.length} de ${l.total} · +${l.restantes} não listadas`
            : `${l.total} em aberto`
        }
      />
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden" style={{ gap: '0.7vw' }}>
        {colunas.map((col) => {
          const tom = tomDe(col.chave)
          const itensDaFila = Array.isArray(col.itens) ? col.itens : []
          return (
            <section
              key={col.chave}
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-slate-900/60"
              style={{ borderColor: tom, padding: '0.7vh 0.55vw' }}
            >
              <div className="flex min-w-0 shrink-0 items-baseline justify-between gap-[0.4vw]">
                <span
                  className="min-w-0 truncate font-bold uppercase"
                  style={{ fontSize: fs(1.65, 0.7, 1.15), letterSpacing: '0.04em', color: tom }}
                  title={col.nota ? `${rotuloDaColuna(col)} — ${col.nota}` : rotuloDaColuna(col)}
                >
                  {rotuloDaColuna(col)}
                </span>
                <span
                  className="shrink-0 font-extrabold leading-none tabular-nums"
                  style={{ fontSize: fs(3.1, 1.1, 2.1), color: tom }}
                >
                  {col.total}
                </span>
              </div>
              {/* a rolagem é por coluna: cada fila sobe no seu ritmo, e uma fila
                  curta não fica parada esperando a longa */}
              <Rolagem
                className="mt-[0.35vh] flex-1"
                versao={col.total + dados.total_recorte}
                passoPx={undefined}
              >
                {itensDaFila.map((it, i) => itemLista(it, i, tom))}
              </Rolagem>
              {itensDaFila.length < col.total ? (
                <span
                  className="min-w-0 shrink-0 truncate font-semibold text-slate-400"
                  style={{ fontSize: fs(1.35, 0.6, 0.95) }}
                >
                  +{col.total - col.itens.length} nesta fila
                </span>
              ) : null}
            </section>
=======
      <div className="flex min-w-0 shrink-0 items-center justify-between">
        <span className="flex min-w-0 items-center gap-2">
          <span
            className="shrink-0 rounded-sm"
            style={{
              width: '1vh',
              height: '1vh',
              minWidth: 7,
              minHeight: 7,
              backgroundColor: AMBAR,
            }}
          />
          <span className="truncate text-slate-400" style={{ fontSize: fs(1.5, 0.6, 1) }}>
            abertas {somaA}
          </span>
          <span
            className="shrink-0 rounded-sm"
            style={{
              width: '1vh',
              height: '1vh',
              minWidth: 7,
              minHeight: 7,
              backgroundColor: VERDE,
            }}
          />
          <span className="truncate text-slate-400" style={{ fontSize: fs(1.5, 0.6, 1) }}>
            fechadas {somaF}
          </span>
        </span>
        <span className="shrink-0 text-slate-500" style={{ fontSize: fs(1.35, 0.55, 0.95) }}>
          {itens[0].dia} a {itens[itens.length - 1].dia}
        </span>
      </div>
    </div>
  )
}

/* LISTA EM ESCADA (tarefa da DONA, 26/11/2026): TODAS as abertas, em filas
 * ATRASADOS / PRÓXIMOS A VENCER / NO PRAZO, cada uma rolando sozinha.
 *
 * O que NÃO pode acontecer aqui, e é o que a tarefa cobrou:
 *  - linha em branco: a máscara de título pode devolver vazio (título que é só
 *    nome de pessoa). Antes isso virava uma linha com #id e nada ao lado.
 *    Agora o título vazio vira "sem descrição" — o leitor sabe que existe dado
 *    e que ele foi mascarado, em vez de ver um buraco;
 *  - número inventado: sem prazo é "sem prazo", não "0d";
 *  - fila escondida: o contador do topo é o total da FILA, não o que coube. */
function itemLista(it: ItemTarefa, i: number, tom: string) {
  const atraso = it.atraso_dias !== null && it.atraso_dias > 0
  const fila = it.fila_dias
  const titulo = (it.titulo || '').trim()
  return (
    <div
      key={`${it.id}-${i}`}
      className="flex min-w-0 shrink-0 items-center border-b border-slate-800/70"
      style={{ gap: '0.45vw', paddingTop: '0.44vh', paddingBottom: '0.44vh' }}
    >
      <span
        className="shrink-0 text-right font-bold tabular-nums"
        style={{ width: '1.7em', fontSize: fs(1.5, 0.62, 1.02), color: tom }}
      >
        {i + 1}
      </span>
      <span
        className="min-w-0 flex-1 truncate"
        style={{ fontSize: fs(1.55, 0.66, 1.08) }}
        title={`#${it.id} ${titulo || 'sem descrição'}`}
      >
        <span className="font-mono text-slate-500">#{it.id}</span>{' '}
        {titulo ? (
          <span className="text-slate-200">{titulo}</span>
        ) : (
          <span className="italic text-slate-500">sem descrição</span>
        )}
      </span>
      <span
        className="shrink-0 truncate text-slate-500"
        style={{ width: '22%', fontSize: fs(1.4, 0.58, 0.98) }}
        title={it.resp}
      >
        {it.resp}
      </span>
      <span
        className="shrink-0 text-right font-semibold tabular-nums"
        style={{
          width: '5.4em',
          fontSize: fs(1.4, 0.58, 0.98),
          color: atraso ? VERMELHO : '#64748b',
        }}
      >
        {it.prazo ? `prazo ${it.prazo}` : 'sem prazo'}
      </span>
    </div>
  )
}

function ListaSlide({ dados }: { dados: Agregados }) {
  const l = dados.lista
  if (!l) return <SemPayload nome="Lista" />
  if (!l.itens.length) {
    return (
      <VazioDoTemplate
        titulo="Nenhuma tarefa em aberto"
        texto="A coleta rodou e este projeto não tem fila agora."
      />
    )
  }
  /* O servidor manda as FILAS em `filas` (não `colunas`), e cada fila pode vir
   * SEM `itens` — a lista é montada por fila no payload, e uma fila vazia sai
   * sem o campo. Callar `.map` em `undefined` derrubava o slide inteiro (era a
   * página em branco de 27/11/2026). Todo item é normalizado aqui: `itens`
   * sempre array. */
  const filasRecebidas = (l.filas && l.filas.length ? l.filas : l.colunas) || []
  const colunas: ColunaLista[] = (
    filasRecebidas.length
      ? filasRecebidas.map((c) => ({ ...c, itens: Array.isArray(c.itens) ? c.itens : [] }))
      : [
          {
            chave: 'todas',
            rotulo: 'Todas',
            total: l.total,
            itens: Array.isArray(l.itens) ? l.itens : [],
          },
        ]
  ).filter((c) => c.total > 0)
  const tomDe = (chave: string) =>
    chave === 'atrasados'
      ? VERMELHO
      : chave === 'proximos'
        ? AMBAR
        : chave === 'sem_prazo'
          ? '#94a3b8'
          : VERDE
  return (
    <>
      <Legenda
        esquerda="Todas as tarefas em aberto · filas por prazo · rolagem automática"
        direita={
          l.restantes > 0
            ? `${l.itens.length} de ${l.total} · +${l.restantes} não listadas`
            : `${l.total} em aberto`
        }
      />
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden" style={{ gap: '0.7vw' }}>
        {colunas.map((col) => {
          const tom = tomDe(col.chave)
          const itensDaFila = Array.isArray(col.itens) ? col.itens : []
          return (
            <section
              key={col.chave}
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-slate-900/60"
              style={{ borderColor: tom, padding: '0.7vh 0.55vw' }}
            >
              <div className="flex min-w-0 shrink-0 items-baseline justify-between gap-[0.4vw]">
                <span
                  className="min-w-0 truncate font-bold uppercase"
                  style={{ fontSize: fs(1.65, 0.7, 1.15), letterSpacing: '0.04em', color: tom }}
                  title={col.nota ? `${rotuloDaColuna(col)} — ${col.nota}` : rotuloDaColuna(col)}
                >
                  {rotuloDaColuna(col)}
                </span>
                <span
                  className="shrink-0 font-extrabold leading-none tabular-nums"
                  style={{ fontSize: fs(3.1, 1.1, 2.1), color: tom }}
                >
                  {col.total}
                </span>
              </div>
              {/* a rolagem é por coluna: cada fila sobe no seu ritmo, e uma fila
                  curta não fica parada esperando a longa */}
              <Rolagem
                className="mt-[0.35vh] flex-1"
                versao={col.total + dados.total_recorte}
                passoPx={undefined}
              >
                {itensDaFila.map((it, i) => itemLista(it, i, tom))}
              </Rolagem>
              {itensDaFila.length < col.total ? (
                <span
                  className="min-w-0 shrink-0 truncate font-semibold text-slate-400"
                  style={{ fontSize: fs(1.35, 0.6, 0.95) }}
                >
                  +{col.total - col.itens.length} nesta fila
                </span>
              ) : null}
            </section>
          )
        })}
      </div>
    </>
  )
}

function SemPayload({ nome }: { nome: string }) {
  return (
    <VazioDoTemplate
      titulo={`O slide de ${nome} não veio nesta leitura`}
      texto="A TV tenta de novo em instantes e mantém os outros slides no rodízio."
    />
  )
}

function VazioDoTemplate({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center">
      <div className="text-center">
        <p className="font-semibold text-slate-200" style={{ fontSize: fs(3.2, 1.2, 2.2) }}>
          {titulo}
        </p>
        <p className="mt-2 text-slate-400" style={{ fontSize: fs(1.9, 0.82, 1.4) }}>
          {texto}
        </p>
      </div>
    </div>
  )
}
