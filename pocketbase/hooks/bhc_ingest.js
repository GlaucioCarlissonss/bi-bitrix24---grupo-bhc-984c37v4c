// Ingestao por lote, autenticada por token de servico.
// O webhook do Bitrix24 NAO vive neste app: a coleta e feita fora e o dado
// ja lido chega aqui. Assim a credencial total do portal nunca entra no painel.
// POST /backend/v1/bhc-ingest   header: X-Ingest-Token
// { "coletado_em": "...", "tarefas": [...], "usuarios": [...], "projetos": [...] }
//
// CORRIGIDO EM 24/11/2026 — DEFEITO MEDIDO: o snapshot era somado sobre o lote
// recebido (`norm`). Mandando UMA tarefa, o painel gravava "1 aberta, 0 fechada"
// como retrato do dia; e como o snapshot e unico por (data, projeto), o numero
// bom do dia era destruido. Agora o snapshot e sempre recalculado a partir da
// tabela bhc_tarefas INTEIRA, nao do que acabou de chegar.
// Prova da correcao: enviar 1 tarefa deve devolver exatamente os mesmos numeros
// do painel que enviar as 979.
//
// ARMADILHA DO JSVM (custou um build): o callback roda em outro pool de VM, entao
// nada declarado fora dele existe em tempo de execucao — nem top-level functions,
// nem `require` de modulo compartilhado ("Invalid module"). Tudo inline, aqui.
routerAdd('POST', '/backend/v1/bhc-ingest', (e) => {
  var esperado = $secrets.get('BHC_INGEST_TOKEN') || ''
  var recebido = ''
  try {
    recebido = e.request.header.get('X-Ingest-Token') || ''
  } catch (err) {
    recebido = ''
  }
  // falha fechada: sem segredo configurado a rota nao aceita nada
  if (!esperado) return e.json(503, { ok: false, mensagem: 'BHC_INGEST_TOKEN nao configurado.' })
  if (recebido !== esperado)
    return e.json(401, { ok: false, mensagem: 'Token de ingestao invalido.' })

  var out = {
    ok: false,
    mensagem: '',
    tarefas: 0,
    responsaveis: 0,
    snapshots: 0,
    ignoradas: 0,
    projetos: 0,
  }
  var t0 = Date.now()

  function sqlDat(ms) {
    if (ms === null || ms === undefined) return ''
    return new Date(ms).toISOString().replace('T', ' ')
  }
  function msDe(v) {
    if (v === null || v === undefined || v === '') return null
    var s = String(v)
    var t = new Date(s.replace(' ', 'T')).getTime()
    if (isNaN(t)) t = new Date(s).getTime()
    return isNaN(t) ? null : t
  }
  // America/Sao_Paulo = UTC-3 fixo (sem horario de verao desde 2019)
  function diaLocal(ms) {
    return Math.floor((ms - 3 * 3600 * 1000) / 86400000)
  }
  function epoch(v) {
    if (v === null || v === undefined || v === '') return null
    if (typeof v === 'number') return v > 1e12 ? v : v * 1000
    var s = String(v)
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
  function limpar(v) {
    if (v === null || v === undefined) return ''
    return String(v)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }
  function campo(o, nomes) {
    for (var i = 0; i < nomes.length; i++) {
      var v = o[nomes[i]]
      if (v !== undefined && v !== null && v !== '') return v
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
  var brutas = corpo.tarefas || corpo.tasks || corpo.items
  if (!Array.isArray(brutas) || !brutas.length) {
    return e.json(400, { ok: false, mensagem: 'Nenhuma tarefa recebida (campo "tarefas").' })
  }
  var agora = epoch(corpo.coletado_em) || Date.now()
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

  var nomes = {}
  var usuarios = corpo.usuarios || []
  for (var iu = 0; iu < usuarios.length; iu++) {
    var nomeU = limpar(
      usuarios[iu].nome || limpar(usuarios[iu].NAME) + ' ' + limpar(usuarios[iu].LAST_NAME),
    )
    if (usuarios[iu].id && nomeU) nomes[String(usuarios[iu].id)] = nomeU
  }
  var nomesProjeto = {}
  var projetosP = corpo.projetos || []
  for (var ipj = 0; ipj < projetosP.length; ipj++) {
    var gidP = inteiro(projetosP[ipj].group_id || projetosP[ipj].GROUP_ID)
    var nomeP = limpar(projetosP[ipj].nome || projetosP[ipj].NAME)
    if (gidP !== null && nomeP) nomesProjeto[String(gidP)] = nomeP
  }

  var logRec = new Record($app.findCollectionByNameOrId('bhc_sync_log'))
  logRec.set('iniciado_em', sqlDat(agora))
  logRec.set('gatilho', limpar(corpo.gatilho) || 'ingestao-externa')

  try {
    var norm = []
    var ignoradas = 0
    for (var i = 0; i < brutas.length; i++) {
      var b = brutas[i]
      var idB = inteiro(campo(b, ['id_bitrix', 'id', 'ID', 'taskId']))
      var gid = inteiro(campo(b, ['projeto_group_id', 'group_id', 'GROUP_ID']))
      if (!idB || gid === null) {
        ignoradas++
        continue
      }
      var st = inteiro(campo(b, ['status', 'STATUS']))
      var pz = epoch(campo(b, ['prazo', 'DEADLINE', 'deadline']))
      var cr = epoch(campo(b, ['criada_em', 'CREATED_DATE', 'createdDate']))
      var fe = epoch(campo(b, ['fechada_em', 'CLOSED_DATE', 'closedDate']))
      var at = epoch(campo(b, ['atividade_em', 'ACTIVITY_DATE', 'activityDate']))
      var uc = epoch(campo(b, ['ultimo_comentario_em', 'ultimoComentarioEm']))
      var rid = inteiro(campo(b, ['responsavel_id', 'RESPONSIBLE_ID', 'responsibleId']))
      var descr = limpar(campo(b, ['descricao', 'DESCRIPTION', 'description']))
      var nomeResp = limpar(campo(b, ['responsavel_nome', 'RESPONSIBLE_NAME', 'responsavelNome']))
      if (rid && nomeResp && !nomes[String(rid)]) nomes[String(rid)] = nomeResp
      var ct = inteiro(campo(b, ['comentarios_total', 'COMMENTS_COUNT', 'commentsCount']))

      var statusV = st === null ? 0 : st
      var aberta = statusV !== 5
      var aging = cr !== null ? hojeDia - diaLocal(cr) : null
      var faixa = ''
      if (aberta) {
        // IDADE VALE PARA TODA TAREFA ABERTA, COM OU SEM PRAZO (corrigido 2026-11-25).
        // Antes o `pz === null` vinha primeiro e jogava tarefa sem prazo em
        // 'sem_prazo' ANTES de olhar a idade: 17 abertas com mais de 90 dias
        // ficavam fora de qualquer faixa (medido: gravado 69/9/71 contra o real
        // 71/17/88 em 176 abertas). 'sem prazo' nao e idade — e ausencia de
        // prazo, e passa a ser contado a parte pela coluna prazo (ver o snapshot).
        if (aging === null || aging <= 30) faixa = '0-30'
        else if (aging <= 90) faixa = '31-90'
        else faixa = '>90'
      }
      var ref = uc !== null ? uc : at
      var parada = aberta && ref !== null ? Math.floor((agora - ref) / 86400000) : 0

      norm.push({
        id_bitrix: idB,
        gid: gid,
        gidNome:
          limpar(campo(b, ['projeto_nome', 'projetoNome'])) || nomesProjeto[String(gid)] || '',
        titulo: limpar(campo(b, ['titulo', 'TITLE', 'title'])),
        status: statusV,
        prazo: pz,
        criada: cr,
        fechada: fe,
        atividade: at,
        ultimoComentario: uc,
        respId: rid === null ? 0 : rid,
        temDescricao: descr.length > 0,
        comentarios: ct === null ? 0 : ct,
        aberta: aberta,
        reaberta: fe !== null && aberta,
        aderente: fe !== null && pz !== null && fe <= pz,
        aging: aging === null ? 0 : aging,
        faixa: faixa,
        parada: parada,
      })
    }

    if (!norm.length) {
      return e.json(400, {
        ok: false,
        mensagem: 'Nenhuma tarefa valida: cada linha precisa de id e do grupo (GROUP_ID).',
      })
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
      'removida',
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
    for (var i2 = 0; i2 < norm.length; i2++) {
      var t = norm[i2]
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
          removida: 0,
          created: sqlDat(agora),
          updated: sqlDat(agora),
        })
        .execute()
      gravadas++
    }
    out.tarefas = gravadas

    // ---- carga por responsavel (retrato atual) ----
    var sqlResp =
      'INSERT INTO bhc_responsaveis (id, bitrix_id, nome, projeto_group_id, abertas, vencidas, fechadas_30d, total, idade_mediana_abertas, created, updated) ' +
      'VALUES ({:id}, {:bid}, {:nome}, {:gid}, {:abertas}, {:vencidas}, {:f30}, {:total}, {:idade}, {:agora}, {:agora}) ' +
      'ON CONFLICT(bitrix_id, projeto_group_id) DO UPDATE SET nome = excluded.nome, abertas = excluded.abertas, vencidas = excluded.vencidas, fechadas_30d = excluded.fechadas_30d, total = excluded.total, idade_mediana_abertas = excluded.idade_mediana_abertas, updated = excluded.updated'

    var acum = {}
    for (var ir = 0; ir < norm.length; ir++) {
      var tr = norm[ir]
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
          bid: r2.rid,
          nome: nomes[String(r2.rid)] || 'Usuario ' + r2.rid,
          gid: r2.gid,
          abertas: r2.abertas,
          vencidas: r2.vencidas,
          f30: r2.f30,
          total: r2.total,
          idade: md === null ? 0 : Math.round(md),
          agora: sqlDat(agora),
        })
        .execute()
      out.responsaveis++
    }

    // ---- projetos ----
    var colProjetos = $app.findCollectionByNameOrId('bhc_projetos')
    var gids = {}
    for (var ig = 0; ig < norm.length; ig++) gids[String(norm[ig].gid)] = true
    var listaGids = Object.keys(gids)

    for (var ip = 0; ip < listaGids.length; ip++) {
      var gid2 = inteiro(listaGids[ip])
      var qtd = 0
      var ab = 0
      for (var iz = 0; iz < norm.length; iz++) {
        if (norm[iz].gid !== gid2) continue
        qtd++
        if (norm[iz].aberta) ab++
      }
      var reg = null
      try {
        var achados = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, {
          g: gid2,
        })
        if (achados.length > 0) reg = achados[0]
      } catch (err) {
        reg = null
      }
      if (!reg) {
        reg = new Record(colProjetos)
        reg.set('group_id', gid2)
        reg.set('ativo', true)
      }
      var nomeProj = nomesProjeto[String(gid2)]
      if (nomeProj) reg.set('nome', nomeProj)
      reg.set('tarefas_total', qtd)
      reg.set('abertas', ab)
      reg.set('ultima_sync', sqlDat(agora))
      $app.save(reg)
      out.projetos++
    }

    // ============================================================
    // RETRATO DO DIA — recalculado da TABELA INTEIRA, nunca do lote.
    // Aqui esta a correcao: antes este bloco iterava sobre `norm`.
    // ============================================================
    var todas = []
    var pagina = 0
    var passo = 500
    for (;;) {
      var lote = $app.findRecordsByFilter('bhc_tarefas', '', 'id', passo, pagina * passo)
      if (!lote.length) break
      for (var il = 0; il < lote.length; il++) {
        var lr = lote[il]
        if (lr.getBool('removida') === true) continue
        var lSt = lr.getInt('status')
        var lPz = msDe(lr.getString('prazo'))
        var lCr = msDe(lr.getString('criada_em'))
        var lFe = msDe(lr.getString('fechada_em'))
        var lAt = msDe(lr.getString('atividade_em'))
        var lUc = msDe(lr.getString('ultimo_comentario_em'))
        var lAberta = lSt !== 5
        var lAging = lCr !== null ? hojeDia - diaLocal(lCr) : 0
        var lFaixa = ''
        if (lAberta) {
          // mesma regra da ingestao: idade vale para toda aberta, com ou sem prazo
          if (lAging <= 30) lFaixa = '0-30'
          else if (lAging <= 90) lFaixa = '31-90'
          else lFaixa = '>90'
        }
        var lRef = lUc !== null ? lUc : lAt
        todas.push({
          gid: lr.getInt('projeto_group_id'),
          status: lSt,
          prazo: lPz,
          criada: lCr,
          fechada: lFe,
          respId: lr.getInt('responsavel_id'),
          respNome: lr.getString('responsavel_nome'),
          temDescricao: lr.getBool('tem_descricao'),
          aberta: lAberta,
          reaberta: lFe !== null && lAberta,
          aderente: lFe !== null && lPz !== null && lFe <= lPz,
          aging: lAging,
          faixa: lFaixa,
          parada: lAberta && lRef !== null ? Math.floor((agora - lRef) / 86400000) : 0,
        })
      }
      if (lote.length < passo) break
      pagina++
      if (pagina > 40) break
    }

    var gidsTab = {}
    for (var it = 0; it < todas.length; it++) gidsTab[String(todas[it].gid)] = true
    var listaTab = Object.keys(gidsTab)

    var sqlSnap =
      'INSERT INTO bhc_snapshots (id, data, projeto_group_id, projeto_nome, abertas, wip, criadas_semana, fechadas_semana, throughput, backlog_delta, lead_time_mediano, aderencia_pct, aging_0_30, aging_31_90, aging_90_mais, sem_prazo, sem_descricao_pct, concentracao_pct, maior_responsavel, paradas_30d, reabertas, created, updated) ' +
      'VALUES ({:id}, {:data}, {:gid}, {:nome}, {:abertas}, {:wip}, {:cs}, {:fs}, {:th}, {:bd}, {:lead}, {:ader}, {:a30}, {:a90}, {:a900}, {:sp}, {:sd}, {:co}, {:maior}, {:par}, {:reab}, {:agora}, {:agora}) ' +
      'ON CONFLICT(data, projeto_group_id) DO UPDATE SET abertas = excluded.abertas, wip = excluded.wip, criadas_semana = excluded.criadas_semana, fechadas_semana = excluded.fechadas_semana, throughput = excluded.throughput, backlog_delta = excluded.backlog_delta, lead_time_mediano = excluded.lead_time_mediano, aderencia_pct = excluded.aderencia_pct, aging_0_30 = excluded.aging_0_30, aging_31_90 = excluded.aging_31_90, aging_90_mais = excluded.aging_90_mais, sem_prazo = excluded.sem_prazo, sem_descricao_pct = excluded.sem_descricao_pct, concentracao_pct = excluded.concentracao_pct, maior_responsavel = excluded.maior_responsavel, paradas_30d = excluded.paradas_30d, reabertas = excluded.reabertas, updated = excluded.updated'

    var diaSem = sqlDat(diaLocal(agora) * 86400000 + 3 * 3600 * 1000 + 12 * 3600 * 1000)

    function gravarSnapshot(gid, nome) {
      var abertas = 0,
        wip = 0,
        a30 = 0,
        a90 = 0,
        a900 = 0,
        sp = 0,
        semDesc = 0
      var cs = 0,
        fs = 0,
        paradas = 0,
        reab = 0
      var leads = []
      var ader = 0,
        cPrazo = 0
      var porResp = {}
      for (var w = 0; w < todas.length; w++) {
        var s = todas[w]
        if (gid !== 0 && s.gid !== gid) continue
        if (s.aberta) {
          abertas++
          if (s.status === 2 || s.status === 3 || s.status === 4) wip++
          if (s.reaberta) reab++
          // 'sem prazo' vem da COLUNA prazo, nunca da faixa de idade: a faixa
          // agora cobre toda tarefa aberta, entao somar as tres = abertas.
          if (s.prazo === null) sp++
          if (s.faixa === '0-30') a30++
          else if (s.faixa === '31-90') a90++
          else if (s.faixa === '>90') a900++
          if (!s.temDescricao) semDesc++
          if (s.parada > 30) paradas++
          porResp[String(s.respId)] = (porResp[String(s.respId)] || 0) + 1
        } else if (s.fechada !== null) {
          if (s.criada !== null && s.fechada >= s.criada)
            leads.push((s.fechada - s.criada) / 86400000)
          if (s.prazo !== null) {
            cPrazo++
            if (s.aderente) ader++
          }
        }
        if (s.criada !== null && agora - s.criada <= 7 * 86400000) cs++
        if (s.fechada !== null && agora - s.fechada <= 7 * 86400000) fs++
      }
      var ks = Object.keys(porResp)
      var mQtd = 0
      var mId = null
      for (var kk = 0; kk < ks.length; kk++) {
        if (porResp[ks[kk]] > mQtd) {
          mQtd = porResp[ks[kk]]
          mId = ks[kk]
        }
      }
      var mNome = ''
      if (mId !== null) {
        for (var n = 0; n < todas.length; n++) {
          if (String(todas[n].respId) === String(mId) && todas[n].respNome) {
            mNome = todas[n].respNome
            break
          }
        }
        if (!mNome) mNome = 'Usuário ' + mId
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
          cs: cs,
          fs: fs,
          th: fs,
          bd: cs - fs,
          lead: lead === null ? 0 : Math.round(lead * 10) / 10,
          ader: pct(ader, cPrazo),
          a30: a30,
          a90: a90,
          a900: a900,
          sp: sp,
          sd: pct(semDesc, abertas),
          co: pct(mQtd, abertas),
          maior: mNome,
          par: paradas,
          reab: reab,
          agora: sqlDat(agora),
        })
        .execute()
      out.snapshots++
    }

    for (var ig2 = 0; ig2 < listaTab.length; ig2++) {
      gravarSnapshot(inteiro(listaTab[ig2]), nomesProjeto[listaTab[ig2]] || '')
    }
    gravarSnapshot(0, 'Consolidado')

    out.ok = true
    out.mensagem =
      'Ingestao concluida: ' +
      gravadas +
      ' tarefas, ' +
      out.responsaveis +
      ' linhas de carga, ' +
      out.snapshots +
      ' snapshots (da tabela: ' +
      todas.length +
      ' tarefas).'
    out.ignoradas = ignoradas
    out.duracao_seg = Math.round((Date.now() - t0) / 1000)
    logRec.set('status', 'ok')
    logRec.set('mensagem', out.mensagem)
    logRec.set('tarefas_lidas', gravadas)
    logRec.set('projetos', out.projetos)
    logRec.set('terminado_em', sqlDat(Date.now()))
    logRec.set('duracao_seg', out.duracao_seg)
    try {
      $app.save(logRec)
    } catch (err) {}
    return e.json(200, out)
  } catch (err) {
    out.mensagem = 'Falha na ingestao: ' + String(err)
    $app.logger().error('bhc ingest falhou', 'erro', String(err))
    try {
      logRec.set('status', 'erro')
      logRec.set('mensagem', out.mensagem)
      logRec.set('terminado_em', sqlDat(Date.now()))
      $app.save(logRec)
    } catch (err2) {}
    return e.json(200, out)
  }
})
