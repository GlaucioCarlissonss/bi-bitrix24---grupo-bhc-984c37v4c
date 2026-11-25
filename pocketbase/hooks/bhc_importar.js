// Entrada de dados do painel (compacto: hooks tem limite pratico de tamanho).
// POST /backend/v1/bhc-importar
//   sessao de administrador OU header X-Ingest-Token (segredo BHC_INGEST_TOKEN)
//   corpo: { tarefas: [...], usuarios: [...], projetos: [...], coleta_em, portal }
routerAdd('POST', '/backend/v1/bhc-importar', (e) => {
  var esperado = ($secrets.get('BHC_INGEST_TOKEN') || '').trim()
  var recebido = ''
  try {
    recebido = e.request.header.get('X-Ingest-Token') || ''
  } catch (x) {
    recebido = ''
  }
  var modo = 'sessao'
  if (esperado && recebido && recebido === esperado) {
    modo = 'token'
  } else {
    if (!e.auth) return e.json(401, { ok: false, mensagem: 'Sem sessao.' })
    if (!e.auth.getBool('admin'))
      return e.json(403, { ok: false, mensagem: 'Somente administrador.' })
    modo = 'admin'
  }

  var out = {
    ok: false,
    mensagem: '',
    tarefas: 0,
    responsaveis: 0,
    snapshots: 0,
    projetos: 0,
    recebidas: 0,
    ignoradas: 0,
    modo: modo,
  }

  function sql(ms) {
    return ms === null || ms === undefined ? '' : new Date(ms).toISOString().replace('T', ' ')
  }
  function diaL(ms) {
    return Math.floor((ms - 3 * 3600000) / 86400000)
  }
  function ep(v) {
    if (v === null || v === undefined || v === '') return null
    if (typeof v === 'number') return v > 1e12 ? v : v * 1000
    var s = String(v).trim()
    if (/^\d+$/.test(s)) {
      var n = parseInt(s, 10)
      return n > 1e12 ? n : n * 1000
    }
    var t = new Date(s).getTime()
    return isNaN(t) ? null : t
  }
  function it(v) {
    if (v === null || v === undefined || v === '') return null
    var n = parseInt(String(v), 10)
    return isNaN(n) ? null : n
  }
  function tx(v) {
    return v === null || v === undefined
      ? ''
      : String(v)
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
  }
  function cp(o, ns) {
    for (var i = 0; i < ns.length; i++) {
      if (o[ns[i]] !== undefined && o[ns[i]] !== null && o[ns[i]] !== '') return o[ns[i]]
    }
    return null
  }
  function med(a) {
    if (!a.length) return null
    var b = a.slice(0).sort(function (x, y) {
      return x - y
    })
    var m = Math.floor(b.length / 2)
    return b.length % 2 === 1 ? b[m] : (b[m - 1] + b[m]) / 2
  }
  function pc(p, t) {
    return t ? Math.round((p / t) * 1000) / 10 : 0
  }

  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (x) {
    return e.json(400, { ok: false, mensagem: 'Corpo invalido.' })
  }
  var brutas = corpo.tarefas || corpo.tasks || null
  if (!brutas || !brutas.length)
    return e.json(400, { ok: false, mensagem: 'Nenhuma tarefa no corpo (campo tarefas).' })
  out.recebidas = brutas.length

  var agora = ep(corpo.coleta_em) || Date.now()
  var hj = diaL(agora)
  var ROT = {
    1: 'Nova',
    2: 'Pendente',
    3: 'Em andamento',
    4: 'Quase concluída',
    5: 'Concluída',
    6: 'Adiada',
    7: 'Recusada',
  }
  var PAD = { 331: 'Implantação SpinCare', 367: 'TI-Contas a Pagar' }

  var nomes = {}
  var us = corpo.usuarios || []
  for (var iu = 0; iu < us.length; iu++) {
    var nm = tx(us[iu].nome || tx(us[iu].NAME) + ' ' + tx(us[iu].LAST_NAME))
    if (us[iu].id && nm) nomes[String(us[iu].id)] = nm
  }
  var nomesP = {}
  var ps = corpo.projetos || []
  for (var ip = 0; ip < ps.length; ip++) nomesP[String(ps[ip].group_id)] = tx(ps[ip].nome)

  var log = new Record($app.findCollectionByNameOrId('bhc_sync_log'))
  log.set('iniciado_em', sql(agora))
  log.set('gatilho', tx(corpo.gatilho) || 'importacao')

  try {
    // ---------- tarefas ----------
    var tSql =
      'INSERT INTO bhc_tarefas (id, id_bitrix, projeto_group_id, projeto_nome, titulo, status, status_rotulo, prazo, criada_em, fechada_em, atividade_em, responsavel_id, responsavel_nome, tem_descricao, comentarios_total, ultimo_comentario_em, comentarios_verificados_em, aging_dias, faixa_aging, aberta, ja_fechou, reaberta, aderente_prazo, dias_parada, snapshot_em, created, updated) ' +
      'VALUES ({:id}, {:idb}, {:gid}, {:pn}, {:tit}, {:st}, {:rot}, {:pz}, {:cr}, {:fe}, {:at}, {:rid}, {:rn}, {:td}, {:ct}, {:uc}, {:cv}, {:ag}, {:fx}, {:ab}, {:jf}, {:re}, {:ad}, {:dp}, {:ss}, {:ss}, {:ss}) ' +
      'ON CONFLICT(id_bitrix) DO UPDATE SET projeto_group_id = excluded.projeto_group_id, projeto_nome = excluded.projeto_nome, titulo = excluded.titulo, status = excluded.status, status_rotulo = excluded.status_rotulo, prazo = excluded.prazo, criada_em = excluded.criada_em, fechada_em = excluded.fechada_em, atividade_em = excluded.atividade_em, responsavel_id = excluded.responsavel_id, responsavel_nome = excluded.responsavel_nome, tem_descricao = excluded.tem_descricao, comentarios_total = excluded.comentarios_total, ultimo_comentario_em = excluded.ultimo_comentario_em, comentarios_verificados_em = excluded.comentarios_verificados_em, aging_dias = excluded.aging_dias, faixa_aging = excluded.faixa_aging, aberta = excluded.aberta, ja_fechou = excluded.ja_fechou, reaberta = excluded.reaberta, aderente_prazo = excluded.aderente_prazo, dias_parada = excluded.dias_parada, snapshot_em = excluded.snapshot_em, updated = excluded.updated'

    var norm = []
    for (var i = 0; i < brutas.length; i++) {
      var b = brutas[i] || {}
      var idb = it(cp(b, ['id_bitrix', 'ID', 'id', 'taskId']))
      var gid = it(cp(b, ['group_id', 'GROUP_ID', 'projeto_group_id']))
      if (!idb || gid === null) {
        out.ignoradas++
        continue
      }
      var st = it(cp(b, ['status', 'STATUS']))
      if (st === null) st = 0
      var pz = ep(cp(b, ['prazo', 'DEADLINE', 'deadline']))
      var cr = ep(cp(b, ['criada_em', 'CREATED_DATE', 'createdDate']))
      var fe = ep(cp(b, ['fechada_em', 'CLOSED_DATE', 'closedDate']))
      var at = ep(cp(b, ['atividade_em', 'ACTIVITY_DATE', 'activityDate']))
      var uc = ep(cp(b, ['ultimo_comentario_em']))
      var rid = it(cp(b, ['responsavel_id', 'RESPONSIBLE_ID', 'responsibleId']))
      if (rid === null) rid = 0
      var rn = tx(cp(b, ['responsavel_nome', 'responsibleName', 'responsavel']))
      if (rid && rn && !nomes[String(rid)]) nomes[String(rid)] = rn
      var ds = tx(cp(b, ['descricao', 'DESCRIPTION', 'description']))
      var tdr = cp(b, ['tem_descricao'])
      var td = tdr !== null ? !!tdr : ds.length > 0
      var ct = it(cp(b, ['comentarios_total', 'COMMENTS_COUNT']))
      if (ct === null) ct = 0
      var ab = st !== 5
      var ag = cr !== null ? hj - diaL(cr) : null
      var fx = ''
      if (ab) {
        // IDADE VALE PARA TODA ABERTA, COM OU SEM PRAZO (corrigido 2026-11-25):
        // antes `pz === null` vinha primeiro e escondia a idade das sem prazo.
        if (ag === null || ag <= 30) fx = '0-30'
        else if (ag <= 90) fx = '31-90'
        else fx = '>90'
      }
      var ref = uc !== null ? uc : at
      var dp = ab && ref !== null ? Math.floor((agora - ref) / 86400000) : 0
      var pn = tx(cp(b, ['projeto_nome'])) || nomesP[String(gid)] || PAD[gid] || ''
      if (pn) nomesP[String(gid)] = pn
      norm.push({
        idb: idb,
        gid: gid,
        pn: pn,
        tit: tx(cp(b, ['titulo', 'TITLE', 'title'])),
        st: st,
        pz: pz,
        cr: cr,
        fe: fe,
        at: at,
        uc: uc,
        rid: rid,
        td: td,
        ct: ct,
        ab: ab,
        re: fe !== null && ab,
        ad: fe !== null && pz !== null && fe <= pz,
        ag: ag === null ? 0 : ag,
        fx: fx,
        dp: dp,
      })
      $app
        .db()
        .newQuery(tSql)
        .bind({
          id: $security.randomString(15),
          idb: idb,
          gid: gid,
          pn: pn,
          tit: norm[norm.length - 1].tit,
          st: st,
          rot: ROT[st] || '',
          pz: sql(pz),
          cr: sql(cr),
          fe: sql(fe),
          at: sql(at),
          rid: rid,
          rn: nomes[String(rid)] || '',
          td: td ? 1 : 0,
          ct: ct,
          uc: sql(uc),
          cv: sql(agora),
          ag: norm[norm.length - 1].ag,
          fx: fx,
          ab: ab ? 1 : 0,
          jf: fe !== null ? 1 : 0,
          re: fe !== null && ab ? 1 : 0,
          ad: fe !== null && pz !== null && fe <= pz ? 1 : 0,
          dp: dp,
          ss: sql(agora),
        })
        .execute()
      out.tarefas++
    }
    if (!norm.length)
      return e.json(400, {
        ok: false,
        mensagem: 'Nenhuma tarefa valida (numero e grupo sao obrigatorios).',
      })

    // ---------- snapshots ----------
    var sSql =
      'INSERT INTO bhc_snapshots (id, data, projeto_group_id, projeto_nome, abertas, wip, criadas_semana, fechadas_semana, throughput, backlog_delta, lead_time_mediano, aderencia_pct, aging_0_30, aging_31_90, aging_90_mais, sem_prazo, sem_descricao_pct, concentracao_pct, maior_responsavel, paradas_30d, reabertas, created, updated) ' +
      'VALUES ({:id}, {:dt}, {:gid}, {:pn}, {:ab}, {:wip}, {:cr7}, {:fe7}, {:th}, {:bd}, {:lt}, {:ad}, {:a30}, {:a90}, {:a900}, {:sp}, {:sd}, {:cc}, {:ma}, {:pd}, {:re}, {:ag}, {:ag}) ' +
      'ON CONFLICT(data, projeto_group_id) DO UPDATE SET abertas = excluded.abertas, wip = excluded.wip, criadas_semana = excluded.criadas_semana, fechadas_semana = excluded.fechadas_semana, throughput = excluded.throughput, backlog_delta = excluded.backlog_delta, lead_time_mediano = excluded.lead_time_mediano, aderencia_pct = excluded.aderencia_pct, aging_0_30 = excluded.aging_0_30, aging_31_90 = excluded.aging_31_90, aging_90_mais = excluded.aging_90_mais, sem_prazo = excluded.sem_prazo, sem_descricao_pct = excluded.sem_descricao_pct, concentracao_pct = excluded.concentracao_pct, maior_responsavel = excluded.maior_responsavel, paradas_30d = excluded.paradas_30d, reabertas = excluded.reabertas, updated = excluded.updated'

    var diaS = sql(diaL(agora) * 86400000 + 3 * 3600000 + 12 * 3600000)
    var gids = []
    for (var ig = 0; ig < norm.length; ig++) {
      if (gids.indexOf(norm[ig].gid) < 0) gids.push(norm[ig].gid)
    }

    var alvos = gids.slice(0)
    alvos.push(0)

    for (var ia = 0; ia < alvos.length; ia++) {
      var g = alvos[ia]
      var ab = 0,
        wip = 0,
        a30 = 0,
        a90 = 0,
        a900 = 0,
        sp = 0,
        sd = 0,
        cr7 = 0,
        fe7 = 0,
        pd = 0,
        re = 0,
        adq = 0,
        cpz = 0
      var leads = []
      var cnt = {}
      for (var k = 0; k < norm.length; k++) {
        var n = norm[k]
        if (g !== 0 && n.gid !== g) continue
        if (n.ab) {
          ab++
          if (n.st === 3) wip++
          if (n.re) re++
          // 'sem prazo' vem da COLUNA prazo, nao da faixa de idade
          if (n.pz === null) sp++
          if (n.fx === '0-30') a30++
          else if (n.fx === '31-90') a90++
          else if (n.fx === '>90') a900++
          if (!n.td) sd++
          if (n.dp >= 30) pd++
          cnt[String(n.rid)] = (cnt[String(n.rid)] || 0) + 1
        } else if (n.fe !== null) {
          if (n.cr !== null) leads.push((n.fe - n.cr) / 86400000)
          if (n.pz !== null) {
            cpz++
            if (n.ad) adq++
          }
        }
        if (n.cr !== null && agora - n.cr <= 7 * 86400000) cr7++
        if (n.fe !== null && agora - n.fe <= 7 * 86400000) fe7++
      }
      var mq = 0,
        mn = ''
      var ks = Object.keys(cnt)
      for (var kk = 0; kk < ks.length; kk++) {
        if (cnt[ks[kk]] > mq) {
          mq = cnt[ks[kk]]
          mn = nomes[ks[kk]] || 'Usuário ' + ks[kk]
        }
      }
      var lt = med(leads)
      $app
        .db()
        .newQuery(sSql)
        .bind({
          id: $security.randomString(15),
          dt: diaS,
          gid: g,
          pn: g === 0 ? 'Consolidado' : nomesP[String(g)] || PAD[g] || '',
          ab: ab,
          wip: wip,
          cr7: cr7,
          fe7: fe7,
          th: fe7,
          bd: cr7 - fe7,
          lt: lt === null ? 0 : Math.round(lt * 10) / 10,
          ad: pc(adq, cpz),
          a30: a30,
          a90: a90,
          a900: a900,
          sp: sp,
          sd: pc(sd, ab),
          cc: pc(mq, ab),
          ma: mn,
          pd: pd,
          re: re,
          ag: sql(agora),
        })
        .execute()
      out.snapshots++
    }

    // ---------- carga por responsavel ----------
    var rSql =
      'INSERT INTO bhc_responsaveis (id, bitrix_id, nome, projeto_group_id, abertas, vencidas, fechadas_30d, total, idade_mediana_abertas, created, updated) ' +
      'VALUES ({:id}, {:bid}, {:nm}, {:gid}, {:ab}, {:ve}, {:f30}, {:tt}, {:im}, {:ag}, {:ag}) ' +
      'ON CONFLICT(bitrix_id, projeto_group_id) DO UPDATE SET nome = excluded.nome, abertas = excluded.abertas, vencidas = excluded.vencidas, fechadas_30d = excluded.fechadas_30d, total = excluded.total, idade_mediana_abertas = excluded.idade_mediana_abertas, updated = excluded.updated'

    var acc = {}
    for (var ir = 0; ir < norm.length; ir++) {
      var t2 = norm[ir]
      var alv2 = [t2.gid, 0]
      for (var ib = 0; ib < alv2.length; ib++) {
        var ck = String(t2.rid) + '|' + alv2[ib]
        if (!acc[ck]) acc[ck] = { rid: t2.rid, gid: alv2[ib], ab: 0, ve: 0, f30: 0, tt: 0, id: [] }
        var rg = acc[ck]
        rg.tt++
        if (t2.ab) {
          rg.ab++
          if (t2.pz !== null && t2.pz < agora) rg.ve++
          rg.id.push(t2.ag)
        } else if (t2.fe !== null && agora - t2.fe <= 30 * 86400000) rg.f30++
      }
    }
    var krs = Object.keys(acc)
    for (var kr = 0; kr < krs.length; kr++) {
      var r2 = acc[krs[kr]]
      var md = med(r2.id)
      $app
        .db()
        .newQuery(rSql)
        .bind({
          id: $security.randomString(15),
          bid: r2.rid,
          nm: nomes[String(r2.rid)] || 'Usuário ' + r2.rid,
          gid: r2.gid,
          ab: r2.ab,
          ve: r2.ve,
          f30: r2.f30,
          tt: r2.tt,
          im: md === null ? 0 : Math.round(md),
          ag: sql(agora),
        })
        .execute()
      out.responsaveis++
    }

    // ---------- projetos ----------
    for (var ipj = 0; ipj < gids.length; ipj++) {
      var g2 = gids[ipj]
      var q = 0,
        qa = 0
      for (var iz = 0; iz < norm.length; iz++) {
        if (norm[iz].gid !== g2) continue
        q++
        if (norm[iz].ab) qa++
      }
      var nome = nomesP[String(g2)] || PAD[g2] || ''
      $app
        .db()
        .newQuery(
          'UPDATE bhc_projetos SET nome = {:n}, tarefas_total = {:t}, abertas = {:a}, ultima_sync = {:s}, updated = {:s} WHERE group_id = {:g}',
        )
        .bind({ n: nome, t: q, a: qa, s: sql(agora), g: g2 })
        .execute()
      var ex = $app
        .db()
        .newQuery('SELECT id FROM bhc_projetos WHERE group_id = {:g}')
        .bind({ g: g2 })
        .one()
      if (!ex || !ex.id) {
        $app
          .db()
          .newQuery(
            'INSERT INTO bhc_projetos (id, group_id, nome, ativo, tarefas_total, abertas, ultima_sync, created, updated) VALUES ({:id}, {:g}, {:n}, 1, {:t}, {:a}, {:s}, {:s}, {:s})',
          )
          .bind({ id: $security.randomString(15), g: g2, n: nome, t: q, a: qa, s: sql(agora) })
          .execute()
      }
      out.projetos++
    }

    // ---------- portal do Bitrix ----------
    var portal = tx(corpo.portal)
    if (portal) {
      try {
        var cf = $app.db().newQuery('SELECT id FROM bhc_config LIMIT 1').one()
        if (cf && cf.id)
          $app
            .db()
            .newQuery('UPDATE bhc_config SET bitrix_portal = {:p}, updated = {:s} WHERE id = {:id}')
            .bind({ p: portal.replace(/\/+$/, ''), s: sql(agora), id: cf.id })
            .execute()
      } catch (xc) {}
    }

    out.ok = true
    out.mensagem =
      'Importacao concluida: ' +
      out.tarefas +
      ' tarefas, ' +
      out.responsaveis +
      ' linhas de carga, ' +
      out.snapshots +
      ' snapshots.'
    // o log e informacao sobre a coleta: se ele falhar, a importacao continua valida
    try {
      log.set('status', 'ok')
      log.set('mensagem', out.mensagem)
      log.set('tarefas_lidas', out.tarefas)
      log.set('projetos', out.projetos)
      log.set('terminado_em', sql(Date.now()))
      log.set('duracao_seg', Math.round((Date.now() - agora) / 1000))
      $app.save(log)
    } catch (xl) {
      $app.logger().warn('bhc importar: log nao gravado', 'erro', String(xl))
    }
    return e.json(200, out)
  } catch (err) {
    out.ok = false
    out.mensagem = 'Falha na importacao: ' + String(err)
    $app.logger().error('bhc importar falhou', 'erro', String(err))
    try {
      log.set('status', 'erro')
      log.set('mensagem', out.mensagem)
      log.set('terminado_em', sql(Date.now()))
      $app.save(log)
    } catch (x2) {}
    return e.json(500, out)
  }
})
