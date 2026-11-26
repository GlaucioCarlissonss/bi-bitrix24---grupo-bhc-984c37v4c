// INGESTÃO EM LOTES — todas as tarefas do portal, sem estourar.
//
// POR QUE MUDOU (25/11/2026, tarefa da DONA): o portal tem ~3.585 tarefas
// abertas em 57 grupos (~13.450 no total). Mandar tudo numa chamada estoura
// (medido: 983 linhas já davam 500 por timeout). E o custo escondido era pior:
// a versão anterior recalculava o retrato do dia lendo a TABELA INTEIRA a cada
// chamada — 135 lotes × 13.450 linhas = 1,8 milhão de linhas por sincronização.
//
// Então a ingestão tem DOIS MODOS:
//   modo "lote"    → grava só as tarefas do lote (até 300). Barato, idempotente.
//   modo "fechar"  → não recebe tarefa: recalcula projetos, carga e o retrato do
//                    dia UMA vez, em SQL (GROUP BY), fecha o log e limpa o cache
//                    da TV.
// O N8N manda quantos lotes quiser e, no fim, UM "fechar". Se esquecer o
// fechar, o dado das tarefas continua correto; o que fica velho é o retrato do
// dia — e a rotina diária corrige.
//
// GRUPO 0 = "SEM PROJETO": tarefa do Bitrix sem GROUP_ID (228 abertas medidas).
// Antes essas linhas eram DESCARTADAS, e 228 tarefas abertas não apareciam em
// lugar nenhum. Agora entram no grupo 0, que aparece na seleção de painel como
// "Sem projeto" e pode ter o seu próprio slide.
// No retrato do dia o grupo 0 grava em projeto_group_id = -1, porque 0 naquela
// tabela significa o CONSOLIDADO desde a primeira versão — trocar isso agora
// quebraria os gráficos que já existem.
//
// A credencial do Bitrix continua não entrando aqui: quem lê o portal é o N8N.
routerAdd('POST', '/backend/v1/bhc-ingest', (e) => {
  var esperado = ($secrets.get('BHC_INGEST_TOKEN') || '').trim()
  var recebido = ''
  try {
    recebido = e.request.header.get('X-Ingest-Token') || ''
  } catch (err) {
    recebido = ''
  }
  // falha fechada: sem segredo configurado a rota não aceita nada
  if (!esperado) return e.json(503, { ok: false, mensagem: 'BHC_INGEST_TOKEN não configurado.' })
  if (recebido !== esperado)
    return e.json(401, { ok: false, mensagem: 'Token de ingestão inválido.' })

  // ---------- utilidades (inline) ----------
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
  function diaLocal(ms) {
    return Math.floor((ms - 3 * 3600 * 1000) / 86400000)
  }
  function epoch(v) {
    if (v === null || v === undefined || v === '') return null
    if (typeof v === 'number') return v > 1e12 ? v : v * 1000
    var s = String(v).trim()
    if (/^\d+$/.test(s)) {
      var nn = parseInt(s, 10)
      return nn > 1e12 ? nn : nn * 1000
    }
    var t = new Date(s).getTime()
    if (isNaN(t)) {
      var m = s.match(/^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/)
      if (m) {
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
  function n0(v) {
    var x = parseInt(String(v === null || v === undefined ? 0 : v), 10)
    return isNaN(x) ? 0 : x
  }
  function pct(parte, total) {
    return total ? Math.round((parte / total) * 1000) / 10 : 0
  }

  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (err) {
    return e.json(400, { ok: false, mensagem: 'Corpo inválido: esperado JSON.' })
  }

  var agora = epoch(corpo.coletado_em) || Date.now()
  var hojeDia = diaLocal(agora)
  var modo = String(corpo.modo || '').toLowerCase()
  if (modo !== 'lote' && modo !== 'fechar') {
    // sem modo explícito: lote grande é lote, pequeno fecha sozinho
    // (compatibilidade com o N8N que já existe e com o envio pela tela)
    var temTarefas = corpo.tarefas || corpo.tasks || corpo.items
    modo = temTarefas && temTarefas.length > 200 ? 'lote' : 'fechar'
  }

  var out = {
    ok: false,
    modo: modo,
    mensagem: '',
    tarefas: 0,
    ignoradas: 0,
    responsaveis: 0,
    snapshots: 0,
    projetos: 0,
    recebidas: 0,
  }

  // =====================================================================
  // MODO LOTE — só as tarefas, sem recálculo
  // =====================================================================
  if (modo === 'lote') {
    var brutasL = corpo.tarefas || corpo.tasks || corpo.items
    if (!Array.isArray(brutasL) || !brutasL.length) {
      return e.json(400, { ok: false, mensagem: 'Nenhuma tarefa no lote (campo "tarefas").' })
    }
    if (brutasL.length > 300) {
      return e.json(400, {
        ok: false,
        mensagem:
          'Lote grande demais (' +
          brutasL.length +
          '). Mande até 300 tarefas por chamada; acima disso a requisição estoura.',
      })
    }
    out.recebidas = brutasL.length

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
      ') ON CONFLICT(id_bitrix) DO UPDATE SET ' +
      sets.join(', ')

    try {
      for (var i = 0; i < brutasL.length; i++) {
        var b = brutasL[i]
        var idB = inteiro(campo(b, ['id_bitrix', 'id', 'ID', 'taskId']))
        // GRUPO 0 É VÁLIDO: tarefa sem projeto entra como "Sem projeto"
        var gidBruto = campo(b, ['projeto_group_id', 'group_id', 'GROUP_ID'])
        var gid = gidBruto === null ? 0 : inteiro(gidBruto)
        if (gid === null) gid = 0
        if (!idB) {
          out.ignoradas++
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
          // IDADE VALE PARA TODA ABERTA, COM OU SEM PRAZO (corrigido 2026-11-25)
          if (aging === null || aging <= 30) faixa = '0-30'
          else if (aging <= 90) faixa = '31-90'
          else faixa = '>90'
        }
        var ref = uc !== null ? uc : at
        var parada = aberta && ref !== null ? Math.floor((agora - ref) / 86400000) : 0

        var nomeProj =
          limpar(campo(b, ['projeto_nome', 'projetoNome'])) ||
          nomesProjeto[String(gid)] ||
          (gid === 0 ? 'Sem projeto' : '')

        $app
          .db()
          .newQuery(sqlUpsert)
          .bind({
            id: $security.randomString(15),
            id_bitrix: idB,
            projeto_group_id: gid,
            projeto_nome: nomeProj,
            titulo: limpar(campo(b, ['titulo', 'TITLE', 'title'])),
            status: statusV,
            status_rotulo: ROTULO[statusV] || '',
            prazo: sqlDat(pz),
            criada_em: sqlDat(cr),
            fechada_em: sqlDat(fe),
            atividade_em: sqlDat(at),
            responsavel_id: rid === null ? 0 : rid,
            responsavel_nome: nomes[String(rid)] || nomeResp || '',
            tem_descricao: descr.length > 0 ? 1 : 0,
            comentarios_total: ct === null ? 0 : ct,
            ultimo_comentario_em: sqlDat(uc),
            comentarios_verificados_em: sqlDat(agora),
            aging_dias: aging === null ? 0 : aging,
            faixa_aging: faixa,
            aberta: aberta ? 1 : 0,
            ja_fechou: fe !== null ? 1 : 0,
            reaberta: fe !== null && aberta ? 1 : 0,
            aderente_prazo: fe !== null && pz !== null && fe <= pz ? 1 : 0,
            dias_parada: parada,
            snapshot_em: sqlDat(agora),
            removida: 0,
            created: sqlDat(agora),
            updated: sqlDat(agora),
          })
          .execute()
        out.tarefas++
      }

      // nomes de projeto que chegaram no lote: o N8N manda o dicionário no
      // primeiro lote, e a TV precisa do nome no slide seguinte
      var chavesP = Object.keys(nomesProjeto)
      for (var ikp = 0; ikp < chavesP.length; ikp++) {
        try {
          var gP = parseInt(chavesP[ikp], 10)
          var achP = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, {
            g: gP,
          })
          if (achP.length) {
            if (achP[0].getString('nome') !== nomesProjeto[chavesP[ikp]]) {
              achP[0].set('nome', nomesProjeto[chavesP[ikp]])
              $app.save(achP[0])
            }
          } else {
            var novoP = new Record($app.findCollectionByNameOrId('bhc_projetos'))
            novoP.set('group_id', gP)
            novoP.set('nome', nomesProjeto[chavesP[ikp]])
            novoP.set('ativo', true)
            novoP.set('tarefas_total', 0)
            novoP.set('abertas', 0)
            novoP.set('ultima_sync', sqlDat(agora))
            $app.save(novoP)
            out.projetos++
          }
        } catch (errNP) {
          $app.logger().warn('bhc ingest lote: projeto', 'erro', String(errNP))
        }
      }

      out.ok = true
      out.mensagem =
        'Lote aplicado: ' +
        out.tarefas +
        ' tarefas' +
        (out.ignoradas ? ', ' + out.ignoradas + ' sem número' : '')
      return e.json(200, out)
    } catch (errL) {
      $app.logger().error('bhc ingest lote falhou', 'erro', String(errL))
      out.mensagem = 'Falha no lote: ' + String(errL)
      return e.json(500, out)
    }
  }

  // =====================================================================
  // MODO FECHAR — projetos, carga e retrato do dia, em SQL
  // =====================================================================
  var logRec = new Record($app.findCollectionByNameOrId('bhc_sync_log'))
  logRec.set('iniciado_em', sqlDat(agora))
  logRec.set('gatilho', limpar(corpo.gatilho) || 'carga-completa')

  try {
    // ---------- 1) projetos (contadores atuais) ----------
    try {
      var prs = $app
        .db()
        .newQuery(
          "SELECT projeto_group_id AS gid, COALESCE(MAX(projeto_nome), '') AS nome, " +
            'COUNT(*) AS total, SUM(CASE WHEN aberta = 1 THEN 1 ELSE 0 END) AS abertas ' +
            'FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0) GROUP BY projeto_group_id',
        )
        .all()
      for (var ipr = 0; ipr < prs.length; ipr++) {
        var gidR = n0(prs[ipr].gid)
        // grupo 0 não vira projeto no cadastro: "Sem projeto" é recorte de
        // painel, não projeto do Bitrix
        if (gidR === 0) continue
        var nomeR = String(prs[ipr].nome || '') || 'Projeto ' + gidR
        var ach = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, {
          g: gidR,
        })
        var reg
        if (ach.length) {
          reg = ach[0]
        } else {
          reg = new Record($app.findCollectionByNameOrId('bhc_projetos'))
          reg.set('group_id', gidR)
          reg.set('ativo', true)
        }
        // nome vindo do Bitrix manda; nome vazio não apaga o que já existe
        if (String(prs[ipr].nome || '').length) reg.set('nome', nomeR)
        reg.set('tarefas_total', n0(prs[ipr].total))
        reg.set('abertas', n0(prs[ipr].abertas))
        reg.set('ultima_sync', sqlDat(agora))
        $app.save(reg)
        out.projetos++
      }
    } catch (errProj) {
      $app.logger().warn('bhc fechar: projetos', 'erro', String(errProj))
    }

    // ---------- 2) carga por responsável (apaga e refaz) ----------
    // Recalcular em cima do que existe deixaria fantasma de quem saiu da fila.
    try {
      $app.db().newQuery('DELETE FROM bhc_responsaveis').execute()
      var cargas = $app
        .db()
        .newQuery(
          "SELECT responsavel_id AS rid, COALESCE(MAX(responsavel_nome), '') AS nome, " +
            'projeto_group_id AS gid, ' +
            'SUM(CASE WHEN aberta = 1 THEN 1 ELSE 0 END) AS abertas, ' +
            "SUM(CASE WHEN aberta = 1 AND prazo IS NOT NULL AND prazo <> '' AND prazo < {:agora} THEN 1 ELSE 0 END) AS vencidas, " +
            "SUM(CASE WHEN aberta = 0 AND fechada_em IS NOT NULL AND fechada_em <> '' AND fechada_em >= {:corte} THEN 1 ELSE 0 END) AS f30, " +
            'COUNT(*) AS total, ' +
            'AVG(CASE WHEN aberta = 1 THEN aging_dias ELSE NULL END) AS idade_med ' +
            'FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0) ' +
            'GROUP BY responsavel_id, projeto_group_id',
        )
        .bind({ agora: sqlDat(agora), corte: sqlDat(agora - 30 * 86400000) })
        .all()
      var sqlResp =
        'INSERT INTO bhc_responsaveis (id, bitrix_id, nome, projeto_group_id, abertas, vencidas, fechadas_30d, total, idade_mediana_abertas, created, updated) ' +
        'VALUES ({:id}, {:bid}, {:nome}, {:gid}, {:ab}, {:ve}, {:f30}, {:tt}, {:im}, {:ag}, {:ag})'
      for (var icg = 0; icg < cargas.length; icg++) {
        $app
          .db()
          .newQuery(sqlResp)
          .bind({
            id: $security.randomString(15),
            bid: n0(cargas[icg].rid),
            nome: String(cargas[icg].nome || '') || 'Usuário ' + n0(cargas[icg].rid),
            gid: n0(cargas[icg].gid),
            ab: n0(cargas[icg].abertas),
            ve: n0(cargas[icg].vencidas),
            f30: n0(cargas[icg].f30),
            tt: n0(cargas[icg].total),
            im: Math.round(n0(cargas[icg].idade_med)),
            ag: sqlDat(agora),
          })
          .execute()
        out.responsaveis++
      }
    } catch (errResp) {
      $app.logger().warn('bhc fechar: responsaveis', 'erro', String(errResp))
    }

    // ---------- 3) retrato do dia ----------
    // Uma linha por grupo + o consolidado (grupo 0 na tabela). "Sem projeto"
    // grava em -1: 0 já significa consolidado desde 0001.
    var diaSem = sqlDat(hojeDia * 86400000 + 3 * 3600000 + 12 * 3600000)
    var sqlSnapUnico =
      "SELECT projeto_group_id AS gid, COALESCE(MAX(projeto_nome), '') AS nome, " +
      'SUM(CASE WHEN aberta = 1 THEN 1 ELSE 0 END) AS abertas, ' +
      'SUM(CASE WHEN aberta = 1 AND status IN (2,3,4) THEN 1 ELSE 0 END) AS wip, ' +
      'SUM(CASE WHEN aberta = 1 AND aging_dias > 90 THEN 1 ELSE 0 END) AS a900, ' +
      'SUM(CASE WHEN aberta = 1 AND aging_dias > 30 AND aging_dias <= 90 THEN 1 ELSE 0 END) AS a90, ' +
      'SUM(CASE WHEN aberta = 1 AND aging_dias <= 30 THEN 1 ELSE 0 END) AS a30, ' +
      "SUM(CASE WHEN aberta = 1 AND (prazo IS NULL OR prazo = '') THEN 1 ELSE 0 END) AS sp, " +
      'SUM(CASE WHEN aberta = 1 AND tem_descricao = 0 THEN 1 ELSE 0 END) AS sem_desc, ' +
      'SUM(CASE WHEN aberta = 1 AND reaberta = 1 THEN 1 ELSE 0 END) AS reab, ' +
      'SUM(CASE WHEN aberta = 1 AND dias_parada > 30 THEN 1 ELSE 0 END) AS paradas, ' +
      "SUM(CASE WHEN aberta = 0 AND prazo IS NOT NULL AND prazo <> '' THEN 1 ELSE 0 END) AS com_prazo, " +
      "SUM(CASE WHEN aberta = 0 AND prazo IS NOT NULL AND prazo <> '' AND aderente_prazo = 1 THEN 1 ELSE 0 END) AS aderentes, " +
      'SUM(CASE WHEN criada_em IS NOT NULL AND criada_em >= {:corte7} THEN 1 ELSE 0 END) AS criadas7, ' +
      "SUM(CASE WHEN fechada_em IS NOT NULL AND fechada_em <> '' AND fechada_em >= {:corte7} THEN 1 ELSE 0 END) AS fechadas7 " +
      'FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0) ' +
      'GROUP BY projeto_group_id'

    var porGrupo = []
    try {
      porGrupo = $app
        .db()
        .newQuery(sqlSnapUnico)
        .bind({ corte7: sqlDat(agora - 7 * 86400000) })
        .all()
    } catch (errSG) {
      $app.logger().error('bhc fechar: grupo do snapshot', 'erro', String(errSG))
      throw errSG
    }

    // média de lead time por grupo, em consulta separada
    var leadsPorGrupo = {}
    try {
      var lrs = $app
        .db()
        .newQuery(
          'SELECT projeto_group_id AS gid, AVG((julianday(fechada_em) - julianday(criada_em))) AS lead ' +
            'FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0) AND aberta = 0 ' +
            "AND criada_em IS NOT NULL AND criada_em <> '' AND fechada_em IS NOT NULL AND fechada_em <> '' " +
            'AND fechada_em >= criada_em GROUP BY projeto_group_id',
        )
        .all()
      for (var ilr = 0; ilr < lrs.length; ilr++) {
        leadsPorGrupo[String(n0(lrs[ilr].gid))] = lrs[ilr].lead
      }
    } catch (errLead) {}

    var sqlSnap =
      'INSERT INTO bhc_snapshots (id, data, projeto_group_id, projeto_nome, abertas, wip, criadas_semana, fechadas_semana, throughput, backlog_delta, lead_time_mediano, aderencia_pct, aging_0_30, aging_31_90, aging_90_mais, sem_prazo, sem_descricao_pct, concentracao_pct, maior_responsavel, paradas_30d, reabertas, created, updated) ' +
      'VALUES ({:id}, {:data}, {:gid}, {:nome}, {:abertas}, {:wip}, {:cs}, {:fs}, {:th}, {:bd}, {:lead}, {:ader}, {:a30}, {:a90}, {:a900}, {:sp}, {:sd}, {:co}, {:maior}, {:par}, {:reab}, {:agora}, {:agora}) ' +
      'ON CONFLICT(data, projeto_group_id) DO UPDATE SET projeto_nome = excluded.projeto_nome, abertas = excluded.abertas, wip = excluded.wip, criadas_semana = excluded.criadas_semana, fechadas_semana = excluded.fechadas_semana, throughput = excluded.throughput, backlog_delta = excluded.backlog_delta, lead_time_mediano = excluded.lead_time_mediano, aderencia_pct = excluded.aderencia_pct, aging_0_30 = excluded.aging_0_30, aging_31_90 = excluded.aging_31_90, aging_90_mais = excluded.aging_90_mais, sem_prazo = excluded.sem_prazo, sem_descricao_pct = excluded.sem_descricao_pct, concentracao_pct = excluded.concentracao_pct, maior_responsavel = excluded.maior_responsavel, paradas_30d = excluded.paradas_30d, reabertas = excluded.reabertas, updated = excluded.updated'

    var maiorPorGrupo = {}
    try {
      var mrs = $app
        .db()
        .newQuery(
          "SELECT projeto_group_id AS gid, responsavel_id AS rid, COUNT(*) AS q, COALESCE(MAX(responsavel_nome), '') AS nome " +
            'FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0) AND aberta = 1 ' +
            'GROUP BY projeto_group_id, responsavel_id',
        )
        .all()
      for (var imr = 0; imr < mrs.length; imr++) {
        var chG = String(n0(mrs[imr].gid))
        if (!maiorPorGrupo[chG] || n0(mrs[imr].q) > maiorPorGrupo[chG].q) {
          maiorPorGrupo[chG] = { q: n0(mrs[imr].q), nome: String(mrs[imr].nome || '') }
        }
      }
    } catch (errMaior) {}

    var tot = {
      abertas: 0,
      wip: 0,
      a900: 0,
      a90: 0,
      a30: 0,
      sp: 0,
      semDesc: 0,
      reab: 0,
      paradas: 0,
      comPrazo: 0,
      aderentes: 0,
      criadas7: 0,
      fechadas7: 0,
    }

    for (var ig2 = 0; ig2 < porGrupo.length; ig2++) {
      var L = porGrupo[ig2]
      var g = n0(L.gid)
      tot.abertas += n0(L.abertas)
      tot.wip += n0(L.wip)
      tot.a900 += n0(L.a900)
      tot.a90 += n0(L.a90)
      tot.a30 += n0(L.a30)
      tot.sp += n0(L.sp)
      tot.semDesc += n0(L.sem_desc)
      tot.reab += n0(L.reab)
      tot.paradas += n0(L.paradas)
      tot.comPrazo += n0(L.com_prazo)
      tot.aderentes += n0(L.aderentes)
      tot.criadas7 += n0(L.criadas7)
      tot.fechadas7 += n0(L.fechadas7)

      var gidSnap = g === 0 ? -1 : g
      var nomeSnap = g === 0 ? 'Sem projeto' : String(L.nome || '') || 'Projeto ' + g
      var maior = maiorPorGrupo[String(g)]
      var lead = leadsPorGrupo[String(g)]
      $app
        .db()
        .newQuery(sqlSnap)
        .bind({
          id: $security.randomString(15),
          data: diaSem,
          gid: gidSnap,
          nome: nomeSnap,
          abertas: n0(L.abertas),
          wip: n0(L.wip),
          cs: n0(L.criadas7),
          fs: n0(L.fechadas7),
          th: n0(L.fechadas7),
          bd: n0(L.criadas7) - n0(L.fechadas7),
          lead: lead === null || lead === undefined ? 0 : Math.round(Number(lead) * 10) / 10,
          ader: pct(n0(L.aderentes), n0(L.com_prazo)),
          a30: n0(L.a30),
          a90: n0(L.a90),
          a900: n0(L.a900),
          sp: n0(L.sp),
          sd: pct(n0(L.sem_desc), n0(L.abertas)),
          co: maior && n0(L.abertas) ? pct(maior.q, n0(L.abertas)) : 0,
          maior: maior ? maior.nome : '',
          par: n0(L.paradas),
          reab: n0(L.reab),
          agora: sqlDat(agora),
        })
        .execute()
      out.snapshots++
    }

    // consolidado (grupo 0 na tabela)
    var maiorGeral = null
    try {
      var mg = $app
        .db()
        .newQuery(
          "SELECT responsavel_id AS rid, COUNT(*) AS q, COALESCE(MAX(responsavel_nome), '') AS nome " +
            'FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0) AND aberta = 1 ' +
            'GROUP BY responsavel_id ORDER BY q DESC LIMIT 1',
        )
        .all()
      if (mg.length) maiorGeral = { q: n0(mg[0].q), nome: String(mg[0].nome || '') }
    } catch (errMG) {}

    var leadGeral = null
    try {
      var lg = $app
        .db()
        .newQuery(
          'SELECT AVG((julianday(fechada_em) - julianday(criada_em))) AS lead FROM bhc_tarefas ' +
            "WHERE (removida IS NULL OR removida = 0) AND aberta = 0 AND criada_em IS NOT NULL AND criada_em <> '' " +
            "AND fechada_em IS NOT NULL AND fechada_em <> '' AND fechada_em >= criada_em",
        )
        .one()
      if (lg) leadGeral = lg.lead
    } catch (errLG) {}

    $app
      .db()
      .newQuery(sqlSnap)
      .bind({
        id: $security.randomString(15),
        data: diaSem,
        gid: 0,
        nome: 'Consolidado',
        abertas: tot.abertas,
        wip: tot.wip,
        cs: tot.criadas7,
        fs: tot.fechadas7,
        th: tot.fechadas7,
        bd: tot.criadas7 - tot.fechadas7,
        lead:
          leadGeral === null || leadGeral === undefined
            ? 0
            : Math.round(Number(leadGeral) * 10) / 10,
        ader: pct(tot.aderentes, tot.comPrazo),
        a30: tot.a30,
        a90: tot.a90,
        a900: tot.a900,
        sp: tot.sp,
        sd: pct(tot.semDesc, tot.abertas),
        co: maiorGeral && tot.abertas ? pct(maiorGeral.q, tot.abertas) : 0,
        maior: maiorGeral ? maiorGeral.nome : '',
        par: tot.paradas,
        reab: tot.reab,
        agora: sqlDat(agora),
      })
      .execute()
    out.snapshots++

    out.ok = true
    out.mensagem =
      'Carga fechada: ' +
      porGrupo.length +
      ' grupos, ' +
      tot.abertas +
      ' abertas, ' +
      out.snapshots +
      ' snapshots, ' +
      out.responsaveis +
      ' linhas de carga.'
    logRec.set('status', 'ok')
    logRec.set('mensagem', out.mensagem)
    logRec.set('tarefas_lidas', 0)
    logRec.set('projetos', out.projetos)
    logRec.set('terminado_em', sqlDat(Date.now()))
    logRec.set('duracao_seg', Math.round((Date.now() - agora) / 1000))
    try {
      $app.save(logRec)
    } catch (errLog) {}

    // dados novos invalidam o cache da TV: a próxima leitura já mostra o número
    // certo, em vez de esperar até 30 s com número velho na parede
    try {
      $app.db().newQuery('DELETE FROM bhc_tv_cache').execute()
    } catch (errCache) {}

    return e.json(200, out)
  } catch (errF) {
    out.mensagem = 'Falha ao fechar a carga: ' + String(errF)
    $app.logger().error('bhc fechar falhou', 'erro', String(errF))
    try {
      logRec.set('status', 'erro')
      logRec.set('mensagem', out.mensagem)
      logRec.set('terminado_em', sqlDat(Date.now()))
      $app.save(logRec)
    } catch (errL2) {}
    return e.json(500, out)
  }
})
