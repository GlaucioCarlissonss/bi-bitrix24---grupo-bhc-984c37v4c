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
//     é projeto, e não pode ocupar vaga entre os dez.
//   - um painel JÁ SALVO que tenha projeto fora do top 10 continua recebendo
//     esse projeto na resposta (`fora_do_topo`). Sem isso, abrir a parede e
//     salvar apagaria em silêncio o projeto que a TV mostra hoje — a tela
//     precisa poder desmarcar, não perder sem ver.
//   - MÁXIMO 5 projetos por painel: 6º volta 400 com motivo 'limite'. Desmarcar
//     é sempre permitido (o limite é do que fica marcado, não da operação).
//   - RITMO: padrão 60 s, faixa 30..600. Valor fora da faixa ou não numérico
//     volta 400 com motivo 'ritmo'. Quando o campo NÃO vem no corpo, o valor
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
    return e.json(400, { ok: false, mensagem: 'Corpo inválido: esperado JSON.' })
  }
  var acao = String(corpo.action || 'list').trim()

  // ---------- utilidades ----------
  function n(v) {
    var x = parseInt(String(v === null || v === undefined ? 0 : v), 10)
    return isNaN(x) ? 0 : x
  }
  function listaInteiros(arr) {
    var out = []
    if (!arr || !arr.length) return out
    for (var i = 0; i < arr.length; i++) {
      var s = String(arr[i]).replace(/[^0-9]/g, '')
      if (s === '') continue
      var v = parseInt(s, 10)
      if (!isNaN(v) && v >= 0 && out.indexOf(v) < 0) out.push(v)
    }
    return out
  }
  function slugDe(texto) {
    return String(texto || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
  }
  function isoAgora() {
    return new Date().toISOString().replace('T', ' ')
  }
  // Lê o ritmo enviado. Devolve { v: número } ou { erro: 'ritmo_nao_numero' }.
  // A FAIXA 30..600 é conferida depois, e só quando o valor MUDOU: um painel
  // que já está na parede com 20 s continua aceitando 20 s (é o valor dele), mas
  // 29 s digitado hoje é recusado. Validar a faixa em cima do valor preservado
  // faria o admin não conseguir nem renomear o painel antigo.
  function lerRitmo(bruto) {
    var s = String(bruto).trim()
    if (!/^\d+$/.test(s)) return { erro: 'ritmo_nao_numero' }
    return { v: parseInt(s, 10) }
  }

  // ---------- ação: listar ----------
  // Devolve os painéis com o token (só admin chega aqui) e os projetos com o
  // número de abertas AGORA, tirado de bhc_tarefas — não do campo gravado na
  // última coleta, que envelhece entre coletas.
  if (acao === 'list') {
    var paineis = []
    try {
      var regs = $app.findRecordsByFilter('bhc_paineis', '', 'nome', 200, 0)
      for (var i = 0; i < regs.length; i++) {
        var gs = []
        try {
          gs = listaInteiros(JSON.parse(regs[i].getString('grupos') || '[]'))
        } catch (eg) {
          gs = []
        }
        paineis.push({
          id: regs[i].id,
          nome: regs[i].getString('nome'),
          // título do cabeçalho da parede; vazio = usa o nome
          titulo: regs[i].getString('tv_titulo') || regs[i].getString('nome'),
          slug: regs[i].getString('slug'),
          grupos: gs,
          token: regs[i].getString('token'),
          tv_segundos_slide: regs[i].getInt('tv_segundos_slide') || RITMO_PADRAO,
          tv_blocos: regs[i].getString('tv_blocos') || '',
          ativo: regs[i].getBool('ativo') !== false,
          atualizado_em: regs[i].getString('updated'),
        })
      }
    } catch (errL) {
      $app.logger().error('bhc paineis: listar falhou', 'erro', String(errL))
      return e.json(500, { ok: false, mensagem: 'Não consegui ler os painéis.' })
    }

    // abertas por grupo, numa passada; 0 = "Sem projeto"
    // Contagem por grupo em JS, paginando por findRecordsByFilter.
    // LEITURA POR SQL CRU NÃO FUNCIONA NESTA APP: $app.db().newQuery(...).all()
    // e .one() provocam panic do Go, que o try/catch do JS não pega (medido em
    // 25/11: a rota devolvia lista com tudo zerado, sem erro visível). Escrita
    // por SQL cru funciona; leitura agregada é sempre por records.
    // Só as ABERTAS: o que a tela mostra é a fila, e ler 13 mil fechadas para
    // contá-las não muda nenhuma decisão de painel.
    var porGrupo = {}
    var semProjetoAbertas = 0
    try {
      var pag = 0
      for (;;) {
        var lote = $app.findRecordsByFilter(
          'bhc_tarefas',
          'aberta = true && removida != true',
          'id',
          500,
          pag * 500,
        )
        for (var il = 0; il < lote.length; il++) {
          var g = lote[il].getInt('projeto_group_id')
          var k = String(g)
          if (!porGrupo[k]) porGrupo[k] = { nome: '', abertas: 0 }
          porGrupo[k].abertas++
          if (g === 0) semProjetoAbertas++
          var nmP = lote[il].getString('projeto_nome')
          if (nmP && !porGrupo[k].nome) porGrupo[k].nome = nmP
        }
        if (lote.length < 500) break
        pag++
        if (pag > 60) break
      }
    } catch (errG) {
      $app.logger().warn('bhc paineis: contagem por grupo falhou', 'erro', String(errG))
    }
    var nomesCad = {}
    try {
      var pj = $app.findRecordsByFilter('bhc_projetos', '', 'group_id', 500, 0)
      for (var ip = 0; ip < pj.length; ip++) {
        nomesCad[String(pj[ip].getInt('group_id'))] = pj[ip].getString('nome')
      }
    } catch (errP) {}

    var projetos = []
    var chaves = Object.keys(porGrupo)
    for (var ic = 0; ic < chaves.length; ic++) {
      var gid = parseInt(chaves[ic], 10)
      // "Sem projeto" não é projeto: fica fora da lista e a tela informa o
      // número dele em separado, para o admin saber que existe fila sem grupo.
      if (gid === 0) continue
      projetos.push({
        group_id: gid,
        nome: nomesCad[chaves[ic]] || porGrupo[chaves[ic]].nome || 'Projeto ' + gid,
        abertas: porGrupo[chaves[ic]].abertas,
      })
    }
    // ORDEM VEM DO DADO: abertas desc, nome como desempate estável
    projetos.sort(function (a, b) {
      if (b.abertas !== a.abertas) return b.abertas - a.abertas
      return String(a.nome).localeCompare(String(b.nome))
    })
    var totalComFila = projetos.length
    var topo = projetos.slice(0, LIMITE_LISTA)

    // projeto JÁ SALVO num painel que ficou fora do top 10: continua na
    // resposta, marcado, para a tela mostrar e nunca apagar sem o admin ver
    var porIdProjeto = {}
    for (var it2 = 0; it2 < projetos.length; it2++)
      porIdProjeto[String(projetos[it2].group_id)] = projetos[it2]
    var foraDoTopo = {}
    for (var ipn = 0; ipn < paineis.length; ipn++) {
      for (var igp = 0; igp < paineis[ipn].grupos.length; igp++) {
        var g2 = paineis[ipn].grupos[igp]
        if (g2 === 0) continue
        var noTopo = false
        for (var it3 = 0; it3 < topo.length; it3++) {
          if (topo[it3].group_id === g2) noTopo = true
        }
        if (!noTopo) {
          var achado = porIdProjeto[String(g2)]
          foraDoTopo[String(g2)] = achado
            ? { group_id: g2, nome: achado.nome, abertas: achado.abertas, no_topo: false }
            : {
                group_id: g2,
                nome: nomesCad[String(g2)] || 'Projeto ' + g2,
                abertas: 0,
                no_topo: false,
              }
        }
      }
    }
    for (var it4 = 0; it4 < topo.length; it4++) topo[it4].no_topo = true
    var chavesFora = Object.keys(foraDoTopo)
    for (var if2 = 0; if2 < chavesFora.length; if2++) topo.push(foraDoTopo[chavesFora[if2]])

    // blocos e ritmo vigentes da casa (o que um painel novo herda)
    var padrao = {
      segundos_slide: RITMO_PADRAO,
      blocos: { numeros: true, aging: true, carga: true, serie: true, risco: true },
    }
    try {
      var cf = $app.findRecordsByFilter('bhc_config', '', '', 1, 0)
      if (cf.length) {
        var sg = cf[0].getInt('tv_segundos_slide')
        if (sg >= RITMO_MIN && sg <= RITMO_MAX) padrao.segundos_slide = sg
        var bl = cf[0].getString('tv_blocos')
        if (bl) {
          var obj = JSON.parse(bl)
          var ks = ['numeros', 'aging', 'carga', 'serie', 'risco']
          for (var kk = 0; kk < ks.length; kk++) {
            padrao.blocos[ks[kk]] = obj[ks[kk]] !== false
          }
        }
      }
    } catch (errC) {}

    return e.json(200, {
      ok: true,
      paineis: paineis,
      projetos: topo,
      total_projetos: projetos.length,
      total_com_fila: totalComFila,
      sem_projeto_abertas: semProjetoAbertas,
      limite_lista: LIMITE_LISTA,
      max_projetos: MAX_PROJETOS,
      ritmo: { padrao: RITMO_PADRAO, min: RITMO_MIN, max: RITMO_MAX },
      padrao: padrao,
      gerado_em: isoAgora(),
    })
  }

  // ---------- ação: salvar (criar ou atualizar) ----------
  if (acao === 'salvar') {
    var nome = String(corpo.nome || '').trim()
    if (nome.length < 2) {
      return e.json(400, { ok: false, mensagem: 'O painel precisa de um nome.' })
    }
    if (nome.length > TITULO_MAX) {
      return e.json(400, {
        ok: false,
        mensagem: 'O nome do painel vai até ' + TITULO_MAX + ' caracteres.',
      })
    }

    // título do cabeçalho da TV: vazio = usa o nome
    var titulo = String(
      corpo.titulo === undefined || corpo.titulo === null ? '' : corpo.titulo,
    ).trim()
    if (titulo.length > TITULO_MAX) {
      return e.json(400, {
        ok: false,
        motivo: 'titulo',
        mensagem:
          'O título da TV vai até ' +
          TITULO_MAX +
          ' caracteres: acima disso o cabeçalho teria que ser cortado na parede.',
      })
    }
    if (!titulo) titulo = nome

    var gruposNovos = listaInteiros(corpo.grupos)
    if (!gruposNovos.length) {
      return e.json(400, {
        ok: false,
        motivo: 'vazio',
        mensagem: 'Marque pelo menos um projeto: um painel vazio não mostra nada.',
      })
    }
    if (gruposNovos.length > MAX_PROJETOS) {
      return e.json(400, {
        ok: false,
        motivo: 'limite',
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

    var idAlvo = String(corpo.id || '').trim()
    var reg = null
    if (idAlvo) {
      try {
        reg = $app.findRecordById('bhc_paineis', idAlvo)
      } catch (errF) {
        reg = null
      }
      if (!reg) return e.json(404, { ok: false, mensagem: 'Painel não encontrado.' })
    }

    // RITMO: o campo ausente PRESERVA o que está gravado (num painel novo, o
    // padrão de 60 s). É esta regra que impede a edição de um painel antigo
    // mexer, sem pedir, no ritmo da TV que está na parede.
    var segundosAtuais = reg ? reg.getInt('tv_segundos_slide') : 0
    var segundos = segundosAtuais > 0 ? segundosAtuais : RITMO_PADRAO
    var ritmoEnviado = !(
      corpo.segundos_slide === undefined ||
      corpo.segundos_slide === null ||
      corpo.segundos_slide === ''
    )
    if (ritmoEnviado) {
      var lr = lerRitmo(corpo.segundos_slide)
      if (lr.erro) {
        return e.json(400, {
          ok: false,
          motivo: 'ritmo',
          mensagem: 'O rodízio precisa ser um número inteiro em segundos (ex.: 60).',
        })
      }
      // valor IGUAL ao gravado passa mesmo fora da faixa nova (painel antigo
      // de 20 s); valor DIFERENTE precisa respeitar 30..600
      if (lr.v !== segundosAtuais && (lr.v < RITMO_MIN || lr.v > RITMO_MAX)) {
        return e.json(400, {
          ok: false,
          motivo: 'ritmo',
          mensagem: 'O rodízio vai de ' + RITMO_MIN + ' a ' + RITMO_MAX + ' segundos por slide.',
        })
      }
      segundos = lr.v
    }

    // blocos: só aceita os cinco nomes conhecidos; ausente = herda o padrão
    var blocosNovos = null
    if (corpo.blocos && typeof corpo.blocos === 'object' && !Array.isArray(corpo.blocos)) {
      var ksB = ['numeros', 'aging', 'carga', 'serie', 'risco']
      var limpo = {}
      var algum = false
      for (var ib = 0; ib < ksB.length; ib++) {
        var v = corpo.blocos[ksB[ib]]
        limpo[ksB[ib]] = v === true || v === 'true' || v === 1
        if (limpo[ksB[ib]]) algum = true
      }
      if (!algum) {
        return e.json(400, {
          ok: false,
          mensagem: 'A TV precisa de pelo menos um bloco ligado.',
        })
      }
      blocosNovos = JSON.stringify(limpo)
    }

    try {
      var col = $app.findCollectionByNameOrId('bhc_paineis')
      if (!reg) {
        reg = new Record(col)
        reg.set('token', $security.randomString(40))
        reg.set(
          'tv_blocos',
          blocosNovos ||
            JSON.stringify({ numeros: true, aging: true, carga: true, serie: true, risco: true }),
        )
      }

      // slug único: o nome pode repetir, o slug não (é o que aparece no
      // endereço e na lista). Colisão resolve com sufixo -2, -3...
      var base = slugDe(nome) || 'painel'
      var slug = base
      var tentativa = 1
      for (;;) {
        var outros = $app.findRecordsByFilter('bhc_paineis', 'slug = {:s}', '', 5, 0, { s: slug })
        var colide = false
        for (var io = 0; io < outros.length; io++) {
          if (outros[io].id !== reg.id) colide = true
        }
        if (!colide) break
        tentativa++
        slug = base + '-' + tentativa
        if (tentativa > 50) {
          slug = base + '-' + $security.randomString(4).toLowerCase()
          break
        }
      }

      reg.set('nome', nome)
      reg.set('tv_titulo', titulo)
      reg.set('slug', slug)
      reg.set('grupos', JSON.stringify(gruposNovos))
      reg.set('tv_segundos_slide', segundos)
      if (blocosNovos) reg.set('tv_blocos', blocosNovos)
      reg.set('ativo', corpo.ativo === false ? false : true)
      $app.save(reg)

      // cache do painel fica velho se os grupos mudaram: apaga para a próxima
      // leitura da TV já refletir a seleção nova
      try {
        $app
          .db()
          .newQuery('DELETE FROM bhc_tv_cache WHERE painel_id = {:p}')
          .bind({ p: reg.id })
          .execute()
      } catch (errCache) {}

      $app
        .logger()
        .info(
          'bhc painel salvo',
          'id',
          reg.id,
          'nome',
          nome,
          'grupos',
          gruposNovos.length,
          'segundos',
          segundos,
        )
      return e.json(200, {
        ok: true,
        id: reg.id,
        nome: nome,
        titulo: titulo,
        slug: slug,
        grupos: gruposNovos,
        token: reg.getString('token'),
        segundos_slide: segundos,
        ativo: reg.getBool('ativo') !== false,
        criado: !idAlvo,
      })
    } catch (errS) {
      $app.logger().error('bhc paineis: salvar falhou', 'erro', String(errS))
      return e.json(400, { ok: false, mensagem: 'Não consegui salvar: ' + String(errS) })
    }
  }

  // ---------- ação: duplicar ----------
  // Duplicar leva os grupos, o ritmo e o título, e ganha token NOVO: dois
  // painéis com a mesma chave seriam um painel só, e revogar um derrubaria o
  // outro. O título ganha "(cópia)" para a parede não exibir dois nomes iguais.
  if (acao === 'duplicar') {
    var idDup = String(corpo.id || '').trim()
    if (!idDup) return e.json(400, { ok: false, mensagem: 'Informe o painel a duplicar.' })
    try {
      var orig = $app.findRecordById('bhc_paineis', idDup)
      var gruposOrig = []
      try {
        gruposOrig = listaInteiros(JSON.parse(orig.getString('grupos') || '[]'))
      } catch (ed) {
        gruposOrig = []
      }
      if (gruposOrig.length > MAX_PROJETOS) {
        return e.json(400, {
          ok: false,
          motivo: 'limite',
          mensagem:
            'Este painel tem ' +
            gruposOrig.length +
            ' projetos e o máximo é ' +
            MAX_PROJETOS +
            '. Reduza antes de duplicar.',
        })
      }
      var nomeDup = String(corpo.nome || '').trim() || orig.getString('nome') + ' (cópia)'
      var tituloDup = String(corpo.titulo || '').trim()
      if (!tituloDup) {
        var titOrig = String(orig.getString('tv_titulo') || orig.getString('nome') || 'Painel')
        tituloDup = (titOrig + ' (cópia)').slice(0, TITULO_MAX)
      }
      var baseDup = slugDe(nomeDup) || 'painel'
      var slugDup = baseDup
      var t = 1
      for (;;) {
        var exs = $app.findRecordsByFilter('bhc_paineis', 'slug = {:s}', '', 5, 0, { s: slugDup })
        if (!exs.length) break
        t++
        slugDup = baseDup + '-' + t
        if (t > 50) {
          slugDup = baseDup + '-' + $security.randomString(4).toLowerCase()
          break
        }
      }
      var novo = new Record($app.findCollectionByNameOrId('bhc_paineis'))
      novo.set('nome', nomeDup)
      novo.set('tv_titulo', tituloDup)
      novo.set('slug', slugDup)
      novo.set('grupos', orig.getString('grupos') || '[]')
      novo.set('token', $security.randomString(40))
      // a cópia nasce dentro da faixa vigente: se o original é um painel antigo
      // de 20 s, copiar 20 criaria OUTRO painel fora do mínimo, sem ninguém ter
      // escolhido isso. Original dentro de 30..600 é copiado igual.
      var sgOrig = orig.getInt('tv_segundos_slide')
      novo.set(
        'tv_segundos_slide',
        sgOrig >= RITMO_MIN && sgOrig <= RITMO_MAX ? sgOrig : RITMO_PADRAO,
      )
      novo.set('tv_blocos', orig.getString('tv_blocos') || '')
      novo.set('ativo', true)
      $app.save(novo)
      return e.json(200, {
        ok: true,
        id: novo.id,
        nome: nomeDup,
        titulo: tituloDup,
        slug: slugDup,
        token: novo.getString('token'),
      })
    } catch (errD) {
      return e.json(400, { ok: false, mensagem: 'Não consegui duplicar: ' + String(errD) })
    }
  }

  // ---------- ação: apagar ----------
  if (acao === 'apagar') {
    var idDel = String(corpo.id || '').trim()
    if (!idDel) return e.json(400, { ok: false, mensagem: 'Informe o painel a apagar.' })
    try {
      var regDel = $app.findRecordById('bhc_paineis', idDel)
      var totalP = $app.findRecordsByFilter('bhc_paineis', '', '', 200, 0).length
      if (totalP <= 1) {
        return e.json(400, {
          ok: false,
          mensagem: 'Este é o único painel. Apagar deixaria a TV sem número — crie outro antes.',
        })
      }
      try {
        $app
          .db()
          .newQuery('DELETE FROM bhc_tv_cache WHERE painel_id = {:p}')
          .bind({ p: idDel })
          .execute()
      } catch (errC2) {}
      $app.delete(regDel)
      $app.logger().info('bhc painel apagado', 'id', idDel)
      return e.json(200, { ok: true, apagado: idDel })
    } catch (errA) {
      return e.json(400, { ok: false, mensagem: 'Não consegui apagar: ' + String(errA) })
    }
  }

  // ---------- ação: novo token (revogar o link) ----------
  if (acao === 'novo_token') {
    var idTok = String(corpo.id || '').trim()
    if (!idTok) return e.json(400, { ok: false, mensagem: 'Informe o painel.' })
    try {
      var regTok = $app.findRecordById('bhc_paineis', idTok)
      var novoToken = $security.randomString(40)
      // não pode repetir o de outro painel: a busca da TV é por token
      var outros2 = $app.findRecordsByFilter('bhc_paineis', 'token = {:t}', '', 1, 0, {
        t: novoToken,
      })
      if (outros2.length) novoToken = $security.randomString(44)
      regTok.set('token', novoToken)
      $app.save(regTok)
      try {
        $app
          .db()
          .newQuery('DELETE FROM bhc_tv_cache WHERE painel_id = {:p}')
          .bind({ p: idTok })
          .execute()
      } catch (errC3) {}
      $app.logger().info('bhc painel token trocado', 'id', idTok)
      return e.json(200, { ok: true, id: idTok, token: novoToken })
    } catch (errT) {
      return e.json(400, { ok: false, mensagem: 'Não consegui trocar o token: ' + String(errT) })
    }
  }

  return e.json(400, { ok: false, mensagem: 'Ação desconhecida: ' + acao })
})
