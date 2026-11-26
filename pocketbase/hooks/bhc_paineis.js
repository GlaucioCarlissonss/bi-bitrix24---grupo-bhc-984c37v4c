// PAINÉIS DE TV — gestão pela tela /paineis, nunca por PATCH direto.
//
// POR QUE UMA ROTA E NÃO A API DA COLEÇÃO: bhc_paineis tem updateRule/
// createRule/deleteRule nulos de propósito. Só administrador lê a coleção (a
// tela precisa listar), e ninguém grava por PATCH — testado, 403. Quem grava é
// esta rota, que confere sessão de administrador, valida e registra no log. A
// chave da TV é justamente o que não pode ser trocado por um erro de tela:
// trocá-la apaga a parede de alguém.
//
// UMA ROTA, AÇÕES NO CORPO. `action` diz o que fazer — list, salvar, duplicar,
// apagar, novo_token. Um arquivo por ação multiplicaria por cinco a chance de
// uma delas ficar para trás na próxima mudança.
//
// O TOKEN NASCE ALEATÓRIO AQUI (40 caracteres) e só aparece para quem tem sessão
// de administrador: é ele que a tela transforma em /tv?k=... para copiar.
//
// CONTRATO COM A TELA (corrigido em 26/11/2026, tarefa da DONA):
//   A tela /paineis lê `group_id`, `nome`, `abertas`, `no_topo` e `total` em
//   cada projeto. Esta rota devolvia só `grupo` — e `grupos.includes(undefined)`
//   é sempre falso, então o checkbox nunca marcava, o contador ficava em 0 e
//   "Criar painel" recusava com "escolha pelo menos um projeto". `grupo`
//   continua sendo devolvido por compatibilidade, mas quem manda é `group_id`.
//   Mesma família de erro no SALVAR: a tela manda `titulo`, `segundos_slide` e
//   `blocos`; a rota lia só `tv_titulo` e `ritmo` e ignorava `blocos` — o título
//   digitado e a escolha de blocos sumiam sem erro. Agora aceita os dois nomes e
//   grava sempre nos campos reais da coleção.
//
// A LISTA traz os 10 projetos com mais abertas, em ordem decrescente, medidos no
// dado (contagem em bhc_tarefas) — nunca lista fixa no código. "Sem projeto"
// (gid 0) NÃO entra: é tarefa sem grupo no Bitrix, não é projeto. Além dos dez,
// entra também TODO projeto já marcado em algum painel, com `no_topo: false`:
// sem isso, abrir um painel salvo com projeto pequeno não mostra esse projeto e
// a próxima gravação o apagaria em silêncio — apagar sem o admin ver é pior que
// mostrar a verdade.
//
// MÁXIMO 5 projetos por painel: o 6º volta 400 com motivo 'limite_projetos'.
// Desmarcar é sempre permitido (o limite é do que fica marcado).
//
// RITMO: padrão 60 s, faixa 30..600. Valor fora da faixa é preso na faixa.
// Quando o campo NÃO vem no corpo, o gravado é preservado: o painel que está na
// parede com 20 s continua com 20 s até alguém salvar o campo.
//
// TÍTULO DA TV (`tv_titulo`): texto do cabeçalho da parede, separado do `nome`
// interno da lista. Vazio conta como "usa o nome".
//
// ARMADILHA DO JSVM: o callback roda em outro pool de VM — nada declarado fora
// dele existe em tempo de execução. Tudo inline.
//
// LEITURA SEMPRE COM 5 ARGUMENTOS em findRecordsByFilter: o 6º (objeto de
// params) derrubava o runtime com 500 sem log de hook (medido em 25/11/2026 na
// rota da TV). Não reintroduzir. E leitura agregada nunca por SQL cru: dá panic
// do Go que o try/catch do JS não pega.
routerAdd('POST', '/backend/v1/bhc-paineis', (e) => {
  // ---------- constantes de produto ----------
  var LIMITE_LISTA = 10 // quantos projetos a tela de gestão oferece
  var MAX_PROJETOS = 5 // quantos um painel pode mostrar
  var RITMO_PADRAO = 60
  var RITMO_MIN = 30
  var RITMO_MAX = 600
  // ---------- templates de visual ----------
  // 'resumo' é o slide que já existia. Os demais são os modelos pedidos em
  // 26/11/2026. Lista fechada: template desconhecido vindo da tela tem que ser
  // recusado aqui, não virar slide vazio na parede.
  var TEMPLATES_VALIDOS = [
    'resumo',
    'gantt',
    'kanban_prazo',
    'kanban_basico',
    'grafico',
    'lista_escada',
  ]
  var TEMPLATES_NOMES = {
    resumo: 'Resumo do projeto',
    gantt: 'Gantt por prazo',
    kanban_prazo: 'Kanban por prazo',
    kanban_basico: 'Kanban por status',
    grafico: 'Gráfico',
    lista_escada: 'Lista (escada rolante)',
  }
  var BLOCOS_VALIDOS = ['numeros', 'aging', 'carga', 'serie', 'risco']
  var TITULO_MAX = 60

  // ---------- autorização ----------
  // Sessão de administrador OU o token de serviço do N8N (o mesmo da ingestão).
  // A chave de TV de um painel NÃO abre esta rota: uma chave que fica colada na
  // parede não pode editar painel.
  var porSessao = false
  try {
    porSessao = !!e.auth && e.auth.getBool('admin') === true
  } catch (x1) {
    porSessao = false
  }
  var porToken = false
  try {
    var esperado = ($secrets.get('BHC_EVENTO_TOKEN') || '').trim()
    var recebido = String(e.request.header.get('X-Bhc-Token') || '').trim()
    porToken = !!esperado && recebido === esperado
  } catch (x2) {}
  if (!porSessao && !porToken) {
    return e.json(401, { ok: false, mensagem: 'Somente administrador.' })
  }

  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (x3) {
    corpo = {}
  }
  var acao = String(corpo.action || corpo.acao || 'list')

  // ---------- LIST ----------
  if (acao === 'list') {
    // (1) contagem de abertas por grupo — FILTRO IGUAL AO DA TV (provado em
    // produção): 'aberta = true && removida != true', ordenado por 'id'. O sort
    // '-prazo' com prazo vazio derrubava a leitura e o catch silencioso devolvia
    // lista vazia (a tela dizia "nenhum projeto" com 3.585 tarefas no banco).
    // Nunca ordenar por campo anulável aqui.
    var contagem = {}
    var semProjeto = 0
    try {
      var pagA = 0
      while (true) {
        var loteA = $app.findRecordsByFilter(
          'bhc_tarefas',
          'aberta = true && removida != true',
          'id',
          500,
          pagA * 500,
        )
        if (!loteA.length) break
        for (var ia = 0; ia < loteA.length; ia++) {
          // CAMPO CERTO: 'projeto_group_id' nesta coleção (é o que o bhc_tv.js
          // lê). 'grupo' não existe aqui e devolvia 0 sempre.
          var gAt = loteA[ia].getInt('projeto_group_id')
          if (!gAt) {
            semProjeto++
            continue
          }
          contagem[String(gAt)] = (contagem[String(gAt)] || 0) + 1
        }
        if (loteA.length < 500) break
        pagA++
      }
    } catch (x4) {
      $app.logger().error('bhc-paineis list: leitura de abertas falhou', 'erro', String(x4))
    }

    // (2) nome e total do cadastro de projetos. CAMPO REAL: 'group_id' — com ele
    // errado todo projeto aparecia como "Projeto 331" em vez de "Implantação
    // SpinCare".
    var nomes = {}
    var totais = {}
    var totalProjetos = 0
    var totalComFila = 0
    try {
      var regsProj = $app.findRecordsByFilter('bhc_projetos', '', 'group_id', 500, 0)
      totalProjetos = regsProj.length
      for (var ipr = 0; ipr < regsProj.length; ipr++) {
        var gPr = regsProj[ipr].getInt('group_id')
        nomes[String(gPr)] = regsProj[ipr].getString('nome')
        totais[String(gPr)] = regsProj[ipr].getInt('tarefas_total')
        if (regsProj[ipr].getInt('abertas') > 0) totalComFila++
      }
    } catch (x5) {}

    // (3) painéis — LIDOS ANTES DA LISTA: é o painel que decide quais projetos
    // fora do top 10 precisam aparecer na lista.
    var paineis = []
    var marcadosEmPainel = {}
    try {
      var regsPainel = $app.findRecordsByFilter('bhc_paineis', '', '-created', 200, 0)
      for (var ipn = 0; ipn < regsPainel.length; ipn++) {
        var reg = regsPainel[ipn]
        var grps = []
        try {
          grps = JSON.parse(reg.getString('grupos') || '[]') || []
        } catch (x6) {
          grps = []
        }
        var tpls = {}
        try {
          tpls = JSON.parse(reg.getString('templates') || '{}') || {}
        } catch (x7) {
          tpls = {}
        }
        // o painel antigo não tem templates: a tela mostra 'resumo' marcado,
        // que é exatamente o slide que ele já exibe hoje
        var grpsLimpos = []
        for (var ig = 0; ig < grps.length; ig++) {
          var gLimpo = parseInt(grps[ig], 10)
          if (isNaN(gLimpo)) continue
          grpsLimpos.push(gLimpo)
          marcadosEmPainel[String(gLimpo)] = true
        }
        var ritmoReg = reg.getInt('tv_segundos_slide') || RITMO_PADRAO
        paineis.push({
          id: reg.id,
          nome: reg.getString('nome'),
          slug: reg.getString('slug'),
          // os DOIS nomes: a tela lê `titulo`, a parede lê `tv_titulo`
          titulo: reg.getString('tv_titulo'),
          tv_titulo: reg.getString('tv_titulo'),
          grupos: grpsLimpos,
          templates: tpls,
          // idem no ritmo: a tela lê `tv_segundos_slide`
          tv_segundos_slide: ritmoReg,
          ritmo: ritmoReg,
          tv_blocos: reg.getString('tv_blocos') || '',
          tela_privada: reg.getBool('tela_privada') === true,
          ativo: reg.getBool('ativo') === true,
          token: reg.getString('token'),
          criado: reg.getString('created'),
        })
      }
    } catch (x8) {}

    // (4) ordem por fila aberta, do maior para o menor
    var todos = []
    var chavesCont = Object.keys(contagem)
    for (var ic = 0; ic < chavesCont.length; ic++) {
      todos.push({
        group_id: parseInt(chavesCont[ic], 10),
        grupo: parseInt(chavesCont[ic], 10),
        abertas: contagem[chavesCont[ic]],
      })
    }
    todos.sort(function (a, b) {
      return b.abertas - a.abertas
    })

    // (5) os 10 maiores na lista; o resto só se já estiver marcado em painel
    var projetos = []
    var jaNaLista = {}
    var corte = todos.length < LIMITE_LISTA ? todos.length : LIMITE_LISTA
    for (var it = 0; it < corte; it++) {
      projetos.push({
        group_id: todos[it].group_id,
        grupo: todos[it].grupo,
        abertas: todos[it].abertas,
        no_topo: true,
        nome: '',
        total: 0,
      })
      jaNaLista[String(todos[it].group_id)] = true
    }
    var chavesMarcadas = Object.keys(marcadosEmPainel)
    for (var imk = 0; imk < chavesMarcadas.length; imk++) {
      if (jaNaLista[chavesMarcadas[imk]]) continue
      var gExtra = parseInt(chavesMarcadas[imk], 10)
      if (isNaN(gExtra) || gExtra <= 0) continue
      projetos.push({
        group_id: gExtra,
        grupo: gExtra,
        abertas: contagem[chavesMarcadas[imk]] || 0,
        no_topo: false,
        nome: '',
        total: 0,
      })
      jaNaLista[chavesMarcadas[imk]] = true
    }

    // (6) nome e total em cada projeto — nunca campo vazio: a tela mostra o nome
    for (var ipp = 0; ipp < projetos.length; ipp++) {
      var chaveP = String(projetos[ipp].group_id)
      projetos[ipp].nome = nomes[chaveP] || 'Projeto ' + chaveP
      projetos[ipp].total = totais[chaveP] || 0
    }

    return e.json(200, {
      ok: true,
      projetos: projetos,
      paineis: paineis,
      total_projetos: totalProjetos,
      total_com_fila: totalComFila,
      sem_projeto_abertas: semProjeto,
      limite_lista: LIMITE_LISTA,
      max_projetos: MAX_PROJETOS,
      ritmo_padrao: RITMO_PADRAO,
      ritmo_min: RITMO_MIN,
      ritmo_max: RITMO_MAX,
      ritmo: { padrao: RITMO_PADRAO, min: RITMO_MIN, max: RITMO_MAX },
      // padrão da casa: a tela usa quando o painel ainda não salvou blocos
      padrao: {
        segundos_slide: RITMO_PADRAO,
        blocos: { numeros: true, aging: true, carga: true, serie: true, risco: true },
      },
      templates_validos: TEMPLATES_VALIDOS.slice(0),
      templates_nomes: TEMPLATES_NOMES,
      titulo_max: TITULO_MAX,
    })
  }

  // ---------- SALVAR (com ou sem id: cria ou atualiza) ----------
  if (acao === 'salvar') {
    var nomeNovo = String(corpo.nome || '').trim()
    if (!nomeNovo) {
      return e.json(400, { ok: false, mensagem: 'O painel precisa de um nome.' })
    }
    var gruposNovos = []
    var brutoGrupos = corpo.grupos || []
    for (var ig2 = 0; ig2 < brutoGrupos.length; ig2++) {
      var gNum = parseInt(String(brutoGrupos[ig2]).replace(/[^0-9]/g, ''), 10)
      if (!isNaN(gNum) && gNum > 0 && gruposNovos.indexOf(gNum) < 0) gruposNovos.push(gNum)
    }
    if (!gruposNovos.length) {
      return e.json(400, { ok: false, mensagem: 'Escolha pelo menos um projeto.' })
    }
    if (gruposNovos.length > MAX_PROJETOS) {
      return e.json(400, {
        ok: false,
        motivo: 'limite_projetos',
        mensagem:
          'No máximo ' +
          MAX_PROJETOS +
          ' projetos por painel: este pedido tem ' +
          gruposNovos.length +
          '. Desmarque ' +
          (gruposNovos.length - MAX_PROJETOS) +
          ' para salvar.',
      })
    }

    // TEMPLATES: { "331": ["gantt","lista_escada"], "367": ["kanban_prazo"] }
    // A chave é o group_id em texto, igual à da tela. A ORDEM do array é a ordem
    // dos slides daquele projeto — por isso nada é reordenado aqui.
    // Regras: só nome conhecido; sem repetir dentro do projeto; todo projeto
    // marcado precisa de pelo menos um (senão ele some da parede sem ninguém ter
    // escolhido isso). Projeto marcado sem chave no corpo volta 'resumo'.
    var templatesNovos = {}
    var brutoTpl = corpo.templates
    if (brutoTpl && typeof brutoTpl === 'object' && !Array.isArray(brutoTpl)) {
      var chavesTpl = Object.keys(brutoTpl)
      for (var itp = 0; itp < chavesTpl.length; itp++) {
        var gTpl = parseInt(String(chavesTpl[itp]).replace(/[^0-9]/g, ''), 10)
        if (isNaN(gTpl)) continue
        var listaTpl = brutoTpl[chavesTpl[itp]]
        if (!listaTpl || !listaTpl.length) continue
        var limpaTpl = []
        for (var ilt = 0; ilt < listaTpl.length; ilt++) {
          var nomeTpl = String(listaTpl[ilt] || '').trim()
          if (TEMPLATES_VALIDOS.indexOf(nomeTpl) < 0) {
            return e.json(400, {
              ok: false,
              motivo: 'template',
              mensagem: 'Template desconhecido: ' + nomeTpl + '.',
            })
          }
          if (limpaTpl.indexOf(nomeTpl) < 0) limpaTpl.push(nomeTpl)
        }
        if (limpaTpl.length) templatesNovos[String(gTpl)] = limpaTpl
      }
    }
    // projeto marcado sem templates no corpo: 'resumo', que é o slide que ele já
    // tem hoje — a parede não pode perder um projeto por campo omitido
    for (var igTn = 0; igTn < gruposNovos.length; igTn++) {
      if (!templatesNovos[String(gruposNovos[igTn])])
        templatesNovos[String(gruposNovos[igTn])] = ['resumo']
    }
    // projeto que saiu do painel não deixa template órfão gravado
    var chavesTplFinal = Object.keys(templatesNovos)
    for (var ict = 0; ict < chavesTplFinal.length; ict++) {
      if (gruposNovos.indexOf(parseInt(chavesTplFinal[ict], 10)) < 0)
        delete templatesNovos[chavesTplFinal[ict]]
    }

    var idAlvo = String(corpo.id || '').trim()
    var reg = null
    if (idAlvo) {
      try {
        reg = $app.findRecordById('bhc_paineis', idAlvo)
      } catch (x9) {
        return e.json(404, { ok: false, mensagem: 'Painel não encontrado.' })
      }
    } else {
      var col = $app.findCollectionByNameOrId('bhc_paineis')
      reg = new Record(col)
      reg.set('token', $security.randomString(40))
      // DEFEITO CORRIGIDO (26/11/2026): 'ativo' nascia falso, e a rota da TV
      // respondia "Este painel foi desativado" no link recém-criado. Painel novo
      // é criado para ir ao ar — nasce ativo. Quem quiser desligar, desliga.
      reg.set('ativo', true)
      // slug livre: obrigatório no índice único, não pode repetir
      try {
        reg.set('slug', 'p' + $security.randomString(10).toLowerCase())
      } catch (xSlug) {}
    }

    // ritmo: a tela manda `segundos_slide`, a rota antiga só lia `ritmo`. Aceita
    // os dois; quando nenhum vem, preserva o gravado. CAMPO REAL da coleção:
    // 'tv_segundos_slide' — não existe campo 'ritmo', gravar nele derrubava o
    // save do painel.
    var ritmoFinal = reg.getInt('tv_segundos_slide') || RITMO_PADRAO
    var ritmoPedido = corpo.segundos_slide
    if (ritmoPedido === undefined || ritmoPedido === null || String(ritmoPedido) === '')
      ritmoPedido = corpo.ritmo
    if (ritmoPedido !== undefined && ritmoPedido !== null && String(ritmoPedido) !== '') {
      var rNum = parseInt(String(ritmoPedido).replace(/[^0-9]/g, ''), 10)
      if (isNaN(rNum)) rNum = RITMO_PADRAO
      if (rNum < RITMO_MIN) rNum = RITMO_MIN
      if (rNum > RITMO_MAX) rNum = RITMO_MAX
      ritmoFinal = rNum
    }

    // BLOCOS do slide de resumo: a tela manda `blocos` como objeto
    // {numeros:true,...} e antes NADA era gravado — a escolha do admin sumia.
    // Só chave conhecida entra; corpo sem blocos preserva o gravado.
    var blocosFinal = {}
    try {
      blocosFinal = JSON.parse(reg.getString('tv_blocos') || '{}') || {}
    } catch (xBl) {
      blocosFinal = {}
    }
    if (corpo.blocos && typeof corpo.blocos === 'object') {
      for (var ib = 0; ib < BLOCOS_VALIDOS.length; ib++) {
        var chaveB = BLOCOS_VALIDOS[ib]
        if (corpo.blocos[chaveB] !== undefined) blocosFinal[chaveB] = corpo.blocos[chaveB] !== false
      }
    }

    // tela_privada: só liga se o corpo pedir explicitamente true. Nunca nasce
    // ligada, nem herda sozinha: título inteiro na parede é decisão consciente.
    var privadaFinal = reg.getBool('tela_privada') === true
    if (corpo.tela_privada !== undefined) privadaFinal = corpo.tela_privada === true

    // título: a tela manda `titulo`, o campo da coleção é `tv_titulo`
    var tituloPedido = corpo.titulo
    if (tituloPedido === undefined || tituloPedido === null) tituloPedido = corpo.tv_titulo
    var tituloNovo =
      tituloPedido === undefined || tituloPedido === null
        ? reg.getString('tv_titulo')
        : String(tituloPedido).trim()

    reg.set('nome', nomeNovo)
    reg.set('grupos', JSON.stringify(gruposNovos))
    reg.set('templates', JSON.stringify(templatesNovos))
    reg.set('tv_segundos_slide', ritmoFinal)
    reg.set('tv_blocos', JSON.stringify(blocosFinal))
    reg.set('tela_privada', privadaFinal)
    reg.set('tv_titulo', tituloNovo.slice(0, TITULO_MAX))
    if (corpo.ativo !== undefined) reg.set('ativo', corpo.ativo === true)

    try {
      $app.save(reg)
    } catch (x10) {
      return e.json(400, { ok: false, mensagem: 'Não foi possível salvar: ' + x10.message })
    }

    $app
      .logger()
      .info(
        'bhc_paineis salvo',
        'id',
        reg.id,
        'por',
        porSessao ? 'sessao' : 'token',
        'grupos',
        gruposNovos.join(','),
        'templates',
        JSON.stringify(templatesNovos),
      )

    return e.json(200, {
      ok: true,
      painel: {
        id: reg.id,
        nome: reg.getString('nome'),
        slug: reg.getString('slug'),
        titulo: reg.getString('tv_titulo'),
        tv_titulo: reg.getString('tv_titulo'),
        grupos: gruposNovos,
        templates: templatesNovos,
        tv_segundos_slide: ritmoFinal,
        ritmo: ritmoFinal,
        tv_blocos: reg.getString('tv_blocos'),
        tela_privada: privadaFinal,
        ativo: reg.getBool('ativo') === true,
        token: reg.getString('token'),
      },
    })
  }

  // ---------- DUPLICAR ----------
  if (acao === 'duplicar') {
    var idOrig = String(corpo.id || '').trim()
    var orig = null
    try {
      orig = $app.findRecordById('bhc_paineis', idOrig)
    } catch (x11) {
      return e.json(404, { ok: false, mensagem: 'Painel não encontrado.' })
    }
    var colDup = $app.findCollectionByNameOrId('bhc_paineis')
    var novo = new Record(colDup)
    novo.set('nome', orig.getString('nome') + ' (cópia)')
    novo.set('tv_titulo', orig.getString('tv_titulo'))
    novo.set('grupos', orig.getString('grupos') || '[]')
    novo.set('templates', orig.getString('templates') || '{}')
    novo.set('tv_blocos', orig.getString('tv_blocos') || '')
    novo.set('tv_segundos_slide', orig.getInt('tv_segundos_slide') || RITMO_PADRAO)
    novo.set('tela_privada', orig.getBool('tela_privada') === true)
    novo.set('token', $security.randomString(40))
    // a cópia também vai para a parede: nasce ativa, como no salvar
    novo.set('ativo', true)
    // slug é índice único: a duplicata TAMBÉM precisa do dela. A versão anterior
    // não gravava slug aqui, e a segunda cópia estourava 400 no índice.
    try {
      novo.set('slug', 'p' + $security.randomString(10).toLowerCase())
    } catch (xSlugDup) {}
    try {
      $app.save(novo)
    } catch (x12) {
      return e.json(400, { ok: false, mensagem: 'Não foi possível duplicar: ' + x12.message })
    }
    $app.logger().info('bhc_paineis duplicado', 'de', idOrig, 'para', novo.id)
    return e.json(200, { ok: true, id: novo.id, token: novo.getString('token') })
  }

  // ---------- NOVO TOKEN ----------
  if (acao === 'novo_token') {
    var idTok = String(corpo.id || '').trim()
    var regTok = null
    try {
      regTok = $app.findRecordById('bhc_paineis', idTok)
    } catch (x13) {
      return e.json(404, { ok: false, mensagem: 'Painel não encontrado.' })
    }
    regTok.set('token', $security.randomString(40))
    try {
      $app.save(regTok)
    } catch (x14) {
      return e.json(400, { ok: false, mensagem: 'Não foi possível trocar o token.' })
    }
    // o token antigo morre aqui: a TV que estava com ele passa a ver 401
    $app.logger().info('bhc_paineis token trocado', 'id', regTok.id)
    return e.json(200, { ok: true, token: regTok.getString('token') })
  }

  // ---------- APAGAR ----------
  if (acao === 'apagar') {
    var idDel = String(corpo.id || '').trim()
    var regDel = null
    try {
      regDel = $app.findRecordById('bhc_paineis', idDel)
    } catch (x15) {
      return e.json(404, { ok: false, mensagem: 'Painel não encontrado.' })
    }
    try {
      $app.delete(regDel)
    } catch (x16) {
      return e.json(400, { ok: false, mensagem: 'Não foi possível apagar.' })
    }
    $app.logger().info('bhc_paineis apagado', 'id', idDel)
    return e.json(200, { ok: true })
  }

  return e.json(400, { ok: false, mensagem: 'Ação desconhecida: ' + acao })
})
