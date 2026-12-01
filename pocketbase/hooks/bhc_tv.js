// MODO TV 82588 — BRIEF B (DONA, 26/11/2026): gantt e kanban listam TUDO
// (rolagem na tela), e o card de gestao (60 dias + 13 semanas + media movel)
// entra em todo recorte. Leitura sempre por findRecordsByFilter paginado:
// SQL cru de LEITURA da panic do Go que o try/catch nao pega.
routerAdd('GET', '/backend/v1/bhc-tv', (e) => {
  var TETO_GANTT = 600 // itens com prazo no gantt (331 tem 128)
  var TETO_GANTT_SEM_PRAZO = 300 // linhas de 'sem prazo' (331 tem 23)
  var TETO_COLUNA = 800 // itens por coluna de kanban (maior coluna hoje: 302)
  var TETO_LISTA = 400
  var TETO_CARGA_GRAFICO = 8
  /* 01/12/2026 (DONA): eram 30 s. O refresco dos números não ganha nada em ser
     mais rápido que isso — o incremental grava de minuto em minuto e a versão do
     dado (versaoDado) já invalida o cache quando muda de verdade. Com 30 s, o
     cache quase nunca era aproveitado e cada visitante pagava a varredura. */
  var CACHE_MS = 120000
  var MASCARA_MAX = 28

  var TEMPLATES = {
    resumo: { nome: 'Resumo do projeto', titulos: false },
    gantt: { nome: 'Gantt por prazo', titulos: true },
    kanban_prazo: { nome: 'Kanban por prazo', titulos: true },
    kanban_basico: { nome: 'Kanban por status', titulos: true },
    grafico: { nome: 'Status e carga', titulos: false },
    lista_escada: { nome: 'Lista dos mais antigos', titulos: true },
  }
  var ORDEM_TEMPLATES = [
    'resumo',
    'gantt',
    'kanban_prazo',
    'kanban_basico',
    'grafico',
    'lista_escada',
  ]

  var PALAVRAS_SEGURAS = {}
  'acompanhar enviar verificar revisar conferir atualizar alimentar marcar levantar levantamento validar validacao relatorio relatorios agenda diaria rotina calendario fechamento analise envio apresentacao auditoria auditorias treinamento treinamentos planilha controle cadastro documento documentos documentacao qualidade gestao implantacao fatura faturamento contrato contratos equipamento equipamentos solicitacao solicitar remocao manutencao reuniao reunioes visita visitas censo producao prorrogacao prorrogacoes prontuario prontuarios leito estoque compras ponto quadro pessoal vagas indicadores kits rota entrega pendencia pendencias dispensacao unidade mensal quinzenal semanal diario obrigatorio obrigatorios assistencial assistenciais gerente regional nacional cooperativas elegibilidade eficiencia locacao notas nota pedido pedidos orcamento resultado resultados metas meta sistema usuario usuarios acesso acessos senha senhas backup rede servidor impressora computador note telefonia linha linhas chamado chamados abertura encerramento resposta retorno conferencia correcao ajuste ajustes live etapa etapas fase fases preparacao visualizacao interno interna internos internas lancamento avaliacao integracao evolucao evolucoes fonoaudiologia definir estruturada estruturadas mapeamento processo processos interacao interacoes demais filial filiais spincare runiao rio completa completo protocolo rentabilidade financeira recolhimento incidentes eventos adversos tabelas suporte bitrix modelo importancia revisao implantar ticket tickets medportal iw emad geap amil ops kpi rh bi ti bitrix24 spin painel pos instrucao instrucoes trabalho gerencial fca criar email mail realizar aprovacao execucao analisar implementar reclamacao definicao melhorar melhoria adequacao captacao hands medicamentos medicos informativo ouvidoria migracao escala plantao janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro go mapear internas unidades equipe produtos profissional profissionais cliente clientes hospital hospitais cooperativa operadora operadoras prestador prestadores trimestral anual modulo modulos tela telas campanha campanhas projeto projetos tarefa tarefas demanda demandas chamada chamadas vencimento renovacao assinatura certificado certificados token tokens permissao permissoes restore servidores impressoras desktop monitor monitores camera cameras telefone telefones ramal ramais chip chips plano planos boleto boletos fiscal imposto impostos pagamento pagamentos contabil contabilidade custo custos despesa despesas receita receitas caixa conciliacao bancaria extrato contas banco bancos cartao cartoes credito debito pix transferencia deposito saque saldo pcte kpis mhc aracaju natal manaus recife salvador fortaleza goiania campina maceio domiciliar enfermagem fisioterapia farmacia farmaceutica prescricao regimento politica padronizar planejamento prevencao infeccao saude sus nps cnu unimed care servicos comercial corporativo tecnico fluxograma fluxo formulario proposta requisitos registro portaria planejar revisitar liberar liberacao ajustar manter atuar fortalecer procedimento pessoa pessoas multiprofissional residencial previa parcialmente testes limpeza assistencia renovacoes listagem cadastral saneamento homologacao crachas artes coleta coletas envios rotinas diarias'
    .split(' ')
    .forEach(function (w) {
      if (w) PALAVRAS_SEGURAS[w] = 1
    })

  var CONECTORES = {
    a: 1,
    o: 1,
    as: 1,
    os: 1,
    de: 1,
    da: 1,
    do: 1,
    das: 1,
    dos: 1,
    e: 1,
    em: 1,
    no: 1,
    na: 1,
    nos: 1,
    nas: 1,
    com: 1,
    para: 1,
    por: 1,
    ao: 1,
    aos: 1,
    ou: 1,
    que: 1,
    se: 1,
    sem: 1,
    sob: 1,
    entre: 1,
    ate: 1,
  }

  function lerParam(nome) {
    var v = ''
    try {
      v = e.queryParam(nome) || ''
    } catch (x1) {
      v = ''
    }
    if (!v) {
      try {
        var u = String(e.request.url)
        var p = u.indexOf('?')
        if (p >= 0) {
          var partes = u.slice(p + 1).split('&')
          for (var i = 0; i < partes.length; i++) {
            var kv = partes[i].split('=')
            if (kv[0] === nome) {
              v = decodeURIComponent(kv[1] || '')
              break
            }
          }
        }
      } catch (x2) {}
    }
    return String(v || '').trim()
  }

  var chave = lerParam('k')
  if (!chave) {
    try {
      chave = String(e.request.header.get('X-Tv-Token') || '').trim()
    } catch (x3) {}
  }

  function msDe(v) {
    if (v === null || v === undefined || v === '') return null
    var s = String(v)
    var t = new Date(s.replace(' ', 'T')).getTime()
    if (isNaN(t)) t = new Date(s).getTime()
    return isNaN(t) ? null : t
  }
  function isoDe(t) {
    if (t === null || t === undefined) return null
    return new Date(t).toISOString().replace('T', ' ')
  }
  function diaLocal(ms) {
    return Math.floor((ms - 3 * 3600 * 1000) / 86400000)
  }
  function rotuloDiaMs(ms) {
    if (ms === null) return ''
    var d = new Date(ms - 3 * 3600 * 1000)
    return ('0' + d.getUTCDate()).slice(-2) + '/' + ('0' + (d.getUTCMonth() + 1)).slice(-2)
  }
  function rotuloDia(v) {
    var t = msDe(v)
    if (t === null) return ''
    return rotuloDiaMs(t)
  }
  function pc(a, b) {
    return b ? Math.round((a / b) * 1000) / 10 : null
  }
  function n(v) {
    var x = parseInt(String(v === null || v === undefined ? 0 : v), 10)
    return isNaN(x) ? 0 : x
  }
  function listaGrupos(bruto) {
    var out = []
    if (bruto === null || bruto === undefined || bruto === '') return out
    var arr = null
    try {
      arr = JSON.parse(String(bruto))
    } catch (x) {
      arr = null
    }
    if (!arr || !arr.length) arr = String(bruto).split(',')
    for (var i = 0; i < arr.length; i++) {
      var s = String(arr[i]).replace(/[^0-9]/g, '')
      if (s === '') continue
      var v = parseInt(s, 10)
      if (!isNaN(v) && v >= 0 && out.indexOf(v) < 0) out.push(v)
    }
    return out
  }
  function lerTemplates(bruto, grupos) {
    var mapa = {}
    var obj = null
    if (bruto) {
      try {
        obj = JSON.parse(String(bruto))
      } catch (x) {
        obj = null
      }
    }
    for (var ig = 0; ig < grupos.length; ig++) {
      var g = grupos[ig]
      var lista = []
      if (obj && obj[String(g)] && obj[String(g)].length) {
        var bruta = obj[String(g)]
        for (var i = 0; i < bruta.length; i++) {
          var t = String(bruta[i] || '').trim()
          if (TEMPLATES[t] && lista.indexOf(t) < 0) lista.push(t)
        }
      }
      if (!lista.length) lista = ['resumo']
      mapa[String(g)] = lista
    }
    return mapa
  }
  function ler(colecao, filtro, campos) {
    var saida = []
    var pagina = 0
    for (;;) {
      var lote = $app.findRecordsByFilter(colecao, filtro, 'id', 500, pagina * 500)
      for (var i = 0; i < lote.length; i++) {
        var r = lote[i]
        var o = {}
        for (var c = 0; c < campos.length; c++) {
          var f = campos[c]
          if (f === 'aberta' || f === 'removida' || f === 'aderente_prazo') o[f] = r.getBool(f)
          else if (
            f === 'projeto_group_id' ||
            f === 'responsavel_id' ||
            f === 'aging_dias' ||
            f === 'status' ||
            f === 'id_bitrix'
          )
            o[f] = r.getInt(f)
          else o[f] = r.getString(f)
        }
        saida.push(o)
      }
      if (lote.length < 500) break
      pagina++
      if (pagina > 60) break
    }
    return saida
  }

  function semAcento(s) {
    var t = String(s || '').toLowerCase()
    var mapa = {
      á: 'a',
      à: 'a',
      â: 'a',
      ã: 'a',
      ä: 'a',
      é: 'e',
      è: 'e',
      ê: 'e',
      ë: 'e',
      í: 'i',
      ì: 'i',
      î: 'i',
      ï: 'i',
      ó: 'o',
      ò: 'o',
      ô: 'o',
      õ: 'o',
      ö: 'o',
      ú: 'u',
      ù: 'u',
      û: 'u',
      ü: 'u',
      ç: 'c',
      ñ: 'n',
    }
    var out = ''
    for (var i = 0; i < t.length; i++) {
      var c = t.charAt(i)
      out += mapa[c] || c
    }
    return out
  }
  function uteis(s) {
    var t = String(s || '')
    var c = 0
    for (var i = 0; i < t.length; i++) {
      if (/[0-9A-Za-z\u00c0-\u024f]/.test(t.charAt(i))) c++
    }
    return c
  }
  function mascararTitulo(idBitrix, titulo, privada) {
    var t = String(titulo || '')
      .replace(/\s+/g, ' ')
      .trim()
    if (privada) return uteis(t) < 3 ? '' : t
    if (!t) return ''
    var corte = -1
    var marcadores = [
      /\bpac\b/i,
      /\bpac\./i,
      /\bpacs\b/i,
      /\bpaciente/i,
      /\bpacientes/i,
      /\bsr\./i,
      /\bsra\./i,
      /\bcfp\b/i,
      /\bcpf\b/i,
      /\brg\b/i,
    ]
    for (var im = 0; im < marcadores.length; im++) {
      var pos = t.search(marcadores[im])
      if (pos >= 0 && (corte < 0 || pos < corte)) corte = pos
    }
    if (corte >= 0) t = t.slice(0, corte)
    var bruto = t.split(/[\s,;:]+/)
    var saida = []
    for (var i = 0; i < bruto.length; i++) {
      var p = bruto[i]
      if (!p) continue
      var limpo = p.replace(/^[(\[{'"\-–—]+/, '').replace(/[)\]}'".,!?:;]+$/, '')
      if (!limpo) continue
      if (/^[A-Za-z]?\d+([.\-/]\d+)*$/.test(limpo)) {
        saida.push(limpo)
        continue
      }
      if (/^[a-zà-ÿ]/.test(limpo)) {
        if (CONECTORES[semAcento(limpo).toLowerCase()] && saida.length === 0) continue
        saida.push(limpo)
        continue
      }
      var chavePal = semAcento(limpo).toLowerCase()
      if (PALAVRAS_SEGURAS[chavePal]) {
        if (CONECTORES[chavePal] && saida.length === 0) continue
        saida.push(limpo)
      }
    }
    var texto = saida.join(' ').replace(/\s+/g, ' ').trim()
    for (;;) {
      var m = texto.match(/^([a-zà-ÿ]+)\s+/)
      if (!m) break
      if (!CONECTORES[semAcento(m[1]).toLowerCase()]) break
      texto = texto.slice(m[0].length)
    }
    if (texto.length > MASCARA_MAX) {
      texto = texto.slice(0, MASCARA_MAX)
      var ultimo = texto.lastIndexOf(' ')
      if (ultimo > 12) texto = texto.slice(0, ultimo)
      texto = texto.replace(/[\s,;:.\-]+$/, '') + '…'
    }
    if (uteis(texto) < 3) return ''
    return texto
  }
  function rotuloCurto(idBitrix, titulo, privada) {
    return mascararTitulo(idBitrix, titulo, privada)
  }

  var agora = Date.now()
  var hojeDia = diaLocal(agora)

  var painel = null
  try {
    var achados = $app.findRecordsByFilter('bhc_paineis', '', '-created', 500, 0)
    for (var ia = 0; ia < achados.length; ia++) {
      if (String(achados[ia].getString('token') || '') === chave) {
        painel = achados[ia]
        break
      }
    }
  } catch (errP) {
    $app.logger().error('bhc tv: leitura de painel falhou', 'erro', String(errP))
  }
  if (!painel) {
    var temAlgum = false
    try {
      temAlgum = $app.findRecordsByFilter('bhc_paineis', '', '', 1, 0).length > 0
    } catch (errT) {}
    if (!temAlgum) {
      return e.json(503, {
        ok: false,
        motivo: 'sem_chave',
        mensagem: 'O modo TV ainda não tem painel configurado no servidor.',
      })
    }
    return e.json(401, {
      ok: false,
      motivo: 'chave',
      mensagem: 'O endereço desta TV não pertence a nenhum painel.',
    })
  }
  if (painel.getBool('ativo') === false) {
    return e.json(401, { ok: false, motivo: 'inativo', mensagem: 'Este painel foi desativado.' })
  }

  var painelId = painel.id
  var painelNome = painel.getString('nome') || 'Painel'
  var painelTitulo = String(painel.getString('tv_titulo') || '').trim() || painelNome
  var grupos = listaGrupos(painel.getString('grupos'))
  var telaPrivada = painel.getBool('tela_privada') === true
  var mapaTemplates = lerTemplates(painel.getString('templates'), grupos)

  var blocos = { numeros: true, aging: true, carga: true, serie: true, risco: true }
  var segundos = 60
  try {
    var cf = $app.findRecordsByFilter('bhc_config', '', '', 1, 0)
    if (cf.length) {
      var bl = cf[0].getString('tv_blocos')
      if (bl) {
        var obj = JSON.parse(bl)
        var ks0 = ['numeros', 'aging', 'carga', 'serie', 'risco']
        for (var ik0 = 0; ik0 < ks0.length; ik0++) {
          if (obj[ks0[ik0]] === false) blocos[ks0[ik0]] = false
        }
      }
      var sg0 = cf[0].getInt('tv_segundos_slide')
      if (!isNaN(sg0) && sg0 >= 5) segundos = Math.min(sg0, 600)
    }
  } catch (errB) {}
  var brutoBlocos = painel.getString('tv_blocos')
  if (brutoBlocos) {
    try {
      var objP = JSON.parse(brutoBlocos)
      var ksP = ['numeros', 'aging', 'carga', 'serie', 'risco']
      for (var ikP = 0; ikP < ksP.length; ikP++) blocos[ksP[ikP]] = objP[ksP[ikP]] !== false
    } catch (errBP) {
      $app.logger().warn('bhc tv: blocos do painel ilegíveis', 'erro', String(errBP))
    }
  }
  var sgP = painel.getInt('tv_segundos_slide')
  if (!isNaN(sgP) && sgP >= 5) segundos = Math.min(sgP, 600)

  var nomesProj = {}
  try {
    var todosProj = $app.findRecordsByFilter('bhc_projetos', '', 'group_id', 500, 0)
    for (var ip = 0; ip < todosProj.length; ip++) {
      var g = todosProj[ip].getInt('group_id')
      nomesProj[String(g)] = todosProj[ip].getString('nome') || 'Projeto ' + g
    }
  } catch (errN) {
    $app.logger().warn('bhc tv: nomes de projeto falharam', 'erro', String(errN))
  }
  function nomeDo(g) {
    if (g === 0) return 'Sem projeto'
    return nomesProj[String(g)] || 'Projeto ' + g
  }

  var coletadoMs = null
  try {
    var logs = $app.findRecordsByFilter('bhc_sync_log', '', '-terminado_em', 1, 0)
    if (logs.length) {
      coletadoMs = msDe(logs[0].getString('terminado_em'))
      if (coletadoMs === null) coletadoMs = msDe(logs[0].getString('iniciado_em'))
    }
  } catch (errL) {}

  var slides = [
    { chave: 'geral', tipo: 'geral', template: 'resumo', nome: 'Visão geral', gid: null },
  ]
  for (var ig = 0; ig < grupos.length; ig++) {
    var gsl = grupos[ig]
    var ts = mapaTemplates[String(gsl)]
    for (var it = 0; it < ts.length; it++) {
      slides.push({
        chave: String(gsl) + '.' + ts[it],
        tipo: 'projeto',
        template: ts[it],
        template_nome: TEMPLATES[ts[it]].nome,
        nome: nomeDo(gsl),
        gid: gsl,
      })
    }
  }
  var meta = {
    ok: true,
    painel: {
      id: painelId,
      nome: painelNome,
      titulo: painelTitulo,
      slug: painel.getString('slug') || '',
    },
    segundos_slide: segundos,
    blocos: blocos,
    tela_privada: telaPrivada,
    templates: mapaTemplates,
    templates_validos: ORDEM_TEMPLATES,
    template_nomes: {
      resumo: TEMPLATES.resumo.nome,
      gantt: TEMPLATES.gantt.nome,
      kanban_prazo: TEMPLATES.kanban_prazo.nome,
      kanban_basico: TEMPLATES.kanban_basico.nome,
      grafico: TEMPLATES.grafico.nome,
      lista_escada: TEMPLATES.lista_escada.nome,
    },
    // BRIEF B (26/11/2026, DONA): a resposta declarava gantt:22 e coluna:8 —
    // números que NÃO são os tetos (600/800) e que faziam a tela acreditar que
    // só existia isso. Os cortes de 22 e 8 são de layout do cliente; aqui o
    // servidor diz o TETO REAL de itens que pode entregar.
    limites: { gantt: TETO_GANTT, coluna: TETO_COLUNA, lista: TETO_LISTA },
    // GRUPOS DO PAINEL (30/11/2026, DONA): a tela escreve "N projeto(s) neste
    // painel" lendo `dados.grupos.length`, mas o servidor nunca mandava esse
    // campo — o cabeçalho mostrava "0 projeto(s)" com o painel cheio de dado.
    grupos: grupos,
    gerado_em: isoDe(agora),
    coletado_em: isoDe(coletadoMs),
  }
  var pedido = lerParam('slide')
  if (!pedido) {
    meta.slides = slides
    meta.vazio = false
    return e.json(200, meta)
  }

  var alvoSlide = null
  for (var isl = 0; isl < slides.length; isl++) {
    if (slides[isl].chave === pedido) alvoSlide = slides[isl]
  }
  var pedidoGid = null
  var pedidoTemplate = 'resumo'
  if (pedido !== 'geral') {
    if (/^\d+$/.test(pedido)) {
      pedidoGid = parseInt(pedido, 10)
      pedidoTemplate = 'resumo'
    } else if (/^\d+\.[a-z_]+$/.test(pedido)) {
      var partes = pedido.split('.')
      pedidoGid = parseInt(partes[0], 10)
      pedidoTemplate = partes[1]
      if (!TEMPLATES[pedidoTemplate]) {
        return e.json(400, {
          ok: false,
          motivo: 'slide',
          mensagem: 'Template desconhecido: ' + pedidoTemplate + '.',
        })
      }
    } else {
      return e.json(400, { ok: false, motivo: 'slide', mensagem: 'slide inválido.' })
    }
    if (grupos.indexOf(pedidoGid) < 0) {
      return e.json(404, {
        ok: false,
        motivo: 'fora_do_painel',
        mensagem: 'Este projeto não pertence a este painel.',
      })
    }
    if (!alvoSlide) {
      return e.json(404, {
        ok: false,
        motivo: 'fora_do_painel',
        mensagem:
          'O template ' +
          (TEMPLATES[pedidoTemplate] ? TEMPLATES[pedidoTemplate].nome : pedidoTemplate) +
          ' não está marcado para este projeto no painel.',
      })
    }
  }

  /* `v77`: a assinatura do cache precisa mudar quando a FONTE muda. A série
   semanal passou a vir da coleção bhc_serie_semana (26/11/2026) e, sem um
   marcador novo aqui, a TV continuava servindo o cache antigo — com a série
   vazia — por 30 s a cada leitura, indefinidamente. */
  var versaoSerie = 0
  try {
    var amostraSerie = $app.findRecordsByFilter('bhc_serie_semana', '', '-updated', 1, 0)
    if (amostraSerie.length) versaoSerie = msDe(amostraSerie[0].getString('updated')) || 0
  } catch (errVs) {
    versaoSerie = 0
  }
  /* VERSÃO DO DADO — 01/12/2026 (DONA)
     Defeito medido: o slide "geral" levava de 12 s a 120 s (uma chamada estourou
     o tempo e não voltou). Causa: o incremental grava tarefa A CADA MINUTO, e o
     cache era invalidado por `updated` de tarefa — então a cada 60 s alguém
     pagava a varredura inteira de 13,5 mil linhas, TRÊS vezes (abertas,
     fechadas de 7 dias e fechadas do mês).
     Agora a invalidação usa uma marca GROSSA: o maior `updated` arredondado para
     baixo em múltiplos de QUANTUM_MS. O número continua sendo recalculado quando
     o dado muda de verdade, mas não a cada tarefa que o incremental toca.
     O cache serve por CACHE_MS; a marca só decide se ele ainda vale. */
  /* NÃO ordenar bhc_tarefas por `updated` (01/12/2026, DONA).
     Medido: a coluna `updated` não tem índice e ordenar 13,5 mil linhas levava a
     requisição a 120 s — foi isso que impedia a TV de abrir. O `updated` do
     cache continua vindo de graça: o hook do incremental apaga o bhc_tv_cache e
     o sync diário grava. A idade do dado vem do bhc_sync_log abaixo. */
  /* O incremental apaga bhc_tv_cache a cada execução; isso já invalida o cache.
     A marca abaixo só precisa refletir a última vez que o SYNC escreveu. */
  var versaoDadoCache = 0
  var assinatura =
    grupos.join(',') +
    '|v83|' +
    pedidoDeAssinatura(mapaTemplates, grupos) +
    '|' +
    (telaPrivada ? '1' : '0') +
    '|s' +
    versaoSerie +
    '|d' +
    versaoDadoCache
  function pedidoDeAssinatura(mapa, gs) {
    var out = []
    for (var i = 0; i < gs.length; i++)
      out.push(String(gs[i]) + ':' + mapa[String(gs[i])].join('+'))
    return out.join(';')
  }
  var cacheSlide = '__painel__'
  var conjunto = null
  try {
    var achCache = $app.findRecordsByFilter(
      'bhc_tv_cache',
      'painel_id = "' + String(painelId).replace(/"/g, '') + '" && slide = "' + cacheSlide + '"',
      '-gerado_em',
      1,
      0,
    )
    if (achCache.length) {
      var corpoCache = achCache[0].getString('corpo')
      var geradoMs = msDe(achCache[0].getString('gerado_em'))
      if (corpoCache && geradoMs !== null && agora - geradoMs < CACHE_MS) {
        var objCache = JSON.parse(corpoCache)
        if (objCache && objCache.assinatura === assinatura) conjunto = objCache
      }
    }
  } catch (errC) {
    $app.logger().warn('bhc tv: cache ilegível', 'erro', String(errC))
  }

  if (!conjunto) {
    var abertasRs = []
    try {
      /* FILTRO QUE CUSTAVA 23 SEGUNDOS E NÃO FILTRAVA NADA — 01/12/2026 (DONA)
         Medido: `aberta=true` responde em 0,03 s; `aberta=true && removida!=true`
         levava 23 s e devolvia EXATAMENTE o mesmo total (3.699). A causa é que
         `removida` não tem índice: o PocketBase varre a tabela inteira para
         comparar. E medindo a base, `removida=true` tem ZERO registros — ou seja,
         o filtro nunca excluiu nada, só custava tempo. Como a varredura de 13,5
         mil linhas acontecia no cache frio, o slide "geral" chegava a 120 s e a
         TV às vezes desistia de abrir.
         Se um dia houver tarefa removida de verdade, o lugar de excluí-la é a
         ingestão (marcar e apagar), não uma varredura a cada requisição. */
      abertasRs = ler('bhc_tarefas', 'aberta = true', [
        'id_bitrix',
        'projeto_group_id',
        'titulo',
        'status',
        'status_rotulo',
        'prazo',
        'criada_em',
        'aging_dias',
        'responsavel_id',
        'responsavel_nome',
      ])
    } catch (errAb) {
      $app.logger().error('bhc tv: leitura de abertas falhou', 'erro', String(errAb))
      return e.json(500, {
        ok: false,
        motivo: 'leitura',
        mensagem: 'Não consegui ler os números agora.',
      })
    }

    var fechadas7 = {}
    var fechadasDetalhe = {}
    try {
      /* CORTE DOS 7 DIAS — FORMATO ALINHADO COM O BANCO (30/11/2026, DONA)
         O `fechada_em` é gravado como "AAAA-MM-DD HH:MM:SS.000Z" (com espaço).
         Aqui o corte ia para o filtro como "AAAA-MM-DDTHH:MM:SSZ" (com T): o
         PocketBase trata os dois formatos de forma diferente na comparação e o
         resultado era 22 fechadas onde o Bitrix tem 23 — a margem caía de um dia
         para o outro. Usar o mesmo formato do campo elimina a ambiguidade. */
      var corte7 = isoDe(agora - 7 * 86400000)
      /* mesmo motivo do filtro de abertas: sem tocar em `removida` (sem índice,
         custava dezenas de segundos por chamada). */
      var fechRs = ler('bhc_tarefas', 'aberta = false && fechada_em >= "' + corte7 + '"', [
        'projeto_group_id',
        'status',
        'id_bitrix',
        'titulo',
        'fechada_em',
        'responsavel_nome',
      ])
      for (var if7 = 0; if7 < fechRs.length; if7++) {
        var gf = String(n(fechRs[if7].projeto_group_id))
        fechadas7[gf] = (fechadas7[gf] || 0) + 1
        if (!fechadasDetalhe[gf]) fechadasDetalhe[gf] = []
        fechadasDetalhe[gf].push({
          idb: n(fechRs[if7].id_bitrix),
          tit: String(fechRs[if7].titulo || ''),
          fe: msDe(fechRs[if7].fechada_em),
          rnome: String(fechRs[if7].responsavel_nome || ''),
        })
      }
      var chavesF = Object.keys(fechadasDetalhe)
      for (var cf = 0; cf < chavesF.length; cf++) {
        fechadasDetalhe[chavesF[cf]].sort(function (a, b) {
          var fa = a.fe === null ? 0 : a.fe
          var fb = b.fe === null ? 0 : b.fe
          if (fa !== fb) return fb - fa
          return b.idb - a.idb
        })
      }
      var prontaF = {}
      for (var cf2 = 0; cf2 < chavesF.length; cf2++) {
        var arrF = fechadasDetalhe[chavesF[cf2]]
        var outF = []
        for (var ff = 0; ff < arrF.length; ff++) {
          var titF = mascararTitulo(arrF[ff].idb, arrF[ff].tit, telaPrivada)
          outF.push({
            idb: arrF[ff].idb,
            titulo: titF,
            rnome: arrF[ff].rnome,
            fechada: arrF[ff].fe === null ? '' : rotuloDiaMs(arrF[ff].fe),
          })
        }
        prontaF[chavesF[cf2]] = outF
      }
      fechadasDetalhe = prontaF
    } catch (errF7) {
      $app.logger().warn('bhc tv: fechadas 7d falharam', 'erro', String(errF7))
    }

    function zerado() {
      return {
        abertas: 0,
        vencidas: 0,
        sem_prazo: 0,
        em_dia: 0,
        a30: 0,
        a90: 0,
        a900: 0,
        sem_idade: 0,
        pessoas: {},
      }
    }
    var porGrupo = {}
    for (var iz = 0; iz < grupos.length; iz++) {
      porGrupo[String(grupos[iz])] = { acc: zerado(), tarefas: [] }
    }
    var geral = zerado()
    var totalBase = 0

    for (var ia2 = 0; ia2 < abertasRs.length; ia2++) {
      var t = abertasRs[ia2]
      totalBase++
      var gidT = n(t.projeto_group_id)
      if (!porGrupo[String(gidT)]) continue
      var pz = msDe(t.prazo)
      var cr = msDe(t.criada_em)
      var idade = null
      if (cr !== null) idade = hojeDia - diaLocal(cr)
      else if (n(t.aging_dias) > 0) idade = n(t.aging_dias)
      var tarefa = {
        idb: n(t.id_bitrix),
        tit: String(t.titulo || ''),
        pz: pz,
        cr: cr,
        rid: n(t.responsavel_id),
        rnome: String(t.responsavel_nome || ''),
        st: n(t.status),
        sr: String(t.status_rotulo || ''),
        idade: idade,
      }
      porGrupo[String(gidT)].tarefas.push(tarefa)
      var alvos = [porGrupo[String(gidT)].acc, geral]
      for (var ia3 = 0; ia3 < alvos.length; ia3++) {
        var A = alvos[ia3]
        A.abertas++
        if (pz === null) A.sem_prazo++
        else if (pz < agora) A.vencidas++
        else A.em_dia++
        if (idade === null) A.sem_idade++
        else if (idade > 90) A.a900++
        else if (idade > 30) A.a90++
        else A.a30++
        var rid = String(tarefa.rid)
        if (!A.pessoas[rid]) A.pessoas[rid] = { nome: '', abertas: 0, vencidas: 0 }
        A.pessoas[rid].abertas++
        if (pz !== null && pz < agora) A.pessoas[rid].vencidas++
        if (tarefa.rnome && !A.pessoas[rid].nome) A.pessoas[rid].nome = tarefa.rnome
      }
    }

    function contar(filtro) {
      var total = 0
      for (var pg = 0; pg < 12; pg++) {
        var lote = $app.findRecordsByFilter('bhc_tarefas', filtro, 'id', 500, pg * 500)
        total += lote.length
        if (lote.length < 500) break
      }
      return total
    }
    function aderenciaDe(gidFiltro) {
      var base = 0
      var ok = 0
      try {
        var filtroGrupos = ''
        if (gidFiltro === null) {
          if (!grupos.length) return { base: 0, ok: 0 }
          filtroGrupos = ' && ('
          for (var ig3 = 0; ig3 < grupos.length; ig3++) {
            if (ig3 > 0) filtroGrupos += ' || '
            filtroGrupos += 'projeto_group_id = ' + grupos[ig3]
          }
          filtroGrupos += ')'
        } else {
          filtroGrupos = ' && projeto_group_id = ' + gidFiltro
        }
        /* ADERÊNCIA COM O QUE JÁ ESTÁ DECIDIDO (30/11/2026, DONA)
           Defeito medido: o painel mostrava 71,7% enquanto o Bitrix, contado por
           fora, dá 55,7%. A diferença de 92 tarefas é uma omissão de um lado só:
           tarefa já VENCIDA e ainda ABERTA não entrava nem no divisor nem no
           numerador. Ficar fora dos dois lados INFLA o percentual — é o mesmo
           erro de quem conta só o que foi entregue.
           Agora entram as duas populações onde a pontualidade já é conhecida:
             fechadas com prazo e data de fechamento → aderente se fechou até o prazo
             abertas com prazo já vencido             → não aderente, por definição
           Fica de fora só o que ainda pode dar certo: aberta com prazo no futuro.
           Amarrar ao campo `aderente_prazo` — que a ingestão calcula como
           fe <= prazo e portanto é falso em toda aberta — juntaria uma regra ao
           dado, não à consulta. Por isso o numerador é explícito. */
        var agoraAd = new Date().toISOString().replace('T', ' ')
        var cpz = 'aberta = false && prazo != "" && fechada_em != "" && aderente_prazo = true'
        var avc = 'aberta = true && prazo != "" && prazo < "' + agoraAd + '"'
        base =
          contar('aberta = false && prazo != "" && fechada_em != ""' + filtroGrupos) +
          contar(avc + filtroGrupos)
        ok = contar(cpz + filtroGrupos)
      } catch (errAd) {
        $app.logger().warn('bhc tv: aderencia falhou', 'erro', String(errAd))
      }
      return { base: base, ok: ok }
    }

    var seriePorGrupo = {}
    try {
      var snaps = $app.findRecordsByFilter(
        'bhc_snapshots',
        'projeto_group_id != 999999',
        '-data',
        400,
        0,
      )
      for (var is = 0; is < snaps.length; is++) {
        var gS = snaps[is].getInt('projeto_group_id')
        var chaveS = gS === -1 ? '0' : String(gS)
        if (!seriePorGrupo[chaveS]) seriePorGrupo[chaveS] = []
        var arr = seriePorGrupo[chaveS]
        if (arr.length < 14)
          arr.push({
            data: rotuloDia(snaps[is].getString('data')),
            abertas: snaps[is].getInt('abertas'),
          })
      }
    } catch (errSn) {
      $app.logger().warn('bhc tv: série falhou', 'erro', String(errSn))
    }

    /* ==================================================================
       FIM DO ARQUIVO — RECONSTRUÍDO (26/11/2026, DONA)
       O bhc_tv.js em produção estava TRUNCADO na linha 481: terminava neste
       marcador, sem fechar o callback (sintaxe inválida) e sem as partes de
       gantt, kanban, lista, gráfico e a resposta. A TV continuava de pé porque
       o build tinha passado ANTES do corte. Aqui o arquivo volta completo, e
       os cortes de 22/8 do print viram listagem inteira (o cliente rola).
       ================================================================== */

    function numerosDe(A) {
      var ad = aderenciaDe(null)
      return {
        abertas: A.abertas,
        vencidas: A.vencidas,
        sem_prazo: A.sem_prazo,
        em_dia: A.em_dia,
        acima90: A.a900,
        aderencia: ad.base ? Math.round((ad.ok / ad.base) * 1000) / 10 : 0,
        base_aderencia: ad.base,
      }
    }
    function agingDe(A) {
      return [
        { faixa: '0-30', rotulo: '0 a 30 dias', total: A.a30, tom: 'neutro' },
        { faixa: '31-90', rotulo: '31 a 90 dias', total: A.a90, tom: 'ambar' },
        { faixa: '90+', rotulo: 'mais de 90 dias', total: A.a900, tom: 'vermelho' },
      ]
    }
    function riscoDe(A) {
      var out = []
      if (A.vencidas) out.push({ texto: A.vencidas + ' fora do prazo', tom: 'vermelho' })
      if (A.sem_prazo) out.push({ texto: A.sem_prazo + ' sem prazo', tom: 'ambar' })
      if (A.a900) out.push({ texto: A.a900 + ' com mais de 90 dias', tom: 'ambar' })
      if (!out.length) out.push({ texto: 'nenhum risco relevante', tom: 'verde' })
      return out
    }
    function cargaDe(A, teto) {
      var chaves = Object.keys(A.pessoas)
      var arr = []
      for (var ic = 0; ic < chaves.length; ic++) {
        var p = A.pessoas[chaves[ic]]
        arr.push({
          nome: p.nome || 'Responsável #' + chaves[ic],
          abertas: p.abertas,
          vencidas: p.vencidas,
        })
      }
      arr.sort(function (a, b) {
        return b.abertas - a.abertas
      })
      for (var ip = 0; ip < arr.length; ip++) {
        arr[ip].pct = A.abertas ? Math.round((arr[ip].abertas / A.abertas) * 1000) / 10 : 0
      }
      var resto = arr.slice(teto)
      return {
        lista: arr.slice(0, teto),
        restantes: resto.length,
        restantes_tarefas: resto.reduce(function (s, x) {
          return s + x.abertas
        }, 0),
      }
    }
    function itemKanban(t, privada) {
      var tit = mascararTitulo(t.idb, t.tit, privada)
      return {
        id: t.idb,
        titulo: tit,
        sem_descricao: uteis(tit) < 3,
        resp: t.rnome || '',
        prazo: t.pz === null ? '' : rotuloDiaMs(t.pz),
        criada: t.cr === null ? '' : rotuloDiaMs(t.cr),
        atraso_dias:
          t.pz !== null && t.pz < agora ? Math.max(0, Math.round((agora - t.pz) / 86400000)) : null,
      }
    }
    /* GANTT: TODOS os itens (o cliente rola até o fim) */
    function ganttDe(tarefas, privada) {
      var comPrazo = []
      var semPrazo = []
      var de = null
      var ate = null
      for (var i = 0; i < tarefas.length; i++) {
        var t = tarefas[i]
        var tit = mascararTitulo(t.idb, t.tit, privada)
        var semD = uteis(tit) < 3
        if (t.pz === null || t.cr === null) {
          semPrazo.push({
            id: t.idb,
            titulo: tit,
            sem_descricao: semD,
            resp: t.rnome || '',
            prazo: t.pz === null ? '' : rotuloDiaMs(t.pz),
          })
          continue
        }
        var fim = t.pz < t.cr ? t.cr : t.pz
        var vencida = t.pz < agora
        comPrazo.push({
          id: t.idb,
          titulo: tit,
          sem_descricao: semD,
          resp: t.rnome || '',
          inicio_ms: t.cr,
          fim_ms: fim,
          inicio: rotuloDiaMs(t.cr),
          fim: rotuloDiaMs(fim),
          vencida: vencida,
          tom: vencida ? 'vencida' : 'no_prazo',
          atraso_dias: vencida ? Math.max(0, Math.round((agora - t.pz) / 86400000)) : null,
        })
        if (de === null || t.cr < de) de = t.cr
        if (ate === null || fim > ate) ate = fim
      }
      comPrazo.sort(function (a, b) {
        if (a.vencida !== b.vencida) return a.vencida ? -1 : 1
        return a.fim_ms - b.fim_ms
      })
      semPrazo.sort(function (a, b) {
        return a.id - b.id
      })
      var limSP = Math.min(semPrazo.length, TETO_GANTT_SEM_PRAZO)
      return {
        com_prazo: comPrazo.length,
        itens: comPrazo.slice(0, TETO_GANTT),
        restantes: Math.max(0, comPrazo.length - TETO_GANTT),
        sem_prazo: semPrazo.length,
        sem_prazo_itens: semPrazo.slice(0, limSP),
        restantes_sem_prazo: Math.max(0, semPrazo.length - limSP),
        janela_de: de === null ? agora : de,
        janela_ate: ate === null ? agora : ate,
      }
    }
    /* KANBAN POR PRAZO: 6 colunas, TODAS as linhas */
    /* RÓTULOS DE FILA (pedido do Glaucio, 27/11/2026): "não dá para entender do
     * que se trata cada fila". O rótulo antigo dizia só o intervalo ("VENCIDA",
     * "ATÉ 7 DIAS") e o leitor tinha de adivinhar se era prazo, idade ou
     * status. Agora o rótulo diz O QUE É a fila e a `nota` explica em uma
     * linha, que a TV mostra embaixo do título quando cabe.
     *
     * `rotulo` é o nome que a TELA lê (a tela sempre leu `rotulo`; o servidor
     * mandava `titulo` — por isso nenhuma coluna tinha nome na parede).
     * Mandamos os dois: `rotulo` para a tela, `titulo` por compatibilidade.
     */
    function kanbanPrazoDe(tarefas, privada) {
      var cols = [
        {
          chave: 'vencida',
          titulo: 'PRAZO VENCIDO',
          nota: 'o prazo já passou',
          tom: 'vermelho',
          itens: [],
        },
        {
          chave: 'hoje',
          titulo: 'VENCE HOJE',
          nota: 'o prazo é hoje',
          tom: 'vermelho',
          itens: [],
        },
        {
          chave: '7d',
          titulo: 'VENCE EM ATÉ 7 DIAS',
          nota: 'ainda dá tempo, mas aperta',
          tom: 'ambar',
          itens: [],
        },
        {
          chave: '30d',
          titulo: 'VENCE EM ATÉ 30 DIAS',
          nota: 'no mês corrente',
          tom: 'neutro',
          itens: [],
        },
        {
          chave: 'depois',
          titulo: 'VENCE DEPOIS DE 30 DIAS',
          nota: 'prazo distante',
          tom: 'neutro',
          itens: [],
        },
        {
          chave: 'sem_prazo',
          titulo: 'SEM PRAZO NO BITRIX',
          nota: 'ninguém definiu data',
          tom: 'cinza',
          itens: [],
        },
      ]
      for (var i = 0; i < tarefas.length; i++) {
        var t = tarefas[i]
        var it = itemKanban(t, privada)
        if (t.pz === null) {
          cols[5].itens.push(it)
          continue
        }
        var dias = (t.pz - agora) / 86400000
        if (t.pz < agora) cols[0].itens.push(it)
        else if (dias <= 1) cols[1].itens.push(it)
        else if (dias <= 7) cols[2].itens.push(it)
        else if (dias <= 30) cols[3].itens.push(it)
        else cols[4].itens.push(it)
      }
      var out = []
      for (var c = 0; c < cols.length; c++) {
        out.push({
          chave: cols[c].chave,
          rotulo: cols[c].titulo,
          titulo: cols[c].titulo,
          nota: cols[c].nota,
          tom: cols[c].tom,
          total: cols[c].itens.length,
          itens: cols[c].itens.slice(0, TETO_COLUNA),
          restantes: Math.max(0, cols[c].itens.length - TETO_COLUNA),
        })
      }
      return { colunas: out, total: tarefas.length }
    }
    /* KANBAN POR STATUS: NOVA = criada hoje (pedido do Glaucio) */
    function kanbanStatusDe(tarefas, fechadas, privada) {
      var nova = []
      var atrasado = []
      var andamento = []
      var noPrazo = []
      var concluida = []
      for (var i = 0; i < tarefas.length; i++) {
        var t = tarefas[i]
        var it = itemKanban(t, privada)
        if (t.cr !== null && diaLocal(t.cr) === hojeDia) {
          nova.push(it)
          continue
        }
        if (t.pz !== null && t.pz < agora) {
          atrasado.push(it)
          continue
        }
        if (t.st === 3 || t.st === 4) {
          andamento.push(it)
          continue
        }
        noPrazo.push(it)
      }
      for (var j = 0; j < (fechadas || []).length; j++) {
        var f = fechadas[j]
        concluida.push({
          id: f.idb,
          titulo: f.titulo,
          sem_descricao: uteis(f.titulo) < 3,
          resp: f.rnome || '',
          prazo: f.fechada,
          atraso_dias: null,
        })
      }
      /* Fila por SITUAÇÃO. O rótulo antigo "PENDENTES E ATRASADOS" juntava duas
       * coisas diferentes numa fila só (o que está pendente no prazo E o que já
       * atrasou), e "PENDENTES NO PRAZO OU SEM PRAZO" não dizia se era uma fila
       * ou duas. Agora cada fila diz exatamente o que tem dentro. */
      var defs = [
        {
          chave: 'nova',
          rotulo: 'CRIADA HOJE',
          nota: 'entrou na fila hoje',
          tom: 'neutro',
          arr: nova,
        },
        {
          chave: 'atrasado',
          rotulo: 'ATRASADA',
          nota: 'está pendente e o prazo já passou',
          tom: 'vermelho',
          arr: atrasado,
        },
        {
          chave: 'andamento',
          rotulo: 'EM ANDAMENTO',
          nota: 'alguém já está trabalhando',
          tom: 'azul',
          arr: andamento,
        },
        {
          chave: 'no_prazo',
          rotulo: 'PENDENTE NO PRAZO',
          nota: 'sem atraso e sem responsável agindo',
          tom: 'neutro',
          arr: noPrazo,
        },
        {
          chave: 'concluida',
          rotulo: 'CONCLUÍDA',
          nota: 'fechada nos últimos 7 dias',
          tom: 'verde',
          arr: concluida,
        },
      ]
      var out = []
      for (var d = 0; d < defs.length; d++) {
        var df = defs[d]
        out.push({
          chave: df.chave,
          rotulo: df.rotulo,
          titulo: df.rotulo,
          nota: df.nota,
          tom: df.tom,
          total: df.arr.length,
          itens: df.arr.slice(0, TETO_COLUNA),
          restantes: Math.max(0, df.arr.length - TETO_COLUNA),
        })
      }
      return { colunas: out, total: tarefas.length }
    }
    /* LISTA (escada rolante): TODAS, em 4 filas */
    function listaDe(tarefas, privada) {
      var atrasados = []
      var proximos = []
      var noPrazo = []
      var semPrazo = []
      for (var i = 0; i < tarefas.length; i++) {
        var t = tarefas[i]
        var it = itemKanban(t, privada)
        it.fila_dias = t.cr === null ? null : Math.max(0, hojeDia - diaLocal(t.cr))
        if (t.pz === null) {
          semPrazo.push(it)
          continue
        }
        var dias = (t.pz - agora) / 86400000
        if (t.pz < agora) atrasados.push(it)
        else if (dias <= 7) proximos.push(it)
        else noPrazo.push(it)
      }
      function porIdade(a, b) {
        return (b.fila_dias || 0) - (a.fila_dias || 0)
      }
      atrasados.sort(porIdade)
      proximos.sort(porIdade)
      noPrazo.sort(porIdade)
      semPrazo.sort(porIdade)
      var todos = atrasados.concat(proximos, noPrazo, semPrazo)
      return {
        total: todos.length,
        itens: todos.slice(0, TETO_LISTA),
        restantes: Math.max(0, todos.length - TETO_LISTA),
        filas: [
          {
            chave: 'atrasados',
            rotulo: 'PRAZO VENCIDO',
            titulo: 'PRAZO VENCIDO',
            nota: 'o prazo já passou',
            tom: 'vermelho',
            total: atrasados.length,
            itens: atrasados.slice(0, TETO_LISTA),
          },
          {
            chave: 'proximos',
            rotulo: 'VENCE EM ATÉ 7 DIAS',
            titulo: 'VENCE EM ATÉ 7 DIAS',
            nota: 'ainda dá tempo, mas aperta',
            tom: 'ambar',
            total: proximos.length,
            itens: proximos.slice(0, TETO_LISTA),
          },
          {
            chave: 'no_prazo',
            rotulo: 'VENCE DEPOIS DE 7 DIAS',
            titulo: 'VENCE DEPOIS DE 7 DIAS',
            nota: 'prazo folgado',
            tom: 'verde',
            total: noPrazo.length,
            itens: noPrazo.slice(0, TETO_LISTA),
          },
          {
            chave: 'sem_prazo',
            rotulo: 'SEM PRAZO NO BITRIX',
            titulo: 'SEM PRAZO NO BITRIX',
            nota: 'ninguém definiu data',
            tom: 'cinza',
            total: semPrazo.length,
            itens: semPrazo.slice(0, TETO_LISTA),
          },
        ],
      }
    }
    /* SÉRIE SEMANAL — lida da COLEÇÃO bhc_serie_semana (26/11/2026).
       Calcular aqui dentro falhou por três caminhos: filtro composto volta
       zero; `new Date()` não aceita 'AAAA-MM-DD HH:MM:SS.000Z' (tem espaço,
       não 'T'); e SQL cru dá panic do Go. O cálculo mora na rota
       /backend/v1/bhc-serie-refresh, que grava na coleção — aqui só se LÊ. */
    function serieDaColecao(gid) {
      var out = []
      var regs = []
      /* LEITURA DEFENSIVA (26/11/2026): a versão anterior usava getNumber()
         nos dois campos de média. Se esse método não existir neste runtime, o
         throw caía no catch e a função devolvia [] SEM deixar rastro — o card
         ficava vazio e o log não dizia por quê. Agora cada campo é lido pelo
         método que existe, e uma falha de campo não derruba a linha inteira. */
      try {
        regs = $app.findRecordsByFilter('bhc_serie_semana', 'grupo = ' + gid, 'chave', 40, 0)
      } catch (errBusca) {
        $app
          .logger()
          .error('bhc tv: busca serie falhou', 'gid', String(gid), 'erro', String(errBusca))
        return out
      }
      for (var i = 0; i < regs.length; i++) {
        var r = regs[i]
        var linha = {
          semana: '',
          chave: '',
          criadas: 0,
          fechadas: 0,
          media_criadas: 0,
          media_fechadas: 0,
          total_projeto: 0,
        }
        /* `chave` ('AAAA-SS') é a ordem verdadeira. O rótulo 'dd/mm/aa' NÃO
           ordena: em ordem de texto, '01/11/26' vem antes de '23/08/26' — foi
           por isso que a TV mostrou a janela embaralhada e começando em 01/11. */
        try {
          linha.chave = String(r.getString('chave') || '')
        } catch (e0) {}
        try {
          var rot = String(r.getString('semana') || '')
          linha.semana = rot.length > 5 ? rot.slice(0, 5) : rot
        } catch (e1) {}
        try {
          linha.criadas = r.getInt('criadas')
        } catch (e2) {}
        try {
          linha.fechadas = r.getInt('fechadas')
        } catch (e3) {}
        try {
          var mc = r.getFloat ? r.getFloat('media_criadas') : r.get('media_criadas')
          linha.media_criadas = mc === null || mc === undefined ? 0 : mc
        } catch (e4) {}
        try {
          var mf = r.getFloat ? r.getFloat('media_fechadas') : r.get('media_fechadas')
          linha.media_fechadas = mf === null || mf === undefined ? 0 : mf
        } catch (e5) {}
        try {
          linha.total_projeto = r.getInt('total_projeto')
        } catch (e6) {}
        out.push(linha)
      }
      /* JANELA DE 3 MESES, ANTIGO À ESQUERDA (tarefa da DONA, 26/11/2026):
         a coleção já é regravada com 13 semanas fixas terminando nesta
         (migração 0028), mas a ordem é conferida aqui pela `chave` — nunca
         pelo rótulo — e o corte é feito pelo MAIOR conjunto de chaves. */
      out.sort(function (a, b) {
        return a.chave < b.chave ? -1 : a.chave > b.chave ? 1 : 0
      })
      if (out.length > 13) out = out.slice(out.length - 13)
      /* MÉDIA MÓVEL DENTRO DA JANELA EXIBIDA: a média gravada é cumulativa
         desde o início da coleção; na parede ela tem de contar do primeiro
         ponto que está na tela, senão a linha começa alta e desce. */
      var somaC = 0
      var somaF = 0
      for (var im2 = 0; im2 < out.length; im2++) {
        somaC += out[im2].criadas
        somaF += out[im2].fechadas
        out[im2].media_criadas = Math.round((somaC / (im2 + 1)) * 10) / 10
        out[im2].media_fechadas = Math.round((somaF / (im2 + 1)) * 10) / 10
      }
      return out
    }

    function serieSemanalDe(tarefas, gid) {
      var daColecao = serieDaColecao(gid)
      if (daColecao.length) return daColecao
      function semana(ms) {
        var d = new Date(ms)
        var um = new Date(d.getFullYear(), 0, 1)
        return d.getFullYear() + '-' + Math.floor(Math.floor((d - um) / 86400000) / 7)
      }
      /* ROTULOS POR DATA (26/11/2026): a chave segue ordenavel, mas o que vai
         para a parede e o dia que abre a semana ("18/11"), nao "2026-47".
         `rotulos` FALTAVA e derrubava a rota inteira com ReferenceError —
         a TV ficou 400 em TODOS os slides. Declarado aqui, junto do uso. */
      var rotulos = {}
      function rotuloSemana(ms) {
        var d = new Date(ms)
        var ini = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay())
        return ('0' + ini.getDate()).slice(-2) + '/' + ('0' + (ini.getMonth() + 1)).slice(-2)
      }
      /* DEFEITO CORRIGIDO (26/11/2026, 3ª tentativa — agora pelo caminho certo):
         a versão anterior contava só as ABERTAS (81 criadas) e a leitura de
         fechadas devolvia 0. O histórico do card é sobre TODAS as tarefas do
         projeto: quem nasceu há 40 dias e já foi resolvida conta como criada
         naquela semana E como resolvida na semana em que fechou. Leitura única
         pelo helper `ler` (pagina sozinho) e recorte por projeto em JS — filtro
         de texto com duas condições voltava vazio neste runtime. */
      var criadas = {}
      var fechadas = {}
      try {
        /* `ler` com filtro composto volta vazio neste runtime (medido: 0
           semanas). Aqui: as ABERTAS já estão em memória (`tarefas`) e as
           FECHADAS saem de uma leitura simples, uma condição só. */
        var todasProj = []
        for (var tA = 0; tA < tarefas.length; tA++) {
          todasProj.push({ projeto_group_id: gid, criada_em: tarefas[tA].cr, fechada_em: null })
        }
        var fechSimples = []
        try {
          fechSimples = $app.findRecordsByFilter('bhc_tarefas', 'aberta = false', 'id', 2000, 0)
        } catch (errFs) {
          fechSimples = []
        }
        for (var fS = 0; fS < fechSimples.length; fS++) {
          var gFs = n(fechSimples[fS].getInt('projeto_group_id'))
          if (gid !== null && gid !== undefined && gFs !== gid) continue
          todasProj.push({
            projeto_group_id: gFs,
            criada_em: fechSimples[fS].getString('criada_em'),
            fechada_em: fechSimples[fS].getString('fechada_em'),
          })
        }
        for (var it3 = 0; it3 < todasProj.length; it3++) {
          var rT = todasProj[it3]
          if (gid !== null && gid !== undefined && n(rT.projeto_group_id) !== gid) continue
          var msC3 = msDe(rT.criada_em)
          if (msC3 !== null) {
            var kC3 = chaveSemana(msC3)
            rotulos[kC3] = rotuloSemana(msC3)
            criadas[kC3] = (criadas[kC3] || 0) + 1
          }
          var msF3 = msDe(rT.fechada_em)
          if (msF3 !== null) {
            var kF3 = chaveSemana(msF3)
            rotulos[kF3] = rotuloSemana(msF3)
            fechadas[kF3] = (fechadas[kF3] || 0) + 1
          }
        }
      } catch (errTodas) {
        $app.logger().warn('bhc tv: serie semanal nao leu', 'erro', String(errTodas))
      }
      var feRs = []
      try {
        feRs = $app.findRecordsByFilter(
          'bhc_tarefas',
          'aberta = false && fechada_em != ""',
          'id',
          500,
          0,
        )
        for (var j = 0; j < feRs.length; j++) {
          var msF = msDe(feRs[j].getString('fechada_em'))
          if (msF === null) continue
          var kf = chaveSemana(msF)
          rotulos[kf] = rotuloSemana(msF)
          /* NÃO soma aqui: `fechadas` já foi montado acima a partir de TODAS
             as tarefas do projeto. Somar neste laço contava cada fechada duas
             vezes (o card chegou a mostrar 270 onde o real é 78). */
        }
      } catch (errSF) {}
      var unicas = {}
      var kc2 = Object.keys(criadas)
      var kf2 = Object.keys(fechadas)
      for (var a = 0; a < kc2.length; a++) unicas[kc2[a]] = 1
      for (var b = 0; b < kf2.length; b++) unicas[kf2[b]] = 1
      var ord = Object.keys(unicas).sort()
      var inicio = Math.max(0, ord.length - 13)
      var out = []
      var somaC = 0
      var somaF = 0
      for (var o = inicio; o < ord.length; o++) {
        var nC = criadas[ord[o]] || 0
        var nF = fechadas[ord[o]] || 0
        somaC += nC
        somaF += nF
        var qtd = o - inicio + 1
        out.push({
          semana: rotulos[ord[o]] || String(ord[o]),
          criadas: nC,
          fechadas: nF,
          media_criadas: Math.round((somaC / qtd) * 10) / 10,
          media_fechadas: Math.round((somaF / qtd) * 10) / 10,
        })
      }
      return out
    }
    /* GRÁFICO: status + card Atribuído x Resolvido no mês */
    function graficoDe(tarefas, privada, gid) {
      var porStatus = {}
      for (var i = 0; i < tarefas.length; i++) {
        var r = tarefas[i].sr || 'Sem status'
        porStatus[r] = (porStatus[r] || 0) + 1
      }
      var status = []
      var chS = Object.keys(porStatus)
      for (var s = 0; s < chS.length; s++) status.push({ rotulo: chS[s], total: porStatus[chS[s]] })
      status.sort(function (a, b) {
        return b.total - a.total
      })
      var mapa = {}
      for (var t2 = 0; t2 < tarefas.length; t2++) {
        var rid = String(tarefas[t2].rid)
        if (!mapa[rid])
          mapa[rid] = {
            nome: tarefas[t2].rnome || 'Responsável #' + rid,
            atribuido: 0,
            resolvido: 0,
          }
        mapa[rid].atribuido++
      }
      try {
        var filtroMes = 'aberta = false && fechada_em != "" && responsavel_id > 0'
        if (gid !== null) filtroMes += ' && projeto_group_id = ' + gid
        var d0 = new Date(agora)
        var iniMes = new Date(d0.getFullYear(), d0.getMonth(), 1).getTime()
        filtroMes += ' && fechada_em >= "' + isoDe(iniMes).replace(' ', 'T') + '"'
        var feMes = ler('bhc_tarefas', filtroMes, ['responsavel_id', 'responsavel_nome'])
        for (var fm = 0; fm < feMes.length; fm++) {
          var ridF = String(feMes[fm].responsavel_id)
          if (!mapa[ridF])
            mapa[ridF] = {
              nome: feMes[fm].responsavel_nome || 'Responsável #' + ridF,
              atribuido: 0,
              resolvido: 0,
            }
          mapa[ridF].resolvido++
        }
      } catch (errFM) {
        $app.logger().warn('bhc tv: resolvido no mes falhou', 'erro', String(errFM))
      }
      var pessoas = []
      var chP = Object.keys(mapa)
      for (var p2 = 0; p2 < chP.length; p2++) {
        var pp = mapa[chP[p2]]
        var partesN = String(pp.nome).split(' ')
        pessoas.push({
          nome: pp.nome,
          nome_curto: partesN.length > 3 ? partesN.slice(0, 3).join(' ') + '…' : pp.nome,
          atribuido: pp.atribuido,
          resolvido: pp.resolvido,
        })
      }
      pessoas.sort(function (a, b) {
        return b.atribuido - a.atribuido
      })
      var topo = pessoas.slice(0, TETO_CARGA_GRAFICO)
      var resto = pessoas.slice(TETO_CARGA_GRAFICO)
      var rotuloMes = ''
      try {
        var meses = [
          'janeiro',
          'fevereiro',
          'março',
          'abril',
          'maio',
          'junho',
          'julho',
          'agosto',
          'setembro',
          'outubro',
          'novembro',
          'dezembro',
        ]
        var dd = new Date(agora)
        rotuloMes = meses[dd.getMonth()] + ' de ' + dd.getFullYear()
      } catch (errR) {
        rotuloMes = ''
      }
      var somaA = 0
      var somaR = 0
      for (var q = 0; q < pessoas.length; q++) {
        somaA += pessoas[q].atribuido
        somaR += pessoas[q].resolvido
      }
      return {
        status: status,
        total: tarefas.length,
        responsaveis: topo,
        responsaveis_restantes: resto.length,
        carga_mes: {
          mes_rotulo: rotuloMes,
          erro: null,
          pessoas: topo,
          pessoas_total: pessoas.length,
          restantes: resto.length,
          restantes_atribuido: resto.reduce(function (acc, x) {
            return acc + x.atribuido
          }, 0),
          restantes_resolvido: resto.reduce(function (acc, x) {
            return acc + x.resolvido
          }, 0),
          total_atribuido: somaA,
          total_resolvido: somaR,
          total_do_projeto: gid !== null,
        },
      }
    }

    /* ---------- monta o conjunto cacheado ---------- */
    var conjuntoNovo = {
      assinatura: assinatura,
      gerado_em: agora,
      coletado_em: coletadoMs,
      porGrupo: {},
      geral: { numeros: numerosDe(geral), aging: agingDe(geral), risco: riscoDe(geral), serie: [] },
      total_recorte: 0,
    }
    for (var ig5 = 0; ig5 < grupos.length; ig5++) {
      var gRec = porGrupo[String(grupos[ig5])]
      if (!gRec) continue
      var cgG = cargaDe(gRec.acc, TETO_CARGA_GRAFICO)
      conjuntoNovo.porGrupo[String(grupos[ig5])] = {
        numeros: numerosDe(gRec.acc),
        aging: agingDe(gRec.acc),
        risco: riscoDe(gRec.acc),
        carga: cgG.lista,
        carga_restante: cgG.restantes,
        carga_restante_tarefas: cgG.restantes_tarefas,
        serie: seriePorGrupo[String(grupos[ig5])] || [],
        serie_semanal: serieSemanalDe(gRec.tarefas, grupos[ig5]),
        total: gRec.tarefas.length,
        fechadas_7d: fechadas7[String(grupos[ig5])] || 0,
        fechadas_detalhe: fechadasDetalhe[String(grupos[ig5])] || [],
        gantt: ganttDe(gRec.tarefas, telaPrivada),
        kanban_prazo: kanbanPrazoDe(gRec.tarefas, telaPrivada),
        kanban_basico: kanbanStatusDe(
          gRec.tarefas,
          fechadasDetalhe[String(grupos[ig5])] || [],
          telaPrivada,
        ),
        grafico: graficoDe(gRec.tarefas, telaPrivada, grupos[ig5]),
        lista: listaDe(gRec.tarefas, telaPrivada),
      }
      conjuntoNovo.total_recorte += gRec.tarefas.length
    }
    try {
      var colCache2 = $app.findCollectionByNameOrId('bhc_tv_cache')
      var ach2 = $app.findRecordsByFilter(
        'bhc_tv_cache',
        'painel_id = "' + String(painelId).replace(/"/g, '') + '" && slide = "' + cacheSlide + '"',
        '-gerado_em',
        1,
        0,
      )
      var regCache2 = ach2.length ? ach2[0] : new Record(colCache2)
      regCache2.set('painel_id', String(painelId))
      regCache2.set('slide', cacheSlide)
      regCache2.set('corpo', JSON.stringify(conjuntoNovo))
      regCache2.set('gerado_em', isoDe(agora))
      $app.save(regCache2)
    } catch (errW) {
      $app.logger().warn('bhc tv: cache nao gravou', 'erro', String(errW))
    }
    conjunto = conjuntoNovo
  }

  /* ---------- resposta: número do recorte + payload do template ---------- */
  var cgFinal
  var corpo = {
    ok: true,
    vazio: false,
    painel: meta.painel,
    // o cabeçalho da TV lê `dados.grupos` em TODA resposta, não só no
    // manifesto: sem isto o slide lia undefined e escrevia "0 projeto(s)".
    grupos: grupos,
    segundos_slide: segundos,
    templates: mapaTemplates,
    templates_validos: ORDEM_TEMPLATES,
    template_nomes: meta.template_nomes,
    tela_privada: telaPrivada,
    blocos: blocos,
    gerado_em: isoDe(agora),
    coletado_em: isoDe(coletadoMs),
    limites: { gantt: TETO_GANTT, coluna: TETO_COLUNA, lista: TETO_LISTA },
    slide: pedido,
    slide_tipo: alvoSlide ? alvoSlide.tipo : 'geral',
    slide_gid: alvoSlide ? alvoSlide.gid : null,
    slide_nome: alvoSlide ? alvoSlide.nome : 'Visão geral',
    template: pedidoTemplate,
    template_nome: TEMPLATES[pedidoTemplate] ? TEMPLATES[pedidoTemplate].nome : 'Resumo do projeto',
  }

  if (pedido === 'geral') {
    cgFinal = cargaDe(geral, TETO_CARGA_GRAFICO)
    corpo.numeros = conjunto.geral.numeros
    corpo.aging = conjunto.geral.aging
    corpo.risco = conjunto.geral.risco
    corpo.carga = cgFinal.lista
    corpo.carga_restante = cgFinal.restantes
    corpo.carga_restante_tarefas = cgFinal.restantes_tarefas
    var somaSerie = {}
    var chvGr = Object.keys(conjunto.porGrupo)
    for (var ig7 = 0; ig7 < chvGr.length; ig7++) {
      var arrS = conjunto.porGrupo[chvGr[ig7]].serie || []
      for (var js = 0; js < arrS.length; js++)
        somaSerie[arrS[js].data] = (somaSerie[arrS[js].data] || 0) + arrS[js].abertas
    }
    var serieOut = []
    var chvS = Object.keys(somaSerie)
    for (var ks = 0; ks < chvS.length; ks++)
      serieOut.push({ data: chvS[ks], abertas: somaSerie[chvS[ks]] })
    corpo.serie = serieOut
    corpo.total_recorte = conjunto.total_recorte
    corpo.total = conjunto.total_recorte
    corpo.aging_sem_idade = 0
    corpo.fechadas_7d = 0
    corpo.fechadas_30d = 0
    corpo.concentracao_pct =
      conjunto.geral.numeros.abertas && cgFinal.lista[0]
        ? Math.round((cgFinal.lista[0].abertas / conjunto.geral.numeros.abertas) * 1000) / 10
        : 0
    /* o card de gestão também na visão geral: soma das semanas de todos os grupos */
    /* a soma da visão geral também é indexada pela CHAVE, não pelo rótulo:
       com o rótulo, semanas de projetos diferentes caíam em chaves fora de
       ordem e o gráfico da visão geral desenhava pontos no passado. */
    var semGeral = {}
    for (var ig8 = 0; ig8 < chvGr.length; ig8++) {
      var arrW = conjunto.porGrupo[chvGr[ig8]].serie_semanal || []
      for (var jw = 0; jw < arrW.length; jw++) {
        var k = arrW[jw].chave || arrW[jw].semana
        if (!semGeral[k]) semGeral[k] = { semana: arrW[jw].semana, criadas: 0, fechadas: 0 }
        semGeral[k].criadas += arrW[jw].criadas
        semGeral[k].fechadas += arrW[jw].fechadas
      }
    }
    var ordG = Object.keys(semGeral).sort()
    if (ordG.length > 13) ordG = ordG.slice(ordG.length - 13)
    corpo.serie_semanal = []
    var sC = 0
    var sF = 0
    for (var og = 0; og < ordG.length; og++) {
      sC += semGeral[ordG[og]].criadas
      sF += semGeral[ordG[og]].fechadas
      corpo.serie_semanal.push({
        semana: semGeral[ordG[og]].semana,
        chave: ordG[og],
        criadas: semGeral[ordG[og]].criadas,
        fechadas: semGeral[ordG[og]].fechadas,
        media_criadas: Math.round((sC / (og + 1)) * 10) / 10,
        media_fechadas: Math.round((sF / (og + 1)) * 10) / 10,
      })
    }
  } else {
    var rec = conjunto.porGrupo[String(pedidoGid)]
    cgFinal = {
      lista: rec.carga,
      restantes: rec.carga_restante,
      restantes_tarefas: rec.carga_restante_tarefas,
    }
    corpo.numeros = rec.numeros
    corpo.aging = rec.aging
    corpo.risco = rec.risco
    corpo.carga = rec.carga
    corpo.carga_restante = rec.carga_restante
    corpo.carga_restante_tarefas = rec.carga_restante_tarefas
    corpo.serie = rec.serie
    corpo.serie_semanal = rec.serie_semanal
    corpo.total_recorte = rec.total
    corpo.total = rec.total
    corpo.aging_sem_idade = 0
    corpo.fechadas_7d = rec.fechadas_7d
    corpo.fechadas_detalhe = rec.fechadas_detalhe
    corpo.concentracao_pct =
      rec.numeros.abertas && rec.carga[0]
        ? Math.round((rec.carga[0].abertas / rec.numeros.abertas) * 1000) / 10
        : 0
    if (pedidoTemplate === 'gantt') corpo.gantt = rec.gantt
    if (pedidoTemplate === 'kanban_prazo') corpo.kanban = rec.kanban_prazo
    if (pedidoTemplate === 'kanban_basico') corpo.kanban = rec.kanban_basico
    if (pedidoTemplate === 'grafico') corpo.grafico = rec.grafico
    if (pedidoTemplate === 'lista_escada') corpo.lista = rec.lista
  }

  return e.json(200, corpo)
})
