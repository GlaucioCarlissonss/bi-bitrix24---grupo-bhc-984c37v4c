// IMPORTAÇÃO POR ARQUIVO — o caminho da tela /enviar e de um chamador antigo.
//
// POR QUE ESTA ROTA CONTINUA AO LADO DE /bhc-ingest: a ingestão por lote é para
// o N8N, com token de serviço. Esta aceita SESSÃO de administrador, porque é o
// que a tela /enviar tem quando alguém arrasta um arquivo JSON — e não faria
// sentido pedir token de servidor a uma pessoa.
//
// O QUE MUDOU EM 25/11/2026:
//   1. UPSERT EM BLOCO: antes era um INSERT por tarefa (983 linhas ~9 s), e o
//      portal tem ~13.450. Agora cada statement grava até 40 linhas.
//   2. O RETRATO DO DIA é recalculado por SQL sobre a tabela INTEIRA, não sobre
//      o arquivo. O cálculo antigo iterava o lote — mandar arquivo parcial
//      gravava um retrato com o número do arquivo, apagando o número bom
//      (defeito medido em 24/11/2026).
//   3. GRUPO 0 É ACEITO: tarefa sem projeto entra como "Sem projeto", em vez de
//      ser descartada. Eram 228 abertas invisíveis.
//   4. Até 5.000 linhas por chamada; acima disso a mensagem manda usar
//      /bhc-ingest com modo=lote (o caminho do N8N).
routerAdd('POST', '/backend/v1/bhc-importar', (e) => {
  // ---------- autorização: sessão de admin OU token de serviço ----------
  var porToken = false
  try {
    var esperado = ($secrets.get('BHC_INGEST_TOKEN') || '').trim()
    var recebido = String(e.request.header.get('X-Ingest-Token') || '').trim()
    porToken = !!esperado && recebido === esperado
  } catch (x1) {}
  if (!porToken) {
    var porSessao = false
    try {
      porSessao = !!e.auth && e.auth.getBool('admin') === true
    } catch (x2) {}
    if (!porSessao) {
      if (!e.auth) return e.json(401, { ok: false, mensagem: 'Sem sessão.' })
      return e.json(403, { ok: false, mensagem: 'Somente administrador.' })
    }
  }

  // ---------- utilidades ----------
  function sqlDat(ms) {
    if (ms === null || ms === undefined) return ''
    return new Date(ms).toISOString().replace('T', ' ')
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
  // ---------- NOME DO RESPONSÁVEL (26/11/2026, tarefa da DONA) ----------
  // Mesmo defeito do bhc_ingest.js: nome vazio virava "Sem responsável" na
  // tela, e "Usuário <id>" era gravado como se fosse nome. Regra: nome real de
  // bhc_responsaveis, senão "Responsável #<id>" — nunca vazio.
  function generico(v) {
    var s = String(v || '').trim()
    if (!s) return true
    if (s === 'Sem responsável' || s === 'Sem responsavel') return true
    if (/^Usuário\s+\d+$/.test(s)) return true
    if (/^Usuario\s+\d+$/.test(s)) return true
    if (/^Responsável\s+#\d+$/.test(s)) return true
    return false
  }
  // sem rest params: o runtime dos hooks não é Node
  function nomeResponsavel(rid, a, b, c) {
    var fontes = [a, b, c]
    for (var nf = 0; nf < fontes.length; nf++) {
      var cand = limpar(fontes[nf])
      if (cand && !generico(cand)) return cand
    }
    return rid ? 'Responsável #' + rid : ''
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
  } catch (x3) {
    return e.json(400, { ok: false, mensagem: 'Corpo inválido.' })
  }
  var brutas = corpo.tarefas || corpo.tasks || corpo.items
  if (!Array.isArray(brutas) || !brutas.length) {
    return e.json(400, { ok: false, mensagem: 'Nenhuma tarefa no corpo (campo tarefas).' })
  }
  if (brutas.length > 5000) {
    return e.json(400, {
      ok: false,
      mensagem:
        'Arquivo com ' +
        brutas.length +
        ' tarefas. Acima de 5.000 por chamada use a ingestão em lotes (/backend/v1/bhc-ingest com modo=lote).',
    })
  }

  var agora = epoch(corpo.coleta_em) || epoch(corpo.coletado_em) || Date.now()
  var hojeDia = diaLocal(agora)
  var ROT = {
    1: 'Nova',
    2: 'Pendente',
    3: 'Em andamento',
    4: 'Quase concluída',
    5: 'Concluída',
    6: 'Adiada',
    7: 'Recusada',
  }

  var out = {
    ok: false,
    mensagem: '',
    tarefas: 0,
    responsaveis: 0,
    snapshots: 0,
    projetos: 0,
    recebidas: brutas.length,
    ignoradas: 0,
  }

  var nomes = {}
  var us = corpo.usuarios || []
  for (var iu = 0; iu < us.length; iu++) {
    var nm = limpar(us[iu].nome || limpar(us[iu].NAME) + ' ' + limpar(us[iu].LAST_NAME))
    if (us[iu].id && nm) nomes[String(us[iu].id)] = nm
  }
  var nomesP = {}
  var ps = corpo.projetos || []
  for (var ip = 0; ip < ps.length; ip++) {
    var gP = inteiro(ps[ip].group_id || ps[ip].GROUP_ID)
    var nP = limpar(ps[ip].nome || ps[ip].NAME)
    if (gP !== null && nP) nomesP[String(gP)] = nP
  }

  var log = new Record($app.findCollectionByNameOrId('bhc_sync_log'))
  log.set('iniciado_em', sqlDat(agora))
  log.set('gatilho', limpar(corpo.gatilho) || 'arquivo')

  var COLS = [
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
  var SETS = []
  for (var s1 = 2; s1 < COLS.length; s1++) SETS.push(COLS[s1] + ' = excluded.' + COLS[s1])

  try {
    // ---------- 1) normaliza ----------
    var norm = []
    for (var i = 0; i < brutas.length; i++) {
      var b = brutas[i] || {}
      var idb = inteiro(campo(b, ['id_bitrix', 'ID', 'id', 'taskId']))
      if (!idb) {
        out.ignoradas++
        continue
      }
      var gidB = campo(b, ['group_id', 'GROUP_ID', 'projeto_group_id'])
      var gid = gidB === null ? 0 : inteiro(gidB)
      if (gid === null) gid = 0
      var st = inteiro(campo(b, ['status', 'STATUS']))
      if (st === null) st = 0
      var pz = epoch(campo(b, ['prazo', 'DEADLINE', 'deadline']))
      var cr = epoch(campo(b, ['criada_em', 'CREATED_DATE', 'createdDate']))
      var fe = epoch(campo(b, ['fechada_em', 'CLOSED_DATE', 'closedDate']))
      var at = epoch(campo(b, ['atividade_em', 'ACTIVITY_DATE', 'activityDate']))
      var uc = epoch(campo(b, ['ultimo_comentario_em']))
      var rid = inteiro(campo(b, ['responsavel_id', 'RESPONSIBLE_ID', 'responsibleId']))
      if (rid === null) rid = 0
      var rn = limpar(campo(b, ['responsavel_nome', 'responsibleName', 'responsavel']))
      if (rid && rn && !generico(rn) && !nomes[String(rid)]) nomes[String(rid)] = rn
      // NOME DO RESPONSÁVEL (26/11/2026, tarefa da DONA): o mesmo defeito do
      // bhc_ingest.js — nome vazio quando o corpo não trouxe o dicionário de
      // usuários. Resolve por bhc_responsaveis.bitrix_id e, sem isso, escreve
      // "Responsável #<id>". Nunca vazio, nunca "Sem responsável".
      var rnFinal = nomeResponsavel(rid, nomes[String(rid)], rn, nomesBase[String(rid)])
      var ds = limpar(campo(b, ['descricao', 'DESCRIPTION', 'description']))
      var tdr = campo(b, ['tem_descricao'])
      var td = tdr !== null ? !!tdr : ds.length > 0
      var ct = inteiro(campo(b, ['comentarios_total', 'COMMENTS_COUNT']))
      if (ct === null) ct = 0
      /* MESMA REGRA DO bhc_ingest.js (29/11/2026, DONA).
         Aqui estava `var ab = st !== 5`, a versão original: o status 4 (com
         data de fechamento) continuava aberto. Corrigir só a ingestão deixava
         esta rota pronta para DESFAZER a correção na próxima importação pela
         tela — as duas precisam usar a mesma definição, senão a parede oscila
         conforme o caminho por onde o dado entrou.
         FECHADA = tem CLOSED_DATE, ou status 5/7. ABERTA = o resto. */
      var fc = inteiro(campo(b, ['fechada_em', 'CLOSED_DATE', 'closedDate'])) !== null
      var ab = !(fc || st === 5 || st === 7)
      var ag = cr !== null ? hojeDia - diaLocal(cr) : null
      var fx = ''
      if (ab) {
        if (ag === null || ag <= 30) fx = '0-30'
        else if (ag <= 90) fx = '31-90'
        else fx = '>90'
      }
      var ref = uc !== null ? uc : at
      var dp = ab && ref !== null ? Math.floor((agora - ref) / 86400000) : 0
      var pn =
        limpar(campo(b, ['projeto_nome'])) ||
        nomesP[String(gid)] ||
        (gid === 0 ? 'Sem projeto' : '')
      if (pn && gid !== 0) nomesP[String(gid)] = pn
      norm.push([
        $security.randomString(15),
        idb,
        gid,
        pn,
        limpar(campo(b, ['titulo', 'TITLE', 'title'])),
        st,
        ROT[st] || '',
        sqlDat(pz),
        sqlDat(cr),
        sqlDat(fe),
        sqlDat(at),
        rid,
        rnFinal,
        td ? 1 : 0,
        ct,
        sqlDat(uc),
        sqlDat(agora),
        ag === null ? 0 : ag,
        fx,
        ab ? 1 : 0,
        fe !== null ? 1 : 0,
        fe !== null && ab ? 1 : 0,
        fe !== null && pz !== null && fe <= pz ? 1 : 0,
        dp,
        sqlDat(agora),
        sqlDat(agora),
        sqlDat(agora),
      ])
    }

    if (!norm.length) {
      return e.json(400, {
        ok: false,
        mensagem: 'Nenhuma tarefa válida: cada linha precisa do número da tarefa.',
      })
    }

    // ---------- 2) upsert em bloco ----------
    // 40 linhas por statement: o custo de compilar o INSERT de 27 colunas é
    // pago uma vez para 40 linhas em vez de 40 vezes
    var BLOCO = 40
    for (var i0 = 0; i0 < norm.length; i0 += BLOCO) {
      var fim = Math.min(i0 + BLOCO, norm.length)
      var tuplas = []
      var binds = {}
      for (var k = i0; k < fim; k++) {
        var marca = []
        for (var c = 0; c < COLS.length; c++) {
          var nomeBind = 'v' + (k - i0) + '_' + c
          marca.push('{:' + nomeBind + '}')
          binds[nomeBind] = norm[k][c]
        }
        tuplas.push('(' + marca.join(', ') + ')')
      }
      var sql =
        'INSERT INTO bhc_tarefas (' +
        COLS.join(', ') +
        ') VALUES ' +
        tuplas.join(', ') +
        ' ON CONFLICT(id_bitrix) DO UPDATE SET ' +
        SETS.join(', ')
      $app.db().newQuery(sql).bind(binds).execute()
      out.tarefas += fim - i0
    }

    // ---------- 3) projetos: contadores atuais ----------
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
        if (gidR === 0) continue
        var ach = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, { g: gidR })
        var reg
        if (ach.length) {
          reg = ach[0]
        } else {
          reg = new Record($app.findCollectionByNameOrId('bhc_projetos'))
          reg.set('group_id', gidR)
          reg.set('ativo', true)
        }
        if (String(prs[ipr].nome || '').length) reg.set('nome', String(prs[ipr].nome))
        reg.set('tarefas_total', n0(prs[ipr].total))
        reg.set('abertas', n0(prs[ipr].abertas))
        reg.set('ultima_sync', sqlDat(agora))
        $app.save(reg)
        out.projetos++
      }
    } catch (errP) {
      $app.logger().warn('bhc importar: projetos', 'erro', String(errP))
    }

    // ---------- 4) carga por responsável ----------
    try {
      // UMA LINHA POR PESSOA, não por pessoa × projeto (26/11/2026): o mesmo
      // responsável em duas linhas na parede é leitura errada — 1817 aparecia
      // 9 vezes na base. O nome real já foi gravado nas tarefas acima, então
      // MAX(responsavel_nome) traz o nome certo; o genérico é descartado no
      // bind abaixo. -1 = consolidado (0 já é "Sem projeto" nesta base).
      $app.db().newQuery('DELETE FROM bhc_responsaveis').execute()
      var cargas = $app
        .db()
        .newQuery(
          "SELECT responsavel_id AS rid, COALESCE(MAX(responsavel_nome), '') AS nome, " +
            'SUM(CASE WHEN aberta = 1 THEN 1 ELSE 0 END) AS abertas, ' +
            "SUM(CASE WHEN aberta = 1 AND prazo IS NOT NULL AND prazo <> '' AND prazo < {:agora} THEN 1 ELSE 0 END) AS vencidas, " +
            "SUM(CASE WHEN aberta = 0 AND fechada_em IS NOT NULL AND fechada_em <> '' AND fechada_em >= {:corte} THEN 1 ELSE 0 END) AS f30, " +
            'COUNT(*) AS total, AVG(CASE WHEN aberta = 1 THEN aging_dias ELSE NULL END) AS idade_med ' +
            'FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0) GROUP BY responsavel_id',
        )
        .bind({ agora: sqlDat(agora), corte: sqlDat(agora - 30 * 86400000) })
        .all()
      var sqlR =
        'INSERT INTO bhc_responsaveis (id, bitrix_id, nome, projeto_group_id, abertas, vencidas, fechadas_30d, total, idade_mediana_abertas, created, updated) ' +
        'VALUES ({:id}, {:bid}, {:nome}, {:gid}, {:ab}, {:ve}, {:f30}, {:tt}, {:im}, {:ag}, {:ag})'
      for (var icr = 0; icr < cargas.length; icr++) {
        $app
          .db()
          .newQuery(sqlR)
          .bind({
            id: $security.randomString(15),
            bid: n0(cargas[icr].rid),
            nome: nomeResponsavel(n0(cargas[icr].rid), String(cargas[icr].nome || '')),
            gid: -1,
            ab: n0(cargas[icr].abertas),
            ve: n0(cargas[icr].vencidas),
            f30: n0(cargas[icr].f30),
            tt: n0(cargas[icr].total),
            im: Math.round(n0(cargas[icr].idade_med)),
            ag: sqlDat(agora),
          })
          .execute()
        out.responsaveis++
      }
    } catch (errR) {
      $app.logger().warn('bhc importar: carga', 'erro', String(errR))
    }

    // ---------- 5) retrato do dia (SQL, sobre a tabela inteira) ----------
    var diaS = sqlDat(hojeDia * 86400000 + 3 * 3600000 + 12 * 3600000)
    var sqlS =
      'INSERT INTO bhc_snapshots (id, data, projeto_group_id, projeto_nome, abertas, wip, criadas_semana, fechadas_semana, throughput, backlog_delta, lead_time_mediano, aderencia_pct, aging_0_30, aging_31_90, aging_90_mais, sem_prazo, sem_descricao_pct, concentracao_pct, maior_responsavel, paradas_30d, reabertas, created, updated) ' +
      'VALUES ({:id}, {:dt}, {:gid}, {:pn}, {:ab}, {:wip}, {:cr7}, {:fe7}, {:th}, {:bd}, {:lt}, {:ad}, {:a30}, {:a90}, {:a900}, {:sp}, {:sd}, {:cc}, {:ma}, {:pd}, {:re}, {:ag}, {:ag}) ' +
      'ON CONFLICT(data, projeto_group_id) DO UPDATE SET projeto_nome = excluded.projeto_nome, abertas = excluded.abertas, wip = excluded.wip, criadas_semana = excluded.criadas_semana, fechadas_semana = excluded.fechadas_semana, throughput = excluded.throughput, backlog_delta = excluded.backlog_delta, lead_time_mediano = excluded.lead_time_mediano, aderencia_pct = excluded.aderencia_pct, aging_0_30 = excluded.aging_0_30, aging_31_90 = excluded.aging_31_90, aging_90_mais = excluded.aging_90_mais, sem_prazo = excluded.sem_prazo, sem_descricao_pct = excluded.sem_descricao_pct, concentracao_pct = excluded.concentracao_pct, maior_responsavel = excluded.maior_responsavel, paradas_30d = excluded.paradas_30d, reabertas = excluded.reabertas, updated = excluded.updated'

    try {
      var gr = $app
        .db()
        .newQuery(
          "SELECT projeto_group_id AS gid, COALESCE(MAX(projeto_nome), '') AS nome, " +
            'SUM(CASE WHEN aberta = 1 THEN 1 ELSE 0 END) AS ab, ' +
            'SUM(CASE WHEN aberta = 1 AND status IN (2,3,4) THEN 1 ELSE 0 END) AS wip, ' +
            'SUM(CASE WHEN aberta = 1 AND aging_dias > 90 THEN 1 ELSE 0 END) AS a900, ' +
            'SUM(CASE WHEN aberta = 1 AND aging_dias > 30 AND aging_dias <= 90 THEN 1 ELSE 0 END) AS a90, ' +
            'SUM(CASE WHEN aberta = 1 AND aging_dias <= 30 THEN 1 ELSE 0 END) AS a30, ' +
            "SUM(CASE WHEN aberta = 1 AND (prazo IS NULL OR prazo = '') THEN 1 ELSE 0 END) AS sp, " +
            'SUM(CASE WHEN aberta = 1 AND tem_descricao = 0 THEN 1 ELSE 0 END) AS sd, ' +
            'SUM(CASE WHEN aberta = 1 AND reaberta = 1 THEN 1 ELSE 0 END) AS re, ' +
            'SUM(CASE WHEN aberta = 1 AND dias_parada > 30 THEN 1 ELSE 0 END) AS pd, ' +
            "SUM(CASE WHEN aberta = 0 AND prazo IS NOT NULL AND prazo <> '' THEN 1 ELSE 0 END) AS cpz, " +
            "SUM(CASE WHEN aberta = 0 AND prazo IS NOT NULL AND prazo <> '' AND aderente_prazo = 1 THEN 1 ELSE 0 END) AS adq, " +
            "SUM(CASE WHEN aberta = 0 AND fechada_em IS NOT NULL AND fechada_em <> '' AND fechada_em >= {:c7} THEN 1 ELSE 0 END) AS fe7, " +
            'SUM(CASE WHEN criada_em IS NOT NULL AND criada_em >= {:c7} THEN 1 ELSE 0 END) AS cr7 ' +
            'FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0) GROUP BY projeto_group_id',
        )
        .bind({ c7: sqlDat(agora - 7 * 86400000) })
        .all()

      var T = {
        ab: 0,
        wip: 0,
        a900: 0,
        a90: 0,
        a30: 0,
        sp: 0,
        sd: 0,
        re: 0,
        pd: 0,
        cpz: 0,
        adq: 0,
        fe7: 0,
        cr7: 0,
      }
      for (var ig = 0; ig < gr.length; ig++) {
        var L = gr[ig]
        var gg = n0(L.gid)
        T.ab += n0(L.ab)
        T.wip += n0(L.wip)
        T.a900 += n0(L.a900)
        T.a90 += n0(L.a90)
        T.a30 += n0(L.a30)
        T.sp += n0(L.sp)
        T.sd += n0(L.sd)
        T.re += n0(L.re)
        T.pd += n0(L.pd)
        T.cpz += n0(L.cpz)
        T.adq += n0(L.adq)
        T.fe7 += n0(L.fe7)
        T.cr7 += n0(L.cr7)

        // grupo 0 grava em -1: 0 nesta tabela é o consolidado desde 0001
        var gs = gg === 0 ? -1 : gg
        var maiorQ = 0
        var maiorN = ''
        try {
          var mq = $app
            .db()
            .newQuery(
              "SELECT COUNT(*) AS q, COALESCE(MAX(responsavel_nome), '') AS nome FROM bhc_tarefas " +
                'WHERE (removida IS NULL OR removida = 0) AND aberta = 1 AND projeto_group_id = {:g} ' +
                'GROUP BY responsavel_id ORDER BY q DESC LIMIT 1',
            )
            .bind({ g: gg })
            .all()
          if (mq.length) {
            maiorQ = n0(mq[0].q)
            maiorN = String(mq[0].nome || '')
          }
        } catch (emq) {}

        $app
          .db()
          .newQuery(sqlS)
          .bind({
            id: $security.randomString(15),
            dt: diaS,
            gid: gs,
            pn: gg === 0 ? 'Sem projeto' : String(L.nome || '') || 'Projeto ' + gg,
            ab: n0(L.ab),
            wip: n0(L.wip),
            cr7: n0(L.cr7),
            fe7: n0(L.fe7),
            th: n0(L.fe7),
            bd: n0(L.cr7) - n0(L.fe7),
            lt: 0,
            ad: pct(n0(L.adq), n0(L.cpz)),
            a30: n0(L.a30),
            a90: n0(L.a90),
            a900: n0(L.a900),
            sp: n0(L.sp),
            sd: pct(n0(L.sd), n0(L.ab)),
            cc: n0(L.ab) ? pct(maiorQ, n0(L.ab)) : 0,
            ma: maiorN,
            pd: n0(L.pd),
            re: n0(L.re),
            ag: sqlDat(agora),
          })
          .execute()
        out.snapshots++
      }

      $app
        .db()
        .newQuery(sqlS)
        .bind({
          id: $security.randomString(15),
          dt: diaS,
          gid: 0,
          pn: 'Consolidado',
          ab: T.ab,
          wip: T.wip,
          cr7: T.cr7,
          fe7: T.fe7,
          th: T.fe7,
          bd: T.cr7 - T.fe7,
          lt: 0,
          ad: pct(T.adq, T.cpz),
          a30: T.a30,
          a90: T.a90,
          a900: T.a900,
          sp: T.sp,
          sd: pct(T.sd, T.ab),
          cc: 0,
          ma: '',
          pd: T.pd,
          re: T.re,
          ag: sqlDat(agora),
        })
        .execute()
      out.snapshots++
    } catch (errS) {
      $app.logger().warn('bhc importar: snapshot', 'erro', String(errS))
    }

    // ---------- 6) portal do Bitrix (se veio) ----------
    var portal = limpar(corpo.portal).replace(/\/+$/, '')
    if (portal) {
      try {
        var cf = $app.db().newQuery('SELECT id FROM bhc_config LIMIT 1').one()
        if (cf && cf.id) {
          $app
            .db()
            .newQuery('UPDATE bhc_config SET bitrix_portal = {:p}, updated = {:s} WHERE id = {:id}')
            .bind({ p: portal, s: sqlDat(agora), id: cf.id })
            .execute()
        }
      } catch (xc) {}
    }

    // ---------- 7) cache da TV ----------
    try {
      $app.db().newQuery('DELETE FROM bhc_tv_cache').execute()
    } catch (xC) {}

    out.ok = true
    out.mensagem =
      'Importação concluída: ' +
      out.tarefas +
      ' tarefas, ' +
      out.projetos +
      ' projetos, ' +
      out.responsaveis +
      ' linhas de carga, ' +
      out.snapshots +
      ' snapshots.'
    try {
      log.set('status', 'ok')
      log.set('mensagem', out.mensagem)
      log.set('tarefas_lidas', out.tarefas)
      log.set('projetos', out.projetos)
      log.set('terminado_em', sqlDat(Date.now()))
      log.set('duracao_seg', Math.round((Date.now() - agora) / 1000))
      $app.save(log)
    } catch (xl) {}

    return e.json(200, out)
  } catch (err) {
    out.ok = false
    out.mensagem = 'Falha na importação: ' + String(err)
    $app.logger().error('bhc importar falhou', 'erro', String(err))
    try {
      log.set('status', 'erro')
      log.set('mensagem', out.mensagem)
      log.set('terminado_em', sqlDat(Date.now()))
      $app.save(log)
    } catch (x2) {}
    return e.json(500, out)
  }
})
