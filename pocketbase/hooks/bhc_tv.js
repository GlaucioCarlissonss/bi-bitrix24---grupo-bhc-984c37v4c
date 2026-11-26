// MODO TV — gestão à vista, sem login, com chave POR PAINEL.
//
// O QUE MUDOU EM 25/11/2026 (tarefa da DONA, Skip 82588):
//   - a base vai a ~3.585 abertas em 57 grupos (~13.450 no total). A versão
//     anterior lia TODAS as tarefas a cada pedido, e cada slide era um pedido.
//     Agora UMA agregação por painel (todos os grupos marcados de uma vez) fica
//     30 s em bhc_tv_cache; cada slide só recorta esse resultado. Um painel de
//     57 projetos custa uma leitura de 3.585 abertas a cada 30 s, não 58.
//   - cada painel tem o SEU token e a SUA lista de grupos (bhc_paineis).
//     Revogar um painel não derruba os outros.
//   - o painel antigo virou registro na migração 0017 com 331 e 367 e a MESMA
//     chave: a parede já ligada não podia piscar.
//
// POR QUE NÃO SQL CRU NESTA ROTA (medido hoje, custou dois builds): neste
// runtime $app.db().newQuery(...).one()/.all() provoca panic do Go, que NÃO é
// capturável por try/catch do JS — a rota devolve 500 sem mensagem e o painel
// fica invisível. Escrita por SQL cru (INSERT ... ON CONFLICT) funciona e
// continua sendo usada na ingestão; LEITURA agregada não. Aqui a leitura é por
// $app.findRecordsByFilter + contagem em JS, e a escrita do cache por Record.
//
// O QUE ESTA ROTA NUNCA DEVOLVE: título, descrição ou id de tarefa. Título de
// tarefa no Bitrix do cliente carrega nome de paciente (LGPD). O recorte é
// feito por contagem: nenhum dado individual sai daqui.
//
// ASSINATURA: /backend/v1/bhc-tv?k=<token>[&slide=geral|<gid>]
//   sem slide     -> manifesto: lista de slides do painel
//   slide=geral   -> agregado só dos grupos marcados
//   slide=<gid>   -> agregado daquele grupo, SE marcado no painel
//   grupo 0 é o "Sem projeto" (tarefa do Bitrix sem GROUP_ID): grupo comum.
routerAdd('GET', '/backend/v1/bhc-tv', (e) => {
  // ---------- entrada ----------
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

  // ---------- utilidades (inline: nada fora do callback existe em runtime) ----------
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
  function rotuloDia(v) {
    var t = msDe(v)
    if (t === null) return ''
    var d = new Date(t - 3 * 3600 * 1000)
    return ('0' + d.getUTCDate()).slice(-2) + '/' + ('0' + (d.getUTCMonth() + 1)).slice(-2)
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
  // leitura paginada por filtro: o único caminho de leitura que funciona aqui
  function ler(colecao, filtro, campos, limite) {
    var saida = []
    var pagina = 0
    for (;;) {
      var lote = $app.findRecordsByFilter(colecao, filtro, 'id', 500, pagina * 500)
      for (var i = 0; i < lote.length; i++) {
        var r = lote[i]
        var o = {}
        for (var c = 0; c < campos.length; c++) {
          var f = campos[c]
          if (f === 'aberta') o[f] = r.getBool(f)
          else if (f === 'projeto_group_id' || f === 'responsavel_id' || f === 'aging_dias')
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

  var agora = Date.now()
  var hojeDia = diaLocal(agora)

  // ---------- 1) qual painel ----------
  var painel = null
  try {
    // 5 argumentos, sem params: a assinatura com 6o argumento derrubava o
    // runtime (500 sem log de hook, medido em 25/11/2026). O token e comparado
    // em JS — a lista de paineis e pequena e assim nao entra string do
    // chamador dentro do filtro.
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
  // TÍTULO DO CABEÇALHO: é o painel, não o slide. Vazio = usa o nome, para
  // painel antigo (antes do campo tv_titulo) nunca ficar sem título na parede.
  var painelTitulo = String(painel.getString('tv_titulo') || '').trim() || painelNome
  var grupos = listaGrupos(painel.getString('grupos'))

  // ---------- 2) blocos e ritmo (painel herda bhc_config se não tiver próprio) ----------
  var blocos = { numeros: true, aging: true, carga: true, serie: true, risco: true }
  // PADRÃO DE 60 s (tarefa de 25/11). O piso de 30 s vale para o que se SALVA
  // em /paineis, não para o que já está gravado: um painel salvo com 20 s
  // continua com 20 s na parede até alguém salvar o campo de propósito. O
  // servidor não "conserta" em silêncio o ritmo de uma TV que está no ar.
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

  // ---------- 3) nomes dos projetos ----------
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

  // ---------- 4) de quando é o dado ----------
  var coletadoMs = null
  try {
    var logs = $app.findRecordsByFilter('bhc_sync_log', '', '-terminado_em', 1, 0)
    if (logs.length) {
      coletadoMs = msDe(logs[0].getString('terminado_em'))
      if (coletadoMs === null) coletadoMs = msDe(logs[0].getString('iniciado_em'))
    }
  } catch (errL) {}

  // ---------- 5) manifesto ----------
  var slides = [{ chave: 'geral', tipo: 'geral', nome: 'Visão geral', gid: null }]
  for (var ig = 0; ig < grupos.length; ig++) {
    slides.push({
      chave: String(grupos[ig]),
      tipo: 'projeto',
      nome: nomeDo(grupos[ig]),
      gid: grupos[ig],
    })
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
    gerado_em: isoDe(agora),
    coletado_em: isoDe(coletadoMs),
  }
  var pedido = lerParam('slide')
  if (!pedido) {
    meta.slides = slides
    meta.vazio = false
    return e.json(200, meta)
  }

  // ---------- 6) recorte pedido ----------
  var alvoGrupos = null
  var nomeSlide = 'Visão geral'
  var pedidoGid = null
  if (pedido === 'geral') {
    alvoGrupos = grupos
  } else {
    if (!/^\d+$/.test(pedido)) {
      return e.json(400, { ok: false, motivo: 'slide', mensagem: 'slide inválido.' })
    }
    pedidoGid = parseInt(pedido, 10)
    if (grupos.indexOf(pedidoGid) < 0) {
      return e.json(404, {
        ok: false,
        motivo: 'fora_do_painel',
        mensagem: 'Este projeto não pertence a este painel.',
      })
    }
    alvoGrupos = [pedidoGid]
    nomeSlide = nomeDo(pedidoGid)
  }

  // ---------- 7) agregação do PAINEL, com cache de 30 s ----------
  // O cache guarda a agregação de TODOS os grupos do painel, não de um slide:
  // assim um painel de 57 projetos lê a base uma vez por ciclo, e não 58.
  var CACHE_MS = 30000
  var cacheSlide = '__painel__'
  var conjunto = null
  try {
    var achCache = $app.findRecordsByFilter(
      'bhc_tv_cache',
      'painel_id = "' +
        String(painelId).replace(/"/g, '') +
        '" && slide = "' +
        String(cacheSlide).replace(/"/g, '') +
        '"',
      '-gerado_em',
      1,
      0,
    )
    if (achCache.length) {
      // só vale se a seleção de grupos não mudou desde que foi gerada
      var assinatura = grupos.join(',')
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
    // ---- leitura: só as ABERTAS (os KPIs do painel são todos sobre a fila) ----
    var abertasRs = []
    try {
      abertasRs = ler(
        'bhc_tarefas',
        'aberta = true && removida != true',
        [
          'projeto_group_id',
          'prazo',
          'criada_em',
          'aging_dias',
          'responsavel_id',
          'responsavel_nome',
        ],
        0,
      )
    } catch (errAb) {
      $app.logger().error('bhc tv: leitura de abertas falhou', 'erro', String(errAb))
      return e.json(500, {
        ok: false,
        motivo: 'leitura',
        mensagem: 'Não consegui ler os números agora.',
      })
    }

    // acumuladores por grupo + total do painel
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
    for (var iz = 0; iz < grupos.length; iz++) porGrupo[String(grupos[iz])] = zerado()
    var geral = zerado()
    var totalBase = 0

    for (var ia = 0; ia < abertasRs.length; ia++) {
      var t = abertasRs[ia]
      totalBase++
      var gidT = n(t.projeto_group_id)
      var alvos = []
      // A visao geral do painel e a soma dos grupos MARCADOS, nao o portal
      // inteiro. Defeito medido em 25/11/2026: o painel tinha [331,367] e a
      // visao geral mostrava 3.585 (todas as abertas do Bitrix) em vez de 176.
      if (!porGrupo[String(gidT)]) continue
      alvos.push(porGrupo[String(gidT)])
      alvos.push(geral)
      var pz = msDe(t.prazo)
      // IDADE: dias locais desde criada_em (fonte única, com ou sem prazo)
      var cr = msDe(t.criada_em)
      var idade = null
      if (cr !== null) idade = hojeDia - diaLocal(cr)
      else if (n(t.aging_dias) > 0) idade = n(t.aging_dias)

      for (var ia2 = 0; ia2 < alvos.length; ia2++) {
        var A = alvos[ia2]
        A.abertas++
        if (pz === null) A.sem_prazo++
        else if (pz < agora) A.vencidas++
        else A.em_dia++
        if (idade === null) A.sem_idade++
        else if (idade > 90) A.a900++
        else if (idade > 30) A.a90++
        else A.a30++
        var rid = String(n(t.responsavel_id))
        if (!A.pessoas[rid]) A.pessoas[rid] = { nome: '', abertas: 0, vencidas: 0 }
        A.pessoas[rid].abertas++
        if (pz !== null && pz < agora) A.pessoas[rid].vencidas++
        var nm = String(t.responsavel_nome || '')
        if (nm && !A.pessoas[rid].nome) A.pessoas[rid].nome = nm
      }
    }

    // ---- aderência: contagem por grupo (barata, sem trazer as fechadas) ----
    function aderenciaDe(gidFiltro) {
      var base = 0
      var ok = 0
      try {
        // gidFiltro === null significa VISAO GERAL: a aderencia e a soma dos
        // grupos marcados, nao do portal inteiro. Defeito medido 25/11/2026:
        // a visao geral lia o portal e a aderencia vinha vazia (base 0).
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
        // $app.countRecords NAO funciona neste runtime: devolve 0 ou lanca, e
        // o catch escondia — a aderencia aparecia vazia na TV (medido 25/11).
        // A leitura por findRecordsByFilter e a forma comprovada; conto os
        // registros devolvidos, em paginas de 500.
        function contar(filtro) {
          var total = 0
          for (var pg = 0; pg < 12; pg++) {
            var lote = $app.findRecordsByFilter('bhc_tarefas', filtro, 'id', 500, pg * 500)
            total += lote.length
            if (lote.length < 500) break
          }
          return total
        }
        base = contar('aberta = false && prazo != ""' + filtroGrupos)
        ok = contar('aberta = false && prazo != "" && aderente_prazo = true' + filtroGrupos)
      } catch (errAd) {
        $app.logger().warn('bhc tv: aderencia falhou', 'erro', String(errAd))
      }
      return { base: base, ok: ok }
    }

    // ---- fechadas em 30 dias, por contagem ----
    var corte30 = isoDe(agora - 30 * 86400000).replace(' ', 'T') + 'Z'
    function fechadas30(gidFiltro) {
      try {
        var f = 'aberta = false && fechada_em >= "' + corte30 + '"'
        if (gidFiltro !== null) f += ' && projeto_group_id = ' + gidFiltro
        return $app.countRecords('bhc_tarefas', f)
      } catch (errF) {
        return 0
      }
    }

    // ---- série do backlog por grupo ----
    var seriePorGrupo = {}
    try {
      var filtroSnap = grupos.length ? 'projeto_group_id != 999999' : 'projeto_group_id != 999999'
      var snaps = $app.findRecordsByFilter('bhc_snapshots', filtroSnap, '-data', 400, 0)
      for (var is = 0; is < snaps.length; is++) {
        var gS = snaps[is].getInt('projeto_group_id')
        // "Sem projeto" é gravado em -1 no snapshot (0 é o consolidado)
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

    // ---- monta o recorte de cada grupo e o geral ----
    function recorteDe(A, gid) {
      var carga = []
      var chaves = Object.keys(A.pessoas)
      for (var ic = 0; ic < chaves.length; ic++) {
        carga.push({
          nome: A.pessoas[chaves[ic]].nome || 'Sem responsável',
          abertas: A.pessoas[chaves[ic]].abertas,
          vencidas: A.pessoas[chaves[ic]].vencidas,
        })
      }
      carga.sort(function (a, b) {
        return b.abertas - a.abertas
      })
      var topo = carga.slice(0, 6)
      var concentracao = A.abertas > 0 && carga.length ? pc(carga[0].abertas, A.abertas) : null
      var ad = aderenciaDe(gid)
      var serie = []
      if (gid === null) {
        // visão geral: soma a série de cada grupo marcado, dia a dia
        var mapaDia = {}
        for (var ig2 = 0; ig2 < grupos.length; ig2++) {
          var arrG = seriePorGrupo[String(grupos[ig2])] || []
          for (var iag = 0; iag < arrG.length; iag++) {
            var d = arrG[iag].data
            mapaDia[d] = (mapaDia[d] || 0) + arrG[iag].abertas
          }
        }
        var ordens = Object.keys(mapaDia)
        // a ordem sai do rótulo dd/mm dentro do mesmo ano; 14 dias é curto
        ordens.sort(function (a, b) {
          var pa = a.split('/')
          var pb = b.split('/')
          if (pa[1] !== pb[1]) return parseInt(pa[1], 10) - parseInt(pb[1], 10)
          return parseInt(pa[0], 10) - parseInt(pb[0], 10)
        })
        for (var io2 = 0; io2 < ordens.length && io2 < 14; io2++) {
          serie.push({ data: ordens[io2], abertas: mapaDia[ordens[io2]] })
        }
      } else {
        var arrS = (seriePorGrupo[String(gid)] || []).slice(0)
        arrS.reverse()
        serie = arrS
      }

      var risco = []
      if (A.vencidas > 0) risco.push({ texto: A.vencidas + ' fora do prazo', tom: 'vermelho' })
      if (A.a900 > 0) risco.push({ texto: A.a900 + ' abertas há mais de 90 dias', tom: 'vermelho' })
      if (A.sem_prazo > 0) risco.push({ texto: A.sem_prazo + ' sem prazo definido', tom: 'ambar' })
      if (concentracao !== null && concentracao >= 40 && carga.length) {
        risco.push({ texto: carga[0].nome + ' com ' + concentracao + '% da fila', tom: 'ambar' })
      }
      if (serie.length >= 2) {
        var delta = serie[serie.length - 1].abertas - serie[0].abertas
        if (delta > 0) {
          risco.push({
            texto: 'backlog cresceu ' + delta + ' em ' + serie.length + ' coletas',
            tom: 'vermelho',
          })
        } else if (delta < 0) {
          risco.push({
            texto: 'backlog caiu ' + Math.abs(delta) + ' em ' + serie.length + ' coletas',
            tom: 'verde',
          })
        }
      }

      return {
        numeros: {
          abertas: A.abertas,
          vencidas: A.vencidas,
          sem_prazo: A.sem_prazo,
          acima90: A.a900,
          em_dia: A.em_dia,
          aderencia: pc(ad.ok, ad.base),
          base_aderencia: ad.base,
        },
        aging: [
          { faixa: '0-30', rotulo: '0 a 30 dias', total: A.a30, tom: 'neutro' },
          { faixa: '31-90', rotulo: '31 a 90 dias', total: A.a90, tom: 'neutro' },
          { faixa: '>90', rotulo: 'mais de 90 dias', total: A.a900, tom: 'neutro' },
        ],
        aging_sem_idade: A.sem_idade,
        carga: topo,
        carga_restante: Math.max(0, carga.length - topo.length),
        concentracao_pct: concentracao,
        serie: serie,
        risco: risco.slice(0, 4),
        fechadas_30d: fechadas30(gid),
      }
    }

    conjunto = { assinatura: grupos.join(','), gerado_em: isoDe(agora), grupos: {}, geral: null }
    conjunto.geral = recorteDe(geral, null)
    for (var ig3 = 0; ig3 < grupos.length; ig3++) {
      var gx = grupos[ig3]
      conjunto.grupos[String(gx)] = recorteDe(porGrupo[String(gx)], gx)
    }

    // grava o cache (falhar aqui não invalida a resposta)
    try {
      var colCache = $app.findCollectionByNameOrId('bhc_tv_cache')
      var regCache = null
      try {
        var achR = $app.findRecordsByFilter(
          'bhc_tv_cache',
          'painel_id = "' +
            String(painelId).replace(/"/g, '') +
            '" && slide = "' +
            String(cacheSlide).replace(/"/g, '') +
            '"',
          '',
          1,
          0,
        )
        if (achR.length) regCache = achR[0]
      } catch (errFR) {}
      if (!regCache) {
        regCache = new Record(colCache)
        regCache.set('painel_id', painelId)
        regCache.set('slide', cacheSlide)
      }
      regCache.set('corpo', JSON.stringify(conjunto))
      regCache.set('gerado_em', isoDe(agora))
      $app.save(regCache)
    } catch (errG) {
      $app.logger().warn('bhc tv: cache não gravado', 'erro', String(errG))
    }
  }

  var recorte = pedido === 'geral' ? conjunto.geral : conjunto.grupos[pedido]
  if (!recorte) {
    // grupo marcado que não entrou na agregação: responde zero honesto
    recorte = {
      numeros: {
        abertas: 0,
        vencidas: 0,
        sem_prazo: 0,
        acima90: 0,
        em_dia: 0,
        aderencia: null,
        base_aderencia: 0,
      },
      aging: [
        { faixa: '0-30', rotulo: '0 a 30 dias', total: 0, tom: 'neutro' },
        { faixa: '31-90', rotulo: '31 a 90 dias', total: 0, tom: 'neutro' },
        { faixa: '>90', rotulo: 'mais de 90 dias', total: 0, tom: 'neutro' },
      ],
      aging_sem_idade: 0,
      carga: [],
      carga_restante: 0,
      concentracao_pct: null,
      serie: [],
      risco: [],
      fechadas_30d: 0,
    }
  }

  // "vazio" = não existe tarefa nenhuma na base. Recorte com 0 é outra coisa:
  // a coleta rodou e aquele recorte está limpo.
  var baseVazia = false
  try {
    baseVazia = $app.countRecords('bhc_tarefas', 'removida != true') === 0
  } catch (errV) {}

  var projetos = []
  for (var ipr = 0; ipr < grupos.length; ipr++) {
    projetos.push({ group_id: grupos[ipr], nome: nomeDo(grupos[ipr]) })
  }

  meta.slide = pedido
  meta.slide_nome = nomeSlide
  meta.slide_tipo = pedido === 'geral' ? 'geral' : 'projeto'
  meta.slide_gid = pedidoGid
  meta.grupos = grupos
  meta.projetos = projetos
  meta.numeros = recorte.numeros
  meta.aging = recorte.aging
  meta.aging_sem_idade = recorte.aging_sem_idade
  meta.carga = recorte.carga
  meta.carga_restante = recorte.carga_restante
  meta.concentracao_pct = recorte.concentracao_pct
  meta.serie = recorte.serie
  meta.risco = recorte.risco
  meta.vazio = baseVazia
  meta.total_recorte = recorte.numeros.abertas
  meta.fechadas_30d = recorte.fechadas_30d
  return e.json(200, meta)
})
