// MODO TV — gestão à vista, sem login, com chave POR PAINEL.
//
// O QUE MUDOU EM 25/11/2026 (tarefa da DONA, Skip 82588):
//   - a base vai passar de 176 para ~3.585 abertas em 57 grupos. A versão
//     anterior carregava TODAS as tarefas na memória do hook a cada pedido.
//     Agora a conta é em SQL (SUM/CASE numa passada, com índice por grupo+aberta)
//     e o agregado fica 30 s em bhc_tv_cache — dez TVs no mesmo painel custam
//     UMA agregação, não dez.
//   - cada painel tem o SEU token e a SUA lista de grupos (bhc_paineis).
//     Revogar um painel não derruba os outros, ao contrário da chave única
//     BHC_TV_TOKEN de antes.
//   - o painel antigo virou registro na migração 0017 com 331 e 367 e a MESMA
//     chave: a parede que já está ligada não podia piscar.
//
// O QUE ESTA ROTA NUNCA DEVOLVE: título, descrição ou id de tarefa. Título de
// tarefa no Bitrix do cliente carrega nome de paciente (dado pessoal de saúde,
// LGPD). A agregação é GROUP BY: o dado individual nem chega a ser montado.
//
// ASSINATURA: /backend/v1/bhc-tv?k=<token do painel>[&slide=geral|<gid>]
//   sem slide     -> manifesto: lista de slides do painel (o que a TV monta)
//   slide=geral   -> agregado só dos grupos marcados no painel
//   slide=<gid>   -> agregado daquele grupo, SE estiver marcado no painel
//   grupo 0 é o "Sem projeto" (tarefa do Bitrix sem GROUP_ID): grupo comum,
//   escolhido por checkbox como qualquer outro.
//
// ARMADILHAS DO JSVM RESPEITADAS: nada fora do callback existe em runtime;
// e.queryParam pode não existir nesta versão (fallback no parse do endereço);
// SQL cru só por $app.db().newQuery(...).bind(...).all()/one(). E SQL cru NÃO
// emite evento de realtime — por isso a TV escuta bhc_sync_log, que é gravado
// por $app.save.
routerAdd('GET', '/backend/v1/bhc-tv', (e) => {
  try {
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

    // ---------- utilidades (inline) ----------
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

    var agora = Date.now()
    var hojeDia = diaLocal(agora)

    // ---------- 1) qual painel ----------
    var painel = null
    try {
      var achados = $app.findRecordsByFilter('bhc_paineis', 'token = {:t}', '', 1, 0, { t: chave })
      if (achados.length) painel = achados[0]
    } catch (errP) {
      $app.logger().error('bhc tv: leitura de painel falhou', 'erro', String(errP))
      return e.json(500, {
        ok: false,
        motivo: 'painel',
        mensagem: 'Não consegui ler o painel agora.',
      })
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
      return e.json(401, {
        ok: false,
        motivo: 'inativo',
        mensagem: 'Este painel foi desativado.',
      })
    }

    var painelId = painel.id
    var painelNome = painel.getString('nome') || 'Painel'
    var grupos = listaGrupos(painel.getString('grupos'))

    // ---------- 2) blocos e ritmo ----------
    // Painel sem configuração própria herda bhc_config (a da parede de hoje).
    var blocos = { numeros: true, aging: true, carga: true, serie: true, risco: true }
    var segundos = 20
    try {
      var cf = $app.findRecordsByFilter('bhc_config', '', '', 1, 0, {})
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
        if (!isNaN(sg0) && sg0 >= 10) segundos = Math.min(sg0, 600)
      }
    } catch (errB) {}
    var brutoBlocos = painel.getString('tv_blocos')
    if (brutoBlocos) {
      try {
        var objP = JSON.parse(brutoBlocos)
        var ksP = ['numeros', 'aging', 'carga', 'serie', 'risco']
        for (var ikP = 0; ikP < ksP.length; ikP++) {
          blocos[ksP[ikP]] = objP[ksP[ikP]] !== false
        }
      } catch (errBP) {
        $app.logger().warn('bhc tv: blocos do painel ilegíveis', 'erro', String(errBP))
      }
    }
    var sgP = painel.getInt('tv_segundos_slide')
    if (!isNaN(sgP) && sgP >= 10) segundos = Math.min(sgP, 600)

    // ---------- 3) nomes dos projetos ----------
    var nomesProj = {}
    try {
      var todosProj = $app.findRecordsByFilter('bhc_projetos', '', 'group_id', 500, 0, {})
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
      var logs = $app.findRecordsByFilter('bhc_sync_log', '', '-terminado_em', 1, 0, {})
      if (logs.length) {
        coletadoMs = msDe(logs[0].getString('terminado_em'))
        if (coletadoMs === null) coletadoMs = msDe(logs[0].getString('iniciado_em'))
      }
    } catch (errL) {}
    if (coletadoMs === null) {
      try {
        var ult = $app.db().newQuery('SELECT MAX(snapshot_em) AS m FROM bhc_tarefas').one()
        if (ult && ult.m) coletadoMs = msDe(ult.m)
      } catch (errU) {}
    }

    // ---------- 5) manifesto de slides ----------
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
      painel: { id: painelId, nome: painelNome, slug: painel.getString('slug') || '' },
      segundos_slide: segundos,
      blocos: blocos,
      gerado_em: isoDe(agora),
      coletado_em: isoDe(coletadoMs),
    }

    var pedido = lerParam('slide')
    if (!pedido) {
      meta.slides = slides
      try {
        var c0 = $app
          .db()
          .newQuery(
            'SELECT COUNT(*) AS q FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0)',
          )
          .one()
        meta.vazio = n(c0.q) === 0
      } catch (errZ) {
        meta.vazio = false
      }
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
      // grupo que NÃO está neste painel é 404 explícito: devolver o geral daria
      // ao slide o número do todo e ninguém perceberia na parede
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

    // lista literal de inteiros, montada DEPOIS de validada: nenhum texto do
    // pedido entra no SQL. Painel sem grupo marcado não pode virar "IN ()".
    var lista = ''
    for (var il = 0; il < alvoGrupos.length; il++) {
      if (il > 0) lista += ','
      lista += String(parseInt(String(alvoGrupos[il]), 10))
    }
    var semGrupo = alvoGrupos.length === 0
    var filtroGrupo = semGrupo ? ' AND 1 = 0 ' : ' AND projeto_group_id IN (' + lista + ') '
    var vivo = ' WHERE (removida IS NULL OR removida = 0) ' + filtroGrupo

    // ---------- 7) cache de 30 s ----------
    var CACHE_MS = 30000
    var chaveCache = pedido
    var cacheEm = null
    var cacheCorpo = ''
    try {
      var regCache = $app
        .db()
        .newQuery(
          'SELECT corpo, gerado_em FROM bhc_tv_cache WHERE painel_id = {:p} AND slide = {:s}',
        )
        .bind({ p: painelId, s: chaveCache })
        .all()
      if (regCache && regCache.length) {
        cacheCorpo = String(regCache[0].corpo || '')
        cacheEm = msDe(regCache[0].gerado_em)
      }
    } catch (errC) {
      $app.logger().warn('bhc tv: cache ilegível', 'erro', String(errC))
    }

    var corpo = null
    var doCache = false
    if (cacheCorpo && cacheEm !== null && agora - cacheEm < CACHE_MS) {
      try {
        corpo = JSON.parse(cacheCorpo)
        doCache = true
      } catch (errCC) {
        corpo = null
      }
    }

    // ---------- 8) agregação em SQL ----------
    if (!corpo) {
      // idade em DIAS LOCAIS: date(col,'-3 hours') traz o dia de São Paulo, e o
      // CAST evita que 90,4 dias conte como "mais de 90" por fração
      var idade = "CAST(julianday(:hoje) - julianday(date(criada_em, '-3 hours')) AS INTEGER)"
      var sqlUnico =
        'SELECT COUNT(*) AS total, ' +
        'SUM(CASE WHEN aberta = 1 THEN 1 ELSE 0 END) AS abertas, ' +
        "SUM(CASE WHEN aberta = 1 AND (prazo IS NULL OR prazo = '') THEN 1 ELSE 0 END) AS sem_prazo, " +
        "SUM(CASE WHEN aberta = 1 AND prazo IS NOT NULL AND prazo <> '' AND prazo < :agora THEN 1 ELSE 0 END) AS vencidas, " +
        "SUM(CASE WHEN aberta = 1 AND prazo IS NOT NULL AND prazo <> '' AND prazo >= :agora THEN 1 ELSE 0 END) AS em_dia, " +
        "SUM(CASE WHEN aberta = 1 AND criada_em IS NOT NULL AND criada_em <> '' AND " +
        idade +
        ' > 90 THEN 1 ELSE 0 END) AS a900, ' +
        "SUM(CASE WHEN aberta = 1 AND criada_em IS NOT NULL AND criada_em <> '' AND " +
        idade +
        ' > 30 AND ' +
        idade +
        ' <= 90 THEN 1 ELSE 0 END) AS a90, ' +
        "SUM(CASE WHEN aberta = 1 AND criada_em IS NOT NULL AND criada_em <> '' AND " +
        idade +
        ' <= 30 THEN 1 ELSE 0 END) AS a30, ' +
        "SUM(CASE WHEN aberta = 1 AND (criada_em IS NULL OR criada_em = '') THEN 1 ELSE 0 END) AS sem_idade, " +
        "SUM(CASE WHEN aberta = 0 AND prazo IS NOT NULL AND prazo <> '' THEN 1 ELSE 0 END) AS fech_com_prazo, " +
        "SUM(CASE WHEN aberta = 0 AND prazo IS NOT NULL AND prazo <> '' AND aderente_prazo = 1 THEN 1 ELSE 0 END) AS fech_aderente, " +
        "SUM(CASE WHEN aberta = 0 AND fechada_em IS NOT NULL AND fechada_em <> '' AND fechada_em >= :corte30 THEN 1 ELSE 0 END) AS fech_30d " +
        'FROM bhc_tarefas' +
        vivo

      var hojeIso = isoDe(hojeDia * 86400000 + 3 * 3600000)
      var corte30 = isoDe((hojeDia - 30) * 86400000 + 3 * 3600000)
      var agg = null
      try {
        agg = $app
          .db()
          .newQuery(sqlUnico)
          .bind({ agora: isoDe(agora), hoje: hojeIso, corte30: corte30 })
          .one()
      } catch (errA) {
        $app.logger().error('bhc tv: agregação falhou', 'erro', String(errA))
        return e.json(500, {
          ok: false,
          motivo: 'agregacao',
          mensagem: 'Não consegui calcular os números agora.',
        })
      }

      var abertas = n(agg.abertas)
      var vencidas = n(agg.vencidas)
      var semPrazo = n(agg.sem_prazo)
      var emDia = n(agg.em_dia)
      var a30 = n(agg.a30)
      var a90 = n(agg.a90)
      var a900 = n(agg.a900)
      var semIdade = n(agg.sem_idade)
      var fechComPrazo = n(agg.fech_com_prazo)
      var fechAderente = n(agg.fech_aderente)

      // ---------- carga por pessoa (top 6) ----------
      var carga = []
      var cargaTotal = 0
      try {
        var sqlCarga =
          "SELECT responsavel_id AS rid, COALESCE(MAX(responsavel_nome), '') AS nome, " +
          'COUNT(*) AS abertas, ' +
          "SUM(CASE WHEN prazo IS NOT NULL AND prazo <> '' AND prazo < :agora THEN 1 ELSE 0 END) AS vencidas " +
          'FROM bhc_tarefas' +
          ' WHERE (removida IS NULL OR removida = 0) AND aberta = 1 ' +
          filtroGrupo +
          'GROUP BY responsavel_id ORDER BY abertas DESC LIMIT 60'
        var cargasRs = $app
          .db()
          .newQuery(sqlCarga)
          .bind({ agora: isoDe(agora) })
          .all()
        for (var ic = 0; ic < cargasRs.length; ic++) {
          cargaTotal++
          if (carga.length < 6) {
            carga.push({
              nome: String(cargasRs[ic].nome || '') || 'Sem responsável',
              abertas: n(cargasRs[ic].abertas),
              vencidas: n(cargasRs[ic].vencidas),
            })
          }
        }
      } catch (errCg) {
        $app.logger().warn('bhc tv: carga falhou', 'erro', String(errCg))
      }
      var concentracao = abertas > 0 && carga.length ? pc(carga[0].abertas, abertas) : null

      // ---------- série do backlog ----------
      // O snapshot do grupo 0 é o CONSOLIDADO (legado). "Sem projeto" é gravado em
      // -1 pela ingestão, e é essa linha que o slide do grupo 0 lê.
      var serie = []
      if (!semGrupo) {
        var listaSnap = ''
        for (var isg = 0; isg < alvoGrupos.length; isg++) {
          if (isg > 0) listaSnap += ','
          listaSnap += String(alvoGrupos[isg] === 0 ? -1 : alvoGrupos[isg])
        }
        try {
          var srs = $app
            .db()
            .newQuery(
              'SELECT data, SUM(abertas) AS abertas FROM bhc_snapshots ' +
                'WHERE projeto_group_id IN (' +
                listaSnap +
                ') GROUP BY data ORDER BY data DESC LIMIT 14',
            )
            .all()
          for (var is = srs.length - 1; is >= 0; is--) {
            serie.push({ data: rotuloDia(srs[is].data), abertas: n(srs[is].abertas) })
          }
        } catch (errS) {
          $app.logger().warn('bhc tv: série falhou', 'erro', String(errS))
        }
      }

      // ---------- risco ----------
      var risco = []
      if (vencidas > 0) risco.push({ texto: vencidas + ' fora do prazo', tom: 'vermelho' })
      if (a900 > 0) risco.push({ texto: a900 + ' abertas há mais de 90 dias', tom: 'vermelho' })
      if (semPrazo > 0) risco.push({ texto: semPrazo + ' sem prazo definido', tom: 'ambar' })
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

      corpo = {
        numeros: {
          abertas: abertas,
          vencidas: vencidas,
          sem_prazo: semPrazo,
          acima90: a900,
          em_dia: emDia,
          aderencia: pc(fechAderente, fechComPrazo),
          base_aderencia: fechComPrazo,
        },
        // as faixas de idade somam as abertas (menos as sem criada_em, contadas à
        // parte e nunca inventadas como 0-30). Cor do aging é neutra de propósito.
        aging: [
          { faixa: '0-30', rotulo: '0 a 30 dias', total: a30, tom: 'neutro' },
          { faixa: '31-90', rotulo: '31 a 90 dias', total: a90, tom: 'neutro' },
          { faixa: '>90', rotulo: 'mais de 90 dias', total: a900, tom: 'neutro' },
        ],
        aging_sem_idade: semIdade,
        carga: carga,
        carga_restante: Math.max(0, cargaTotal - carga.length),
        concentracao_pct: concentracao,
        serie: serie,
        risco: risco.slice(0, 4),
        total: n(agg.total),
        fechadas_30d: n(agg.fech_30d),
      }

      // grava o cache; falhar aqui não invalida a resposta
      try {
        var corpoJson = JSON.stringify(corpo)
        var ex = $app
          .db()
          .newQuery('SELECT id FROM bhc_tv_cache WHERE painel_id = {:p} AND slide = {:s}')
          .bind({ p: painelId, s: chaveCache })
          .all()
        if (ex && ex.length) {
          $app
            .db()
            .newQuery(
              'UPDATE bhc_tv_cache SET corpo = {:c}, gerado_em = {:g}, updated = {:g} WHERE painel_id = {:p} AND slide = {:s}',
            )
            .bind({ c: corpoJson, g: isoDe(agora), p: painelId, s: chaveCache })
            .execute()
        } else {
          $app
            .db()
            .newQuery(
              'INSERT INTO bhc_tv_cache (id, painel_id, slide, corpo, gerado_em, created, updated) VALUES ({:id}, {:p}, {:s}, {:c}, {:g}, {:g}, {:g})',
            )
            .bind({
              id: $security.randomString(15),
              p: painelId,
              s: chaveCache,
              c: corpoJson,
              g: isoDe(agora),
            })
            .execute()
        }
      } catch (errG) {
        $app.logger().warn('bhc tv: cache não gravado', 'erro', String(errG))
      }
    }

    // ---------- 9) banco vazio? ----------
    // vazio = não existe tarefa nenhuma. Recorte sem tarefa é outra coisa: a
    // coleta rodou e aquele recorte está limpo.
    var baseVazia = false
    try {
      var c2 = $app
        .db()
        .newQuery('SELECT COUNT(*) AS q FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0)')
        .one()
      baseVazia = n(c2.q) === 0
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
    meta.de_cache = doCache
    meta.numeros = corpo.numeros
    meta.aging = corpo.aging
    meta.aging_sem_idade = corpo.aging_sem_idade
    meta.carga = corpo.carga
    meta.carga_restante = corpo.carga_restante
    meta.concentracao_pct = corpo.concentracao_pct
    meta.serie = corpo.serie
    meta.risco = corpo.risco
    meta.vazio = baseVazia
    meta.total_recorte = corpo.total
    meta.fechadas_30d = corpo.fechadas_30d
    return e.json(200, meta)
  } catch (errFora) {
    // DIAGNOSTICO TEMPORARIO: devolve a mensagem tecnica no campo "detalhe"
    // para achar a causa. A TV nao exibe este campo.
    $app.logger().error('bhc tv: excecao', 'erro', String(errFora))
    return e.json(500, {
      ok: false,
      motivo: 'excecao',
      mensagem: 'Nao consegui montar o painel agora.',
      detalhe: String(errFora),
    })
  }
})
