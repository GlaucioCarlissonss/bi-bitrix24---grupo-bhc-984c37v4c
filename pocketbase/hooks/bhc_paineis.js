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
// MUDANÇAS DE 25/11/2026 (tarefa da DONA):
//   - a LISTA traz os 10 projetos com mais abertas, em ordem decrescente. A
//     ordem vem do dado (contagem em bhc_tarefas), nunca de lista fixa no
//     código. "Sem projeto" (gid 0) NÃO entra: é tarefa sem grupo no Bitrix, não
//     projeto.
//   - o RITMO da parede é por painel (ritmo): 60 s padrão, mínimo 30. Valor
//     gravado é preservado: o painel que está na parede com 20 s continua com
//     20 s até alguém salvar o campo.
//   - TÍTULO DA TV (`tv_titulo`): o texto do cabeçalho da parede, separado do
//     `nome` interno da lista. Vazio conta como "usa o nome".
//
// ARMADILHA DO JSVM: o callback roda em outro pool de VM — nada declarado fora
// dele existe em tempo de execução. Tudo inline.
//
// LEITURA SEMPRE COM 5 ARGUMENTOS em findRecordsByFilter: o 6º (objeto de
// params) derrubava o runtime com 500 sem log de hook (medido em 25/11/2026 na
// rota da TV). Não reintroduzir.
routerAdd('POST', '/backend/v1/bhc-paineis', (e) => {
  // ---------- constantes de produto ----------
  var LIMITE_LISTA = 10 // quantos projetos a tela de gestão oferece
  var MAX_PROJETOS = 5 // quantos um painel pode mostrar
  var RITMO_PADRAO = 60
  var RITMO_MIN = 30
  var RITMO_MAX = 600
  // ---------- templates de visual ----------
  // 'resumo' e o slide que ja existia. Os demais sao os modelos pedidos em
  // 26/11/2026. Lista fechada: template desconhecido vindo da tela tem que ser
  // recusado aqui, nao virar slide vazio na parede.
  var TEMPLATES_VALIDOS = [
    'resumo',
    'gantt',
    'kanban_prazo',
    'kanban_basico',
    'grafico',
    'lista_escada',
  ]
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
    // os 10 projetos com mais tarefas abertas, medidos no dado
    // FILTRO IGUAL AO DA TV (provado em producao): 'aberta = true && removida
    // != true', ordenado por 'id'. O sort '-prazo' com prazo vazio derrubava a
    // leitura, e o catch silencioso devolvia lista vazia — a tela mostrava
    // "nenhum projeto" com 3.585 tarefas no banco. Nunca ordenar por campo
    // anulavel aqui.
    var contagem = {}
    var abertas = []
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
          // CAMPO CERTO: 'projeto_group_id'. Usar 'grupo' (que nao existe nesta
          // colecao) devolvia 0 sempre e a tela dizia "nenhum projeto" com
          // 3.585 tarefas abertas no banco. Confirmado com o bhc_tv.js, que
          // le exatamente este campo.
          var gAt = loteA[ia].getInt('projeto_group_id')
          if (!gAt) continue
          contagem[String(gAt)] = (contagem[String(gAt)] || 0) + 1
        }
        if (loteA.length < 500) break
        pagA++
      }
    } catch (x4) {
      $app.logger().error('bhc-paineis list: leitura de abertas falhou', 'erro', String(x4))
    }
    var pares = []
    var chavesCont = Object.keys(contagem)
    for (var ic = 0; ic < chavesCont.length; ic++) {
      pares.push({ grupo: parseInt(chavesCont[ic], 10), abertas: contagem[chavesCont[ic]] })
    }
    pares.sort(function (a, b) {
      return b.abertas - a.abertas
    })
    var projetos = pares.slice(0, LIMITE_LISTA)

    // nome do projeto: bhc_projetos quando existir, senão o grupo
    var nomes = {}
    try {
      // CAMPO 'group_id' (nao 'grupo'): o bhc_tv.js ordena por ele, e o nome do
      // projeto sai dele. Com o campo errado todo projeto aparecia como
      // "Projeto 331" em vez de "Implantação SpinCare".
      var regsProj = $app.findRecordsByFilter('bhc_projetos', '', 'group_id', 500, 0)
      for (var ipr = 0; ipr < regsProj.length; ipr++) {
        nomes[String(regsProj[ipr].getInt('group_id'))] = regsProj[ipr].getString('nome')
      }
    } catch (x5) {}
    for (var ipp = 0; ipp < projetos.length; ipp++) {
      projetos[ipp].nome = nomes[String(projetos[ipp].grupo)] || 'Projeto ' + projetos[ipp].grupo
    }

    // painéis
    var paineis = []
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
        for (var ig = 0; ig < grps.length; ig++) grpsLimpos.push(parseInt(grps[ig], 10))
        paineis.push({
          id: reg.id,
          nome: reg.getString('nome'),
          tv_titulo: reg.getString('tv_titulo'),
          grupos: grpsLimpos,
          templates: tpls,
          ritmo: reg.getInt('tv_segundos_slide') || RITMO_PADRAO,
          tela_privada: reg.getBool('tela_privada') === true,
          token: reg.getString('token'),
          criado: reg.getString('created'),
        })
      }
    } catch (x8) {}

    return e.json(200, {
      ok: true,
      projetos: projetos,
      paineis: paineis,
      max_projetos: MAX_PROJETOS,
      ritmo_padrao: RITMO_PADRAO,
      ritmo_min: RITMO_MIN,
      ritmo_max: RITMO_MAX,
      templates_validos: TEMPLATES_VALIDOS.slice(0),
      templates_nomes: {
        resumo: 'Resumo do projeto',
        gantt: 'Gantt por prazo',
        kanban_prazo: 'Kanban por prazo',
        kanban_basico: 'Kanban por status',
        grafico: 'Gráfico',
        lista_escada: 'Lista (escada rolante)',
      },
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
    // Regras: só nome conhecido; sem repetir dentro do projeto; todo projeto
    // marcado precisa de pelo menos um (senão ele some da parede sem ninguém
    // ter escolhido isso). Projeto marcado sem chave no corpo volta 'resumo'.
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
    // projeto marcado sem templates no corpo: 'resumo', que é o slide que ele
    // já tem hoje — a parede não pode perder um projeto por campo omitido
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
      // respondia "Este painel foi desativado" no link recem-criado. Painel novo
      // e criado para ir ao ar — nasce ativo. Quem quiser desligar, desliga.
      reg.set('ativo', true)
      // slug livre: obrigatorio no indice unico, nao pode repetir
      try {
        reg.set('slug', 'p' + $security.randomString(10).toLowerCase())
      } catch (xSlug) {}
    }

    // ritmo: preserva o gravado quando o corpo não manda; senão valida a faixa
    // CAMPO REAL: 'tv_segundos_slide' (criado na migracao 0017). Nao existe
    // campo 'ritmo' na colecao — gravar nele derrubava o save do painel.
    var ritmoFinal = reg.getInt('tv_segundos_slide') || RITMO_PADRAO
    if (corpo.ritmo !== undefined && corpo.ritmo !== null && String(corpo.ritmo) !== '') {
      var rNum = parseInt(String(corpo.ritmo).replace(/[^0-9]/g, ''), 10)
      if (isNaN(rNum)) rNum = RITMO_PADRAO
      if (rNum < RITMO_MIN) rNum = RITMO_MIN
      if (rNum > RITMO_MAX) rNum = RITMO_MAX
      ritmoFinal = rNum
    }

    // tela_privada: só liga se o corpo pedir explicitamente true. Nunca nasce
    // ligada, nem herda sozinha: título inteiro na parede é decisão consciente.
    var privadaFinal = reg.getBool('tela_privada') === true
    if (corpo.tela_privada !== undefined) privadaFinal = corpo.tela_privada === true

    reg.set('nome', nomeNovo)
    reg.set('grupos', JSON.stringify(gruposNovos))
    reg.set('templates', JSON.stringify(templatesNovos))
    reg.set('tv_segundos_slide', ritmoFinal)
    reg.set('tela_privada', privadaFinal)
    var tituloNovo = String(corpo.tv_titulo || '').trim()
    reg.set('tv_titulo', tituloNovo.slice(0, TITULO_MAX))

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
      )

    return e.json(200, {
      ok: true,
      painel: {
        id: reg.id,
        nome: reg.getString('nome'),
        tv_titulo: reg.getString('tv_titulo'),
        grupos: gruposNovos,
        templates: templatesNovos,
        ritmo: ritmoFinal,
        tela_privada: privadaFinal,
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
    novo.set('tv_segundos_slide', orig.getInt('tv_segundos_slide') || RITMO_PADRAO)
    novo.set('tela_privada', orig.getBool('tela_privada') === true)
    novo.set('token', $security.randomString(40))
    try {
      $app.save(novo)
    } catch (x12) {
      return e.json(400, { ok: false, mensagem: 'Não foi possível duplicar: ' + x12.message })
    }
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
