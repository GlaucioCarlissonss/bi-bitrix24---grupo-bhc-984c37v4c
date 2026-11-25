// Disparo manual da sincronizacao: botao "Sincronizar agora" do painel.
// SOMENTE LEITURA no Bitrix. Mesma logica do cron bhc_sync_bitrix.js,
// duplicada porque hooks nao compartilham funcoes entre arquivos.
routerAdd('POST', '/backend/v1/bhc-sync', (e) => {
  var t0 = Date.now()
  var base = ($secrets.get('BITRIX24_WEBHOOK_URL') || '').trim()
  if (base && base.charAt(base.length - 1) !== '/') base = base + '/'
  var out = { ok: false, mensagem: '', tarefas_lidas: 0, gatilho: 'manual' }

  // Trava anti-abuso: o painel e aberto por link, entao a rota nao exige login.
  // Sincronizacao repetida em menos de 10 minutos devolve a ultima em vez de
  // gastar a cota do Bitrix de novo.
  try {
    var recentes = $app.findRecordsByFilter(
      'bhc_sync_log',
      "terminado_em != '' && iniciado_em > {:limite}",
      '-iniciado_em',
      1,
      0,
      { limite: new Date(Date.now() - 10 * 60 * 1000).toISOString().replace('T', ' ') },
    )
    if (recentes.length > 0) {
      return e.json(200, {
        ok: true,
        mensagem:
          'Sincronizacao recente: ' +
          recentes[0].getString('mensagem') +
          ' (rode de novo em ate 10 minutos).',
        tarefas_lidas: recentes[0].getInt('tarefas_lidas'),
        gatilho: 'reaproveitado',
      })
    }
  } catch (err) {
    // sem log legivel: segue com a sincronizacao
  }

  function sqlDat(ms) {
    if (ms === null || ms === undefined) return ''
    return new Date(ms).toISOString().replace('T', ' ')
  }
  function diaLocal(ms) {
    return Math.floor((ms - 3 * 3600 * 1000) / 86400000)
  }
  function dataLocalISO(ms) {
    return new Date(diaLocal(ms) * 86400000 + 3 * 3600 * 1000 + 12 * 3600 * 1000)
      .toISOString()
      .replace('T', ' ')
  }
  function epoch(s) {
    if (!s) return null
    var t = new Date(s).getTime()
    return isNaN(t) ? null : t
  }
  function inteiro(v) {
    if (v === null || v === undefined || v === '') return null
    var n = parseInt(String(v), 10)
    return isNaN(n) ? null : n
  }
  function texto(v) {
    return v === null || v === undefined ? '' : String(v)
  }
  function campo(o, nomes) {
    for (var i = 0; i < nomes.length; i++) {
      if (o[nomes[i]] !== undefined && o[nomes[i]] !== null) return o[nomes[i]]
    }
    return null
  }
  function mediana(nums) {
    if (!nums.length) return null
    var a = nums.slice(0).sort(function (x, y) {
      return x - y
    })
    var m = Math.floor(a.length / 2)
    return a.length % 2 === 1 ? a[m] : (a[m - 1] + a[m]) / 2
  }
  function pct(parte, total) {
    return total ? Math.round((parte / total) * 1000) / 10 : null
  }
  function lerJson(res) {
    var j = res.json
    if (typeof j === 'string') j = JSON.parse(j)
    if (!j) {
      try {
        j = JSON.parse(new TextDecoder('utf-8').decode(res.body))
      } catch (err) {
        j = null
      }
    }
    if (j && j.error && !j.result) throw new Error('Bitrix: ' + texto(j.error))
    return j
  }

  var logRec = new Record($app.findCollectionByNameOrId('bhc_sync_log'))
  logRec.set('iniciado_em', sqlDat(t0))
  logRec.set('gatilho', 'manual')
  function registrar(status, msg, qtd) {
    try {
      logRec.set('status', status)
      logRec.set('mensagem', msg)
      logRec.set('tarefas_lidas', qtd || 0)
      logRec.set('projetos', 2)
      logRec.set('terminado_em', sqlDat(Date.now()))
      logRec.set('duracao_seg', Math.round((Date.now() - t0) / 1000))
      $app.save(logRec)
    } catch (err) {
      $app.logger().error('bhc sync manual: log falhou', 'erro', String(err))
    }
  }

  if (!base) {
    out.mensagem = 'Webhook do Bitrix24 nao configurado: falta o segredo BITRIX24_WEBHOOK_URL.'
    registrar('erro', out.mensagem, 0)
    return e.json(200, out)
  }

  var PROJETOS = [
    { gid: 331, nome: 'Implantação SpinCare' },
    { gid: 367, nome: 'TI-Contas a Pagar' },
  ]
  var SELECTS = [
    'ID',
    'TITLE',
    'STATUS',
    'DEADLINE',
    'CREATED_DATE',
    'CLOSED_DATE',
    'RESPONSIBLE_ID',
    'GROUP_ID',
    'DESCRIPTION',
    'COMMENTS_COUNT',
    'ACTIVITY_DATE',
  ]
  var ROTULO = {
    1: 'Nova',
    2: 'Pendente',
    3: 'Em andamento',
    4: 'Quase concluída',
    5: 'Concluída',
    6: 'Adiada',
    7: 'Recusada',
  }

  var agora = Date.now()
  var hojeDia = diaLocal(agora)

  try {
    var todas = []
    var porProjeto = {}
    for (var p = 0; p < PROJETOS.length; p++) {
      var gid = PROJETOS[p].gid
      var lista = []
      var start = 0
      var total = null
      for (var pg = 0; pg < 60; pg++) {
        var res = $http.send({
          url: base + 'tasks.task.list',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filter: { GROUP_ID: gid },
            select: SELECTS,
            start: start,
            order: { ID: 'asc' },
          }),
          timeout: 60,
        })
        if (res.statusCode !== 200)
          throw new Error('HTTP ' + res.statusCode + ' (projeto ' + gid + ')')
        var j = lerJson(res)
        var pag = j && j.result ? j.result.tasks || j.result : null
        if (!pag) throw new Error('Resposta inesperada do Bitrix (projeto ' + gid + ')')
        for (var i = 0; i < pag.length; i++) lista.push(pag[i])
        if (total === null) total = j.total !== undefined ? j.total : pag.length
        if (!pag.length) break
        start = start + pag.length
        if (start >= total) break
      }
      porProjeto[gid] = lista
      for (var q = 0; q < lista.length; q++) {
        lista[q].__proj = gid
        lista[q].__projNome = PROJETOS[p].nome
        todas.push(lista[q])
      }
    }

    var nomes = {}
    try {
      var ru = $http.send({
        url: base + 'user.get',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        timeout: 30,
      })
      if (ru.statusCode === 200) {
        var ju = lerJson(ru)
        var lu = ju && ju.result ? ju.result : []
        for (var iu = 0; iu < lu.length; iu++) {
          var nm = (texto(lu[iu].NAME) + ' ' + texto(lu[iu].LAST_NAME)).trim()
          if (nm) nomes[String(lu[iu].ID)] = nm
        }
      }
    } catch (err) {}

    var idsAbertas = []
    for (var ia = 0; ia < todas.length; ia++) {
      if (inteiro(campo(todas[ia], ['STATUS'])) !== 5) {
        var ida = inteiro(campo(todas[ia], ['ID']))
        if (ida) idsAbertas.push(ida)
      }
    }
    var comentarios = {}
    for (var ini = 0; ini < idsAbertas.length; ini += 50) {
      var fatia = idsAbertas.slice(ini, ini + 50)
      var cmd = {}
      for (var ic = 0; ic < fatia.length; ic++) {
        cmd['c' + ic] = 'task.commentitem.getlist?TASKID=' + fatia[ic] + '&ORDER[POST_DATE]=DESC'
      }
      try {
        var rb = $http.send({
          url: base + 'batch',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ halt: 0, cmd: cmd }),
          timeout: 60,
        })
        if (rb.statusCode !== 200) continue
        var jb = lerJson(rb)
        var rr = jb && jb.result ? jb.result.result : null
        if (!rr) continue
        for (var ik = 0; ik < fatia.length; ik++) {
          var li = rr['c' + ik]
          if (li && li.length) {
            var quando = campo(li[0], ['POST_DATE', 'post_date', 'DATE_CREATE'])
            if (quando) comentarios[String(fatia[ik])] = quando
          }
        }
      } catch (err) {}
    }

    var campos = [
      'id',
      'id_bitrix',
      'projeto_group_id',
      'projeto_nome',
      'titulo',
      'status',
      'status_rotulo',
      'prazo',
      'criada_em',
      'fechada_em',
      'atividade_em',
      'responsavel_id',
      'responsavel_nome',
      'tem_descricao',
      'comentarios_total',
      'ultimo_comentario_em',
      'comentarios_verificados_em',
      'aging_dias',
      'faixa_aging',
      'aberta',
      'ja_fechou',
      'reaberta',
      'aderente_prazo',
      'dias_parada',
      'snapshot_em',
      'created',
      'updated',
    ]
    var marc = []
    for (var m1 = 0; m1 < campos.length; m1++) marc.push('{:' + campos[m1] + '}')
    var sets = []
    for (var m2 = 2; m2 < campos.length; m2++) sets.push(campos[m2] + ' = excluded.' + campos[m2])
    var sqlUpsert =
      'INSERT INTO bhc_tarefas (' +
      campos.join(', ') +
      ') VALUES (' +
      marc.join(', ') +
      ') ON CONFLICT(id_bitrix) DO UPDATE SET ' +
      sets.join(', ')

    var gravadas = 0
    for (var it = 0; it < todas.length; it++) {
      var t = todas[it]
      var idB = inteiro(campo(t, ['ID']))
      if (!idB) continue
      var st = inteiro(campo(t, ['STATUS']))
      var pz = epoch(campo(t, ['DEADLINE']))
      var cr = epoch(campo(t, ['CREATED_DATE']))
      var fe = epoch(campo(t, ['CLOSED_DATE']))
      var at = epoch(campo(t, ['ACTIVITY_DATE']))
      var rid = inteiro(campo(t, ['RESPONSIBLE_ID']))
      var desc = texto(campo(t, ['DESCRIPTION']))
        .replace(/<[^>]*>/g, ' ')
        .trim()
      var ct = inteiro(campo(t, ['COMMENTS_COUNT']))
      var aberta = st !== 5
      var ucMs = comentarios[String(idB)] ? epoch(comentarios[String(idB)]) : null
      var ref = ucMs !== null ? ucMs : at
      var parada = aberta && ref ? Math.floor((agora - ref) / 86400000) : null
      var aging = null
      var faixa = ''
      if (aberta) {
        aging = cr ? hojeDia - diaLocal(cr) : null
        if (pz === null) faixa = 'sem_prazo'
        else if (aging === null || aging <= 30) faixa = '0-30'
        else if (aging <= 90) faixa = '31-90'
        else faixa = '>90'
      }
      $app
        .db()
        .newQuery(sqlUpsert)
        .bind({
          id: $security.randomString(15),
          id_bitrix: idB,
          projeto_group_id: t.__proj,
          projeto_nome: t.__projNome,
          titulo: texto(campo(t, ['TITLE'])),
          status: st === null ? 0 : st,
          status_rotulo: ROTULO[st] || '',
          prazo: sqlDat(pz),
          criada_em: sqlDat(cr),
          fechada_em: sqlDat(fe),
          atividade_em: sqlDat(at),
          responsavel_id: rid === null ? 0 : rid,
          responsavel_nome: nomes[String(rid)] || '',
          tem_descricao: desc.length > 0 ? 1 : 0,
          comentarios_total: ct === null ? 0 : ct,
          ultimo_comentario_em: sqlDat(ucMs),
          comentarios_verificados_em: sqlDat(agora),
          aging_dias: aging === null ? 0 : aging,
          faixa_aging: faixa,
          aberta: aberta ? 1 : 0,
          ja_fechou: fe !== null ? 1 : 0,
          reaberta: fe !== null && aberta ? 1 : 0,
          aderente_prazo: fe !== null && pz !== null && fe <= pz ? 1 : 0,
          dias_parada: parada === null ? 0 : parada,
          snapshot_em: sqlDat(agora),
          created: sqlDat(agora),
          updated: sqlDat(agora),
        })
        .execute()
      gravadas++
    }

    var grupos = [
      { gid: 331, nome: 'Implantação SpinCare' },
      { gid: 367, nome: 'TI-Contas a Pagar' },
      { gid: 0, nome: 'Consolidado' },
    ]
    var sqlSnap =
      'INSERT INTO bhc_snapshots (id, data, projeto_group_id, projeto_nome, abertas, wip, criadas_semana, fechadas_semana, throughput, backlog_delta, lead_time_mediano, aderencia_pct, aging_0_30, aging_31_90, aging_90_mais, sem_prazo, sem_descricao_pct, concentracao_pct, maior_responsavel, paradas_30d, reabertas, created, updated) ' +
      'VALUES ({:id}, {:data}, {:gid}, {:nome}, {:abertas}, {:wip}, {:criadas_semana}, {:fechadas_semana}, {:throughput}, {:backlog_delta}, {:lead_time}, {:aderencia}, {:a30}, {:a90}, {:a900}, {:semprazo}, {:semdesc}, {:concentracao}, {:maior}, {:paradas}, {:reabertas}, {:agora}, {:agora}) ' +
      'ON CONFLICT(data, projeto_group_id) DO UPDATE SET abertas = excluded.abertas, wip = excluded.wip, criadas_semana = excluded.criadas_semana, fechadas_semana = excluded.fechadas_semana, throughput = excluded.throughput, backlog_delta = excluded.backlog_delta, lead_time_mediano = excluded.lead_time_mediano, aderencia_pct = excluded.aderencia_pct, aging_0_30 = excluded.aging_0_30, aging_31_90 = excluded.aging_31_90, aging_90_mais = excluded.aging_90_mais, sem_prazo = excluded.sem_prazo, sem_descricao_pct = excluded.sem_descricao_pct, concentracao_pct = excluded.concentracao_pct, maior_responsavel = excluded.maior_responsavel, paradas_30d = excluded.paradas_30d, reabertas = excluded.reabertas, updated = excluded.updated'

    var diaSem = dataLocalISO(agora)
    for (var g = 0; g < grupos.length; g++) {
      var gg = grupos[g].gid
      var abertas = 0,
        wip = 0,
        a30 = 0,
        a90 = 0,
        a900 = 0,
        semPrazo = 0,
        semDesc = 0
      var crSem = 0,
        feSem = 0,
        paradas = 0,
        reab = 0
      var leads = []
      var ader = 0,
        cPrazo = 0
      var porResp = {}
      for (var w = 0; w < todas.length; w++) {
        var s = todas[w]
        if (gg !== 0 && s.__proj !== gg) continue
        var sst = inteiro(campo(s, ['STATUS']))
        var spz = epoch(campo(s, ['DEADLINE']))
        var scr = epoch(campo(s, ['CREATED_DATE']))
        var sfe = epoch(campo(s, ['CLOSED_DATE']))
        var sat = epoch(campo(s, ['ACTIVITY_DATE']))
        var sds = texto(campo(s, ['DESCRIPTION']))
          .replace(/<[^>]*>/g, ' ')
          .trim()
        var srid = inteiro(campo(s, ['RESPONSIBLE_ID']))
        if (sst !== 5) {
          abertas++
          if (sst === 2 || sst === 3 || sst === 4) wip++
          if (sfe !== null) reab++
          if (spz === null) semPrazo++
          else if (scr !== null) {
            var idd = hojeDia - diaLocal(scr)
            if (idd <= 30) a30++
            else if (idd <= 90) a90++
            else a900++
          } else a30++
          if (!sds.length) semDesc++
          if (sat !== null && agora - sat > 30 * 86400000) paradas++
          porResp[String(srid)] = (porResp[String(srid)] || 0) + 1
        } else if (sfe !== null) {
          if (scr !== null) leads.push((sfe - scr) / 86400000)
          if (spz !== null) {
            cPrazo++
            if (sfe <= spz) ader++
          }
        }
        if (scr !== null && agora - scr <= 7 * 86400000) crSem++
        if (sfe !== null && agora - sfe <= 7 * 86400000) feSem++
      }
      var mQtd = 0
      var mNome = ''
      var ks = Object.keys(porResp)
      for (var kk = 0; kk < ks.length; kk++) {
        if (porResp[ks[kk]] > mQtd) {
          mQtd = porResp[ks[kk]]
          mNome = nomes[ks[kk]] || 'Usuário ' + ks[kk]
        }
      }
      var lead = mediana(leads)
      var ad = pct(ader, cPrazo)
      var sd = pct(semDesc, abertas)
      var co = pct(mQtd, abertas)
      $app
        .db()
        .newQuery(sqlSnap)
        .bind({
          id: $security.randomString(15),
          data: diaSem,
          gid: gg,
          nome: grupos[g].nome,
          abertas: abertas,
          wip: wip,
          criadas_semana: crSem,
          fechadas_semana: feSem,
          throughput: feSem,
          backlog_delta: crSem - feSem,
          lead_time: lead === null ? 0 : Math.round(lead * 10) / 10,
          aderencia: ad === null ? 0 : ad,
          a30: a30,
          a90: a90,
          a900: a900,
          semprazo: semPrazo,
          semdesc: sd === null ? 0 : sd,
          concentracao: co === null ? 0 : co,
          maior: mNome,
          paradas: paradas,
          reabertas: reab,
          agora: sqlDat(agora),
        })
        .execute()
    }

    var sqlResp =
      'INSERT INTO bhc_responsaveis (id, bitrix_id, nome, projeto_group_id, abertas, vencidas, fechadas_30d, total, idade_mediana_abertas, created, updated) ' +
      'VALUES ({:id}, {:bitrix_id}, {:nome}, {:gid}, {:abertas}, {:vencidas}, {:fechadas30}, {:total}, {:idade}, {:agora}, {:agora}) ' +
      'ON CONFLICT(bitrix_id, projeto_group_id) DO UPDATE SET nome = excluded.nome, abertas = excluded.abertas, vencidas = excluded.vencidas, fechadas_30d = excluded.fechadas_30d, total = excluded.total, idade_mediana_abertas = excluded.idade_mediana_abertas, updated = excluded.updated'

    var acum = {}
    for (var ir = 0; ir < todas.length; ir++) {
      var tr = todas[ir]
      var str = inteiro(campo(tr, ['STATUS']))
      var rdr = inteiro(campo(tr, ['RESPONSIBLE_ID']))
      var fer = epoch(campo(tr, ['CLOSED_DATE']))
      var pzr = epoch(campo(tr, ['DEADLINE']))
      var crr = epoch(campo(tr, ['CREATED_DATE']))
      var alvos = [tr.__proj, 0]
      for (var ia2 = 0; ia2 < alvos.length; ia2++) {
        var ch = String(rdr) + '|' + alvos[ia2]
        if (!acum[ch])
          acum[ch] = {
            rid: rdr,
            gid: alvos[ia2],
            abertas: 0,
            vencidas: 0,
            f30: 0,
            total: 0,
            idades: [],
          }
        var rg = acum[ch]
        rg.total++
        if (str !== 5) {
          rg.abertas++
          if (pzr !== null && pzr < agora) rg.vencidas++
          if (crr !== null) rg.idades.push(hojeDia - diaLocal(crr))
        } else if (fer !== null && agora - fer <= 30 * 86400000) rg.f30++
      }
    }
    var krs = Object.keys(acum)
    for (var kr = 0; kr < krs.length; kr++) {
      var r2 = acum[krs[kr]]
      var md = mediana(r2.idades)
      $app
        .db()
        .newQuery(sqlResp)
        .bind({
          id: $security.randomString(15),
          bitrix_id: r2.rid === null ? 0 : r2.rid,
          nome: nomes[String(r2.rid)] || 'Usuário ' + r2.rid,
          gid: r2.gid,
          abertas: r2.abertas,
          vencidas: r2.vencidas,
          fechadas30: r2.f30,
          total: r2.total,
          idade: md === null ? 0 : Math.round(md),
          agora: sqlDat(agora),
        })
        .execute()
    }

    for (var ip = 0; ip < PROJETOS.length; ip++) {
      var lp = porProjeto[PROJETOS[ip].gid] || []
      var abP = 0
      for (var iz = 0; iz < lp.length; iz++) {
        if (inteiro(campo(lp[iz], ['STATUS'])) !== 5) abP++
      }
      $app
        .db()
        .newQuery(
          'UPDATE bhc_projetos SET tarefas_total = {:t}, abertas = {:a}, ultima_sync = {:ag}, updated = {:ag} WHERE group_id = {:g}',
        )
        .bind({ t: lp.length, a: abP, g: PROJETOS[ip].gid, ag: sqlDat(agora) })
        .execute()
    }

    out.ok = true
    out.tarefas_lidas = gravadas
    out.mensagem = 'Sincronizacao concluida: ' + gravadas + ' tarefas lidas do Bitrix.'
    registrar('ok', out.mensagem, gravadas)
  } catch (err) {
    out.mensagem = 'Falha na sincronizacao: ' + String(err)
    $app.logger().error('bhc sync manual falhou', 'erro', String(err))
    registrar('erro', out.mensagem, out.tarefas_lidas)
  }
  return e.json(200, out)
})
