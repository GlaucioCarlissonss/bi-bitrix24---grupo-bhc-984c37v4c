// Ingestao de dados do Bitrix24 empurrados por um cliente autorizado (DONA).
// O webhook do Bitrix NAO vive neste app: aqui so entra o dado ja lido la.
// Autenticacao: header X-Ingest-Token conferido contra o segredo BHC_INGEST_TOKEN.
// As metricas (aging, faixa, aderencia, dias parada, aberta/reaberta) sao
// DERIVADAS AQUI, para que todo cliente que empurrar dado produza o mesmo numero.
routerAdd('POST', '/backend/v1/bhc-ingest', (e) => {
  var esperado = $secrets.get('BHC_INGEST_TOKEN') || ''
  var recebido = ''
  try {
    recebido = e.request.header.get('X-Ingest-Token') || ''
  } catch (err) {
    recebido = ''
  }
  // falha fechada: sem segredo configurado, a rota nao aceita nada
  if (!esperado)
    return e.json(503, { ok: false, mensagem: 'BHC_INGEST_TOKEN nao configurado no backend.' })
  if (recebido !== esperado)
    return e.json(401, { ok: false, mensagem: 'Token de ingestao invalido.' })

  var out = { ok: false, mensagem: '', tarefas: 0, responsaveis: 0, snapshots: 0, projetos: 0 }

  function sqlDat(ms) {
    if (ms === null || ms === undefined) return ''
    return new Date(ms).toISOString().replace('T', ' ')
  }
  // America/Sao_Paulo = UTC-3 fixo desde 2019 (sem horario de verao).
  function diaLocal(ms) {
    return Math.floor((ms - 3 * 3600 * 1000) / 86400000)
  }
  function epoch(v) {
    if (v === null || v === undefined || v === '') return null
    if (typeof v === 'number') return v > 1e12 ? v : v * 1000
    var s = String(v)
    // Bitrix manda "2026-11-24T22:48:00+03:00" e tambem "24.11.2026 22:48:00"
    var t = new Date(s).getTime()
    if (isNaN(t)) {
      var m = s.match(/^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/)
      if (m)
        t = new Date(
          m[3] +
            '-' +
            m[2] +
            '-' +
            m[1] +
            'T' +
            m[4] +
            ':' +
            m[5] +
            ':' +
            (m[6] || '00') +
            '-03:00',
        ).getTime()
    }
    return isNaN(t) ? null : t
  }
  function inteiro(v) {
    if (v === null || v === undefined || v === '') return null
    var n = parseInt(String(v), 10)
    return isNaN(n) ? null : n
  }
  function texto(v) {
    if (v === null || v === undefined) return ''
    return String(v)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }
  function campo(o, nomes) {
    for (var i = 0; i < nomes.length; i++) {
      if (o[nomes[i]] !== undefined && o[nomes[i]] !== null && o[nomes[i]] !== '')
        return o[nomes[i]]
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
    return total ? Math.round((parte / total) * 1000) / 10 : 0
  }

  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (err) {
    return e.json(400, { ok: false, mensagem: 'Corpo invalido: esperado JSON.' })
  }
  var brutas = corpo.tarefas
  if (!brutas || !brutas.length)
    return e.json(400, { ok: false, mensagem: 'Nenhuma tarefa no corpo (campo "tarefas").' })

  var agora = epoch(corpo.coleta_em) || Date.now()
  var hojeDia = diaLocal(agora)
  var ROTULO = {
    1: 'Nova',
    2: 'Pendente',
    3: 'Em andamento',
    4: 'Quase concluída',
    5: 'Concluída',
    6: 'Adiada',
    7: 'Recusada',
  }

  // nomes: do proprio payload (usuarios) e das tarefas
  var nomes = {}
  var usuarios = corpo.usuarios || []
  for (var iu = 0; iu < usuarios.length; iu++) {
    var nu = texto(
      usuarios[iu].nome || texto(usuarios[iu].NAME) + ' ' + texto(usuarios[iu].LAST_NAME),
    )
    if (usuarios[iu].id && nu) nomes[String(usuarios[iu].id)] = nu
  }

  var projetosInfo = corpo.projetos || []
  var nomesProjeto = {}
  for (var ipj = 0; ipj < projetosInfo.length; ipj++) {
    nomesProjeto[String(projetosInfo[ipj].group_id)] = texto(projetosInfo[ipj].nome)
  }

  var logRec = new Record($app.findCollectionByNameOrId('bhc_sync_log'))
  logRec.set('iniciado_em', sqlDat(agora))
  logRec.set('gatilho', texto(corpo.gatilho) || 'ingestao-externa')

  try {
    // ---------- normaliza e deriva ----------
    var normalizadas = []
    for (var i = 0; i < brutas.length; i++) {
      var b = brutas[i]
      var idB = inteiro(campo(b, ['id_bitrix', 'ID', 'id', 'taskId']))
      if (!idB) continue
      var gid = inteiro(campo(b, ['group_id', 'GROUP_ID', 'projeto_group_id']))
      var st = inteiro(campo(b, ['status', 'STATUS']))
      if (st === null) st = 0
      var pz = epoch(campo(b, ['prazo', 'DEADLINE', 'deadline']))
      var cr = epoch(campo(b, ['criada_em', 'CREATED_DATE', 'createdDate']))
      var fe = epoch(campo(b, ['fechada_em', 'CLOSED_DATE', 'closedDate']))
      var at = epoch(campo(b, ['atividade_em', 'ACTIVITY_DATE', 'activityDate']))
      var uc = epoch(campo(b, ['ultimo_comentario_em', 'ultimoComentarioEm']))
      var rid = inteiro(campo(b, ['responsavel_id', 'RESPONSIBLE_ID', 'responsibleId']))
      var descr = texto(campo(b, ['descricao', 'DESCRIPTION', 'description']))
      var nomeResp = texto(campo(b, ['responsavel_nome', 'responsavelNome']))
      if (rid && nomeResp && !nomes[String(rid)]) nomes[String(rid)] = nomeResp
      var ct = inteiro(campo(b, ['comentarios_total', 'COMMENTS_COUNT', 'commentsCount']))

      var aberta = st !== 5
      var reaberta = fe !== null && aberta
      // aging: dias LOCAIS desde a criacao (nunca date[:10] cru)
      var aging = cr !== null ? hojeDia - diaLocal(cr) : null
      var faixa = ''
      if (aberta) {
        if (pz === null)
          faixa = 'sem_prazo' // 27 no grupo 331: fila sem prazo nao some
        else if (aging === null || aging <= 30) faixa = '0-30'
        else if (aging <= 90) faixa = '31-90'
        else faixa = '>90'
      }
      // dias parada: do ultimo comentario; sem comentario, da ultima atividade
      var ref = uc !== null ? uc : at
      var parada = aberta && ref !== null ? Math.floor((agora - ref) / 86400000) : 0

      normalizadas.push({
        id_bitrix: idB,
        gid: gid === null ? 0 : gid,
        gidNome:
          texto(campo(b, ['projeto_nome', 'projetoNome'])) || nomesProjeto[String(gid)] || '',
        titulo: texto(campo(b, ['titulo', 'TITLE', 'title'])),
        status: st,
        prazo: pz,
        criada: cr,
        fechada: fe,
        atividade: at,
        ultimoComentario: uc,
        respId: rid === null ? 0 : rid,
        temDescricao: descr.length > 0,
        comentarios: ct === null ? 0 : ct,
        aberta: aberta,
        reaberta: reaberta,
        aderente: fe !== null && pz !== null && fe <= pz,
        aging: aging === null ? 0 : aging,
        faixa: faixa,
        parada: parada,
      })
    }

    // ---------- upsert de tarefas ----------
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
      ')' +
      ' ON CONFLICT(id_bitrix) DO UPDATE SET ' +
      sets.join(', ')

    var gravadas = 0
    for (var i2 = 0; i2 < normalizadas.length; i2++) {
      var t = normalizadas[i2]
      $app
        .db()
        .newQuery(sqlUpsert)
        .bind({
          id: $security.randomString(15),
          id_bitrix: t.id_bitrix,
          projeto_group_id: t.gid,
          projeto_nome: t.gidNome,
          titulo: t.titulo,
          status: t.status,
          status_rotulo: ROTULO[t.status] || '',
          prazo: sqlDat(t.prazo),
          criada_em: sqlDat(t.criada),
          fechada_em: sqlDat(t.fechada),
          atividade_em: sqlDat(t.atividade),
          responsavel_id: t.respId,
          responsavel_nome: nomes[String(t.respId)] || '',
          tem_descricao: t.temDescricao ? 1 : 0,
          comentarios_total: t.comentarios,
          ultimo_comentario_em: sqlDat(t.ultimoComentario),
          comentarios_verificados_em: sqlDat(agora),
          aging_dias: t.aging,
          faixa_aging: t.faixa,
          aberta: t.aberta ? 1 : 0,
          ja_fechou: t.fechada !== null ? 1 : 0,
          reaberta: t.reaberta ? 1 : 0,
          aderente_prazo: t.aderente ? 1 : 0,
          dias_parada: t.parada,
          snapshot_em: sqlDat(agora),
          created: sqlDat(agora),
          updated: sqlDat(agora),
        })
        .execute()
      gravadas++
    }
    out.tarefas = gravadas

    // ---------- snapshots: por projeto + consolidado (gid 0) ----------
    var grupos = {}
    for (var ig = 0; ig < normalizadas.length; ig++) {
      grupos[String(normalizadas[ig].gid)] = true
    }
    var listaGrupos = Object.keys(grupos)

    var sqlSnap =
      'INSERT INTO bhc_snapshots (id, data, projeto_group_id, projeto_nome, abertas, wip, criadas_semana, fechadas_semana, throughput, backlog_delta, lead_time_mediano, aderencia_pct, aging_0_30, aging_31_90, aging_90_mais, sem_prazo, sem_descricao_pct, concentracao_pct, maior_responsavel, paradas_30d, reabertas, created, updated) ' +
      'VALUES ({:id}, {:data}, {:gid}, {:nome}, {:abertas}, {:wip}, {:criadas_semana}, {:fechadas_semana}, {:throughput}, {:backlog_delta}, {:lead}, {:aderencia}, {:a30}, {:a90}, {:a900}, {:semprazo}, {:semdesc}, {:conc}, {:maior}, {:paradas}, {:reabertas}, {:agora}, {:agora}) ' +
      'ON CONFLICT(data, projeto_group_id) DO UPDATE SET abertas = excluded.abertas, wip = excluded.wip, criadas_semana = excluded.criadas_semana, fechadas_semana = excluded.fechadas_semana, throughput = excluded.throughput, backlog_delta = excluded.backlog_delta, lead_time_mediano = excluded.lead_time_mediano, aderencia_pct = excluded.aderencia_pct, aging_0_30 = excluded.aging_0_30, aging_31_90 = excluded.aging_31_90, aging_90_mais = excluded.aging_90_mais, sem_prazo = excluded.sem_prazo, sem_descricao_pct = excluded.sem_descricao_pct, concentracao_pct = excluded.concentracao_pct, maior_responsavel = excluded.maior_responsavel, paradas_30d = excluded.paradas_30d, reabertas = excluded.reabertas, updated = excluded.updated'

    var diaSem = sqlDat(diaLocal(agora) * 86400000 + 3 * 3600 * 1000 + 12 * 3600 * 1000)

    function gravarSnapshot(gid, nome) {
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
      for (var w = 0; w < normalizadas.length; w++) {
        var s = normalizadas[w]
        if (gid !== 0 && s.gid !== gid) continue
        if (s.aberta) {
          abertas++
          if (s.status === 2 || s.status === 3 || s.status === 4) wip++
          if (s.reaberta) reab++
          if (s.faixa === 'sem_prazo') semPrazo++
          else if (s.faixa === '0-30') a30++
          else if (s.faixa === '31-90') a90++
          else a900++
          if (!s.temDescricao) semDesc++
          if (s.parada > 30) paradas++
          porResp[String(s.respId)] = (porResp[String(s.respId)] || 0) + 1
        } else if (s.fechada !== null) {
          if (s.criada !== null) leads.push((s.fechada - s.criada) / 86400000)
          if (s.prazo !== null) {
            cPrazo++
            if (s.aderente) ader++
          }
        }
        if (s.criada !== null && agora - s.criada <= 7 * 86400000) crSem++
        if (s.fechada !== null && agora - s.fechada <= 7 * 86400000) feSem++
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
      $app
        .db()
        .newQuery(sqlSnap)
        .bind({
          id: $security.randomString(15),
          data: diaSem,
          gid: gid,
          nome: nome,
          abertas: abertas,
          wip: wip,
          criadas_semana: crSem,
          fechadas_semana: feSem,
          throughput: feSem,
          backlog_delta: crSem - feSem,
          lead: lead === null ? 0 : Math.round(lead * 10) / 10,
          aderencia: pct(ader, cPrazo),
          a30: a30,
          a90: a90,
          a900: a900,
          semprazo: semPrazo,
          semdesc: pct(semDesc, abertas),
          conc: pct(mQtd, abertas),
          maior: mNome,
          paradas: paradas,
          reabertas: reab,
          agora: sqlDat(agora),
        })
        .execute()
      out.snapshots++
    }

    for (var ig2 = 0; ig2 < listaGrupos.length; ig2++) {
      var g = listaGrupos[ig2]
      gravarSnapshot(inteiro(g), nomesProjeto[g] || '')
    }
    gravarSnapshot(0, 'Consolidado')

    // ---------- responsaveis ----------
    var sqlResp =
      'INSERT INTO bhc_responsaveis (id, bitrix_id, nome, projeto_group_id, abertas, vencidas, fechadas_30d, total, idade_mediana_abertas, created, updated) ' +
      'VALUES ({:id}, {:bitrix_id}, {:nome}, {:gid}, {:abertas}, {:vencidas}, {:fechadas30}, {:total}, {:idade}, {:agora}, {:agora}) ' +
      'ON CONFLICT(bitrix_id, projeto_group_id) DO UPDATE SET nome = excluded.nome, abertas = excluded.abertas, vencidas = excluded.vencidas, fechadas_30d = excluded.fechadas_30d, total = excluded.total, idade_mediana_abertas = excluded.idade_mediana_abertas, updated = excluded.updated'

    var acum = {}
    for (var ir = 0; ir < normalizadas.length; ir++) {
      var tr = normalizadas[ir]
      var alvos = [tr.gid, 0]
      for (var ia = 0; ia < alvos.length; ia++) {
        var ch = String(tr.respId) + '|' + alvos[ia]
        if (!acum[ch])
          acum[ch] = {
            rid: tr.respId,
            gid: alvos[ia],
            abertas: 0,
            vencidas: 0,
            f30: 0,
            total: 0,
            idades: [],
          }
        var rg = acum[ch]
        rg.total++
        if (tr.aberta) {
          rg.abertas++
          if (tr.prazo !== null && tr.prazo < agora) rg.vencidas++
          rg.idades.push(tr.aging)
        } else if (tr.fechada !== null && agora - tr.fechada <= 30 * 86400000) rg.f30++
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
          bitrix_id: r2.rid,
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
      out.responsaveis++
    }

    // ---------- contadores dos projetos ----------
    var colProjetos = $app.findCollectionByNameOrId('bhc_projetos')
    for (var ip = 0; ip < listaGrupos.length; ip++) {
      var gid2 = inteiro(listaGrupos[ip])
      var qtd = 0
      var ab = 0
      for (var iz = 0; iz < normalizadas.length; iz++) {
        if (normalizadas[iz].gid !== gid2) continue
        qtd++
        if (normalizadas[iz].aberta) ab++
      }
      var nomeP = nomesProjeto[String(gid2)] || ''
      var existentes = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, {
        g: gid2,
      })
      var rec
      if (existentes.length > 0) {
        rec = existentes[0]
      } else {
        rec = new Record(colProjetos)
        rec.set('group_id', gid2)
        rec.set('ativo', true)
      }
      rec.set('nome', nomeP || rec.getString('nome'))
      rec.set('tarefas_total', qtd)
      rec.set('abertas', ab)
      rec.set('ultima_sync', sqlDat(agora))
      $app.save(rec)
      out.projetos++
    }

    out.ok = true
    out.mensagem =
      'Ingestao concluida: ' +
      out.tarefas +
      ' tarefas, ' +
      out.responsaveis +
      ' linhas de carga, ' +
      out.snapshots +
      ' snapshots.'
    logRec.set('status', 'ok')
    logRec.set('mensagem', out.mensagem)
    logRec.set('tarefas_lidas', out.tarefas)
    logRec.set('projetos', out.projetos)
    logRec.set('terminado_em', sqlDat(Date.now()))
    logRec.set('duracao_seg', Math.round((Date.now() - agora) / 1000))
    $app.save(logRec)
  } catch (err) {
    out.ok = false
    out.mensagem = 'Falha na ingestao: ' + String(err)
    $app.logger().error('bhc ingest falhou', 'erro', String(err))
    try {
      logRec.set('status', 'erro')
      logRec.set('mensagem', out.mensagem)
      logRec.set('terminado_em', sqlDat(Date.now()))
      $app.save(logRec)
    } catch (err2) {}
  }
  return e.json(200, out)
})
