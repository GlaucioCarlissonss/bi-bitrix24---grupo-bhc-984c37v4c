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
// ARMADILHA DO JSVM: o callback roda em outro pool de VM — nada declarado fora
// dele existe em tempo de execução. Tudo inline.
routerAdd('POST', '/backend/v1/bhc-paineis', (e) => {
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

  // ---------- ação: listar ----------
  // Devolve os painéis com o token (só admin chega aqui) e os projetos com o
  // número de abertas AGORA, tirado de bhc_tarefas — não do campo gravado na
  // última coleta, que envelhece entre coletas.
  if (acao === 'list') {
    var paineis = []
    try {
      var regs = $app.findRecordsByFilter('bhc_paineis', '', 'nome', 200, 0, {})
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
          slug: regs[i].getString('slug'),
          grupos: gs,
          token: regs[i].getString('token'),
          tv_segundos_slide: regs[i].getInt('tv_segundos_slide') || 20,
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
    var porGrupo = {}
    try {
      var pag = 0
      for (;;) {
        var lote = $app.findRecordsByFilter(
          'bhc_tarefas',
          'removida != true',
          'id',
          500,
          pag * 500,
          {},
        )
        for (var il = 0; il < lote.length; il++) {
          var g = lote[il].getInt('projeto_group_id')
          var k = String(g)
          if (!porGrupo[k]) porGrupo[k] = { nome: '', total: 0, abertas: 0 }
          porGrupo[k].total++
          if (lote[il].getBool('aberta')) porGrupo[k].abertas++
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
      var pj = $app.findRecordsByFilter('bhc_projetos', '', 'group_id', 500, 0, {})
      for (var ip = 0; ip < pj.length; ip++) {
        nomesCad[String(pj[ip].getInt('group_id'))] = pj[ip].getString('nome')
      }
    } catch (errP) {}

    var projetos = []
    var chaves = Object.keys(porGrupo)
    for (var ic = 0; ic < chaves.length; ic++) {
      var gid = parseInt(chaves[ic], 10)
      projetos.push({
        group_id: gid,
        nome:
          gid === 0
            ? 'Sem projeto'
            : nomesCad[chaves[ic]] || porGrupo[chaves[ic]].nome || 'Projeto ' + gid,
        abertas: porGrupo[chaves[ic]].abertas,
        total: porGrupo[chaves[ic]].total,
      })
    }
    // projeto do cadastro que ainda não tem tarefa aparece com 0 — esconder
    // faria o checkbox sumir e o painel "perder" o projeto sozinho
    var ksCad = Object.keys(nomesCad)
    for (var ik = 0; ik < ksCad.length; ik++) {
      var existeJa = false
      for (var ipj = 0; ipj < projetos.length; ipj++) {
        if (String(projetos[ipj].group_id) === ksCad[ik]) existeJa = true
      }
      if (!existeJa) {
        projetos.push({
          group_id: parseInt(ksCad[ik], 10),
          nome: nomesCad[ksCad[ik]] || 'Projeto ' + ksCad[ik],
          abertas: 0,
          total: 0,
        })
      }
    }
    projetos.sort(function (a, b) {
      if (a.group_id === 0) return -1
      if (b.group_id === 0) return 1
      if (b.abertas !== a.abertas) return b.abertas - a.abertas
      return String(a.nome).localeCompare(String(b.nome))
    })

    // blocos vigentes da casa (o que um painel novo herda)
    var padrao = {
      segundos_slide: 20,
      blocos: { numeros: true, aging: true, carga: true, serie: true, risco: true },
    }
    try {
      var cf = $app.findRecordsByFilter('bhc_config', '', '', 1, 0, {})
      if (cf.length) {
        var sg = cf[0].getInt('tv_segundos_slide')
        if (sg >= 10) padrao.segundos_slide = Math.min(sg, 600)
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
      projetos: projetos,
      total_projetos: projetos.length,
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
    if (nome.length > 60) {
      return e.json(400, { ok: false, mensagem: 'O nome do painel vai até 60 caracteres.' })
    }
    var gruposNovos = listaInteiros(corpo.grupos)
    if (!gruposNovos.length) {
      return e.json(400, {
        ok: false,
        mensagem: 'Marque pelo menos um projeto: um painel vazio não mostra nada.',
      })
    }
    var segundos = 20
    if (corpo.segundos_slide !== undefined && corpo.segundos_slide !== null) {
      var sv = parseInt(String(corpo.segundos_slide), 10)
      if (isNaN(sv)) {
        return e.json(400, { ok: false, mensagem: 'segundos_slide precisa ser um número.' })
      }
      if (sv < 10) {
        return e.json(400, {
          ok: false,
          mensagem: 'O rodízio precisa de pelo menos 10 segundos por slide.',
        })
      }
      if (sv > 600) {
        return e.json(400, { ok: false, mensagem: 'O máximo é 600 segundos por slide.' })
      }
      segundos = sv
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

    var idAlvo = String(corpo.id || '').trim()
    try {
      var col = $app.findCollectionByNameOrId('bhc_paineis')
      var reg = null
      if (idAlvo) {
        try {
          reg = $app.findRecordById('bhc_paineis', idAlvo)
        } catch (errF) {
          reg = null
        }
        if (!reg) return e.json(404, { ok: false, mensagem: 'Painel não encontrado.' })
      } else {
        reg = new Record(col)
        reg.set('token', $security.randomString(40))
        reg.set('tv_segundos_slide', segundos)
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
        .info('bhc painel salvo', 'id', reg.id, 'nome', nome, 'grupos', gruposNovos.length)
      return e.json(200, {
        ok: true,
        id: reg.id,
        nome: nome,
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
  // Duplicar leva os grupos e o ritmo, e ganha token NOVO: dois painéis com a
  // mesma chave seriam um painel só, e revogar um derrubaria o outro.
  if (acao === 'duplicar') {
    var idDup = String(corpo.id || '').trim()
    if (!idDup) return e.json(400, { ok: false, mensagem: 'Informe o painel a duplicar.' })
    try {
      var orig = $app.findRecordById('bhc_paineis', idDup)
      var nomeDup = String(corpo.nome || '').trim() || orig.getString('nome') + ' (cópia)'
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
      novo.set('slug', slugDup)
      novo.set('grupos', orig.getString('grupos') || '[]')
      novo.set('token', $security.randomString(40))
      novo.set('tv_segundos_slide', orig.getInt('tv_segundos_slide') || 20)
      novo.set('tv_blocos', orig.getString('tv_blocos') || '')
      novo.set('ativo', true)
      $app.save(novo)
      return e.json(200, {
        ok: true,
        id: novo.id,
        nome: nomeDup,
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
      var totalP = $app.findRecordsByFilter('bhc_paineis', '', '', 200, 0, {}).length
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
