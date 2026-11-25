// Sincronizacao diaria das tarefas do Bitrix24 (Grupo BHC) para o painel de BI.
// 06:10 UTC = 03:10 em America/Sao_Paulo: fora do horario comercial.
// SOMENTE LEITURA no Bitrix: apenas tasks.task.list, user.get.
cronAdd('bhc_bitrix_sync', '10 6 * * *', () => {
  // corpo em IIFE: o callback nao enxerga funcoes declaradas no nivel do arquivo
  ;(function () {
    var t0 = Date.now()
    var gatilho = 'cron'
    var base = ($secrets.get('BITRIX24_WEBHOOK_URL') || '').trim()
    if (base && base.charAt(base.length - 1) !== '/') base = base + '/'

    function sqlDat(ms) {
      if (ms === null || ms === undefined) return ''
      return new Date(ms).toISOString().replace('T', ' ')
    }
    function diaLocal(ms) {
      // America/Sao_Paulo = UTC-3 fixo (sem horario de verao desde 2019)
      return Math.floor((ms - 3 * 3600 * 1000) / 86400000)
    }
    function dataLocalISO(ms) {
      // guarda o DIA local como meio-dia UTC: meia-noite UTC volta um dia em fuso negativo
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
      if (v === null || v === undefined) return ''
      return String(v)
    }
    function campo(obj, nomes) {
      for (var i = 0; i < nomes.length; i++) {
        if (obj[nomes[i]] !== undefined && obj[nomes[i]] !== null) return obj[nomes[i]]
      }
      return null
    }
    function mediana(nums) {
      if (!nums.length) return null
      var a = nums.slice(0).sort(function (x, y) {
        return x - y
      })
      var m = Math.floor(a.length / 2)
      if (a.length % 2 === 1) return a[m]
      return (a[m - 1] + a[m]) / 2
    }
    function pct(parte, total) {
      if (!total) return null
      return Math.round((parte / total) * 1000) / 10
    }

    var resultado = { ok: false, mensagem: '', tarefas_lidas: 0, projetos: 0, gatilho: gatilho }
    var logRec = new Record($app.findCollectionByNameOrId('bhc_sync_log'))
    logRec.set('iniciado_em', sqlDat(t0))
    logRec.set('gatilho', gatilho)

    function registrar(status, mensagem, totalTarefas, totalProjetos) {
      try {
        logRec.set('status', status)
        logRec.set('mensagem', mensagem)
        logRec.set('tarefas_lidas', totalTarefas || 0)
        logRec.set('projetos', totalProjetos || 0)
        logRec.set('terminado_em', sqlDat(Date.now()))
        logRec.set('duracao_seg', Math.round((Date.now() - t0) / 1000))
        $app.save(logRec)
      } catch (err) {
        $app.logger().error('bhc sync: falha ao gravar log', 'erro', String(err))
      }
    }

    if (!base) {
      resultado.mensagem =
        'Webhook do Bitrix24 nao configurado: falta o segredo BITRIX24_WEBHOOK_URL.'
      registrar('erro', resultado.mensagem, 0, 0)
      return resultado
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
    var STATUS_ROTULO = {
      1: 'Nova',
      2: 'Pendente',
      3: 'Em andamento',
      4: 'Quase concluída',
      5: 'Concluída',
      6: 'Adiada',
      7: 'Recusada',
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
      if (j && j.error && !j.result) {
        throw new Error(
          'Bitrix respondeu erro: ' + texto(j.error) + ' ' + texto(j.error_description),
        )
      }
      return j
    }

    function buscarTarefas(gid) {
      var todas = []
      var start = 0
      var total = null
      var pagina = 0
      while (pagina < 60) {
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
        if (res.statusCode !== 200) {
          throw new Error('HTTP ' + res.statusCode + ' em tasks.task.list (projeto ' + gid + ')')
        }
        var j = lerJson(res)
        var lista = null
        if (j && j.result) {
          if (j.result.tasks) lista = j.result.tasks
          else if (j.result.length !== undefined) lista = j.result
        }
        if (!lista) throw new Error('Resposta inesperada do Bitrix (projeto ' + gid + ')')
        for (var i = 0; i < lista.length; i++) todas.push(lista[i])
        if (total === null) {
          total = j.total !== undefined ? j.total : (j.result && j.result.total) || lista.length
        }
        if (lista.length === 0) break
        start = start + lista.length
        if (start >= total) break
        pagina++
      }
      return todas
    }

    function usuariosTodos() {
      var mapa = {}
      try {
        var r = $http.send({
          url: base + 'user.get',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
          timeout: 30,
        })
        if (r.statusCode === 200) {
          var j = lerJson(r)
          var lista = j && j.result ? j.result : []
          for (var i = 0; i < lista.length; i++) {
            var nome = (texto(lista[i].NAME) + ' ' + texto(lista[i].LAST_NAME)).trim()
            if (nome) mapa[String(lista[i].ID)] = nome
          }
        }
      } catch (err) {
        $app.logger().warn('bhc sync: falha ao ler usuarios', 'erro', String(err))
      }
      return mapa
    }

    // ultimo comentario por tarefa, via batch (50 comandos por chamada)
    function ultimosComentarios(idsTarefas) {
      var mapa = {}
      var tamanho = 50
      for (var ini = 0; ini < idsTarefas.length; ini += tamanho) {
        var cmd = {}
        var fatia = idsTarefas.slice(ini, ini + tamanho)
        for (var i = 0; i < fatia.length; i++) {
          cmd['c' + i] = 'task.commentitem.getlist?TASKID=' + fatia[i] + '&ORDER[POST_DATE]=DESC'
        }
        try {
          var r = $http.send({
            url: base + 'batch',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ halt: 0, cmd: cmd }),
            timeout: 60,
          })
          if (r.statusCode !== 200) continue
          var j = lerJson(r)
          var res = j && j.result ? j.result.result : null
          if (!res) continue
          for (var k = 0; k < fatia.length; k++) {
            var lista = res['c' + k]
            if (lista && lista.length) {
              var quando = campo(lista[0], ['POST_DATE', 'post_date', 'DATE_CREATE'])
              if (quando) mapa[String(fatia[k])] = quando
            }
          }
        } catch (err) {
          $app.logger().warn('bhc sync: batch de comentarios falhou', 'erro', String(err))
          return mapa
        }
      }
      return mapa
    }

    var agora = Date.now()
    var hojeDia = diaLocal(agora)

    try {
      var todasTarefas = []
      var porProjeto = {}
      for (var p = 0; p < PROJETOS.length; p++) {
        var listaProj = buscarTarefas(PROJETOS[p].gid)
        porProjeto[PROJETOS[p].gid] = listaProj
        for (var q = 0; q < listaProj.length; q++) {
          var t = listaProj[q]
          t.__projeto = PROJETOS[p].gid
          t.__projetoNome = PROJETOS[p].nome
          todasTarefas.push(t)
        }
      }
      resultado.projetos = PROJETOS.length

      var nomes = usuariosTodos()

      var idsAbertas = []
      for (var i3 = 0; i3 < todasTarefas.length; i3++) {
        if (inteiro(campo(todasTarefas[i3], ['STATUS', 'status'])) !== 5) {
          var idA = inteiro(campo(todasTarefas[i3], ['ID', 'id']))
          if (idA) idsAbertas.push(idA)
        }
      }
      var comentarios = idsAbertas.length ? ultimosComentarios(idsAbertas) : {}

      var camposSql = [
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
      var marcadores = []
      for (var c = 0; c < camposSql.length; c++) marcadores.push('{:' + camposSql[c] + '}')
      var sets = []
      for (var c2 = 2; c2 < camposSql.length; c2++)
        sets.push(camposSql[c2] + ' = excluded.' + camposSql[c2])
      var sqlUpsert =
        'INSERT INTO bhc_tarefas (' +
        camposSql.join(', ') +
        ') VALUES (' +
        marcadores.join(', ') +
        ')' +
        ' ON CONFLICT(id_bitrix) DO UPDATE SET ' +
        sets.join(', ')

      var gravadas = 0
      for (var i4 = 0; i4 < todasTarefas.length; i4++) {
        var tarefa = todasTarefas[i4]
        var idBitrix = inteiro(campo(tarefa, ['ID', 'id']))
        if (!idBitrix) continue
        var status = inteiro(campo(tarefa, ['STATUS', 'status']))
        var prazoMs = epoch(campo(tarefa, ['DEADLINE', 'deadline']))
        var criadaMs = epoch(campo(tarefa, ['CREATED_DATE', 'createdDate']))
        var fechadaMs = epoch(campo(tarefa, ['CLOSED_DATE', 'closedDate']))
        var atividadeMs = epoch(campo(tarefa, ['ACTIVITY_DATE', 'activityDate']))
        var respId = inteiro(campo(tarefa, ['RESPONSIBLE_ID', 'responsibleId']))
        var descricao = texto(campo(tarefa, ['DESCRIPTION', 'description']))
          .replace(/<[^>]*>/g, ' ')
          .trim()
        var comentariosTotal = inteiro(campo(tarefa, ['COMMENTS_COUNT', 'commentsCount']))
        var aberta = status !== 5
        var jaFechou = fechadaMs !== null
        var reaberta = jaFechou && status !== 5
        var ultimoComentarioMs = comentarios[String(idBitrix)]
          ? epoch(comentarios[String(idBitrix)])
          : null
        var referenciaMs = ultimoComentarioMs !== null ? ultimoComentarioMs : atividadeMs
        var diasParada =
          aberta && referenciaMs ? Math.floor((agora - referenciaMs) / 86400000) : null

        var aging = null
        var faixa = ''
        if (aberta) {
          aging = criadaMs ? hojeDia - diaLocal(criadaMs) : null
          if (prazoMs === null) faixa = 'sem_prazo'
          else if (aging === null || aging <= 30) faixa = '0-30'
          else if (aging <= 90) faixa = '31-90'
          else faixa = '>90'
        }

        var aderente = null
        if (fechadaMs !== null && prazoMs !== null) aderente = fechadaMs <= prazoMs

        $app
          .db()
          .newQuery(sqlUpsert)
          .bind({
            id: $security.randomString(15),
            id_bitrix: idBitrix,
            projeto_group_id: tarefa.__projeto,
            projeto_nome: tarefa.__projetoNome,
            titulo: texto(campo(tarefa, ['TITLE', 'title'])),
            status: status === null ? 0 : status,
            status_rotulo: STATUS_ROTULO[status] || '',
            prazo: sqlDat(prazoMs),
            criada_em: sqlDat(criadaMs),
            fechada_em: sqlDat(fechadaMs),
            atividade_em: sqlDat(atividadeMs),
            responsavel_id: respId === null ? 0 : respId,
            responsavel_nome: nomes[String(respId)] || '',
            tem_descricao: descricao.length > 0 ? 1 : 0,
            comentarios_total: comentariosTotal === null ? 0 : comentariosTotal,
            ultimo_comentario_em: sqlDat(ultimoComentarioMs),
            comentarios_verificados_em: sqlDat(agora),
            aging_dias: aging === null ? 0 : aging,
            faixa_aging: faixa,
            aberta: aberta ? 1 : 0,
            ja_fechou: jaFechou ? 1 : 0,
            reaberta: reaberta ? 1 : 0,
            aderente_prazo: aderente === true ? 1 : 0,
            dias_parada: diasParada === null ? 0 : diasParada,
            snapshot_em: sqlDat(agora),
            created: sqlDat(agora),
            updated: sqlDat(agora),
          })
          .execute()
        gravadas++
      }

      // ---------- serie historica: por projeto + consolidado ----------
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
        var gidG = grupos[g].gid
        var abertas = 0
        var wip = 0
        var a30 = 0
        var a90 = 0
        var a900 = 0
        var semPrazo = 0
        var semDesc = 0
        var criadasSemana = 0
        var fechadasSemana = 0
        var paradas = 0
        var reabertasQtd = 0
        var leadTimes = []
        var aderentes = 0
        var comPrazo = 0
        var porResp = {}
        for (var w = 0; w < todasTarefas.length; w++) {
          var s = todasTarefas[w]
          if (gidG !== 0 && s.__projeto !== gidG) continue
          var stt = inteiro(campo(s, ['STATUS', 'status']))
          var pz = epoch(campo(s, ['DEADLINE', 'deadline']))
          var cr = epoch(campo(s, ['CREATED_DATE', 'createdDate']))
          var fe = epoch(campo(s, ['CLOSED_DATE', 'closedDate']))
          var at = epoch(campo(s, ['ACTIVITY_DATE', 'activityDate']))
          var ds = texto(campo(s, ['DESCRIPTION', 'description']))
            .replace(/<[^>]*>/g, ' ')
            .trim()
          var rid2 = inteiro(campo(s, ['RESPONSIBLE_ID', 'responsibleId']))
          if (stt !== 5) {
            abertas++
            if (stt === 2 || stt === 3 || stt === 4) wip++
            if (fe !== null) reabertasQtd++
            if (pz === null) semPrazo++
            else if (cr !== null) {
              var idade = hojeDia - diaLocal(cr)
              if (idade <= 30) a30++
              else if (idade <= 90) a90++
              else a900++
            } else a30++
            if (ds.length === 0) semDesc++
            if (at !== null && agora - at > 30 * 86400000) paradas++
            porResp[String(rid2)] = (porResp[String(rid2)] || 0) + 1
          } else if (fe !== null) {
            if (cr !== null) leadTimes.push((fe - cr) / 86400000)
            if (pz !== null) {
              comPrazo++
              if (fe <= pz) aderentes++
            }
          }
          if (cr !== null && agora - cr <= 7 * 86400000) criadasSemana++
          if (fe !== null && agora - fe <= 7 * 86400000) fechadasSemana++
        }
        var maiorQtd = 0
        var maiorNome = ''
        var chaves = Object.keys(porResp)
        for (var k2 = 0; k2 < chaves.length; k2++) {
          if (porResp[chaves[k2]] > maiorQtd) {
            maiorQtd = porResp[chaves[k2]]
            maiorNome = nomes[chaves[k2]] || 'Usuário ' + chaves[k2]
          }
        }
        var lead = mediana(leadTimes)
        var ader = pct(aderentes, comPrazo)
        var desc = pct(semDesc, abertas)
        var conc = pct(maiorQtd, abertas)
        $app
          .db()
          .newQuery(sqlSnap)
          .bind({
            id: $security.randomString(15),
            data: diaSem,
            gid: gidG,
            nome: grupos[g].nome,
            abertas: abertas,
            wip: wip,
            criadas_semana: criadasSemana,
            fechadas_semana: fechadasSemana,
            throughput: fechadasSemana,
            backlog_delta: criadasSemana - fechadasSemana,
            lead_time: lead === null ? 0 : Math.round(lead * 10) / 10,
            aderencia: ader === null ? 0 : ader,
            a30: a30,
            a90: a90,
            a900: a900,
            semprazo: semPrazo,
            semdesc: desc === null ? 0 : desc,
            concentracao: conc === null ? 0 : conc,
            maior: maiorNome,
            paradas: paradas,
            reabertas: reabertasQtd,
            agora: sqlDat(agora),
          })
          .execute()
      }

      // ---------- carga por responsavel ----------
      var sqlResp =
        'INSERT INTO bhc_responsaveis (id, bitrix_id, nome, projeto_group_id, abertas, vencidas, fechadas_30d, total, idade_mediana_abertas, created, updated) ' +
        'VALUES ({:id}, {:bitrix_id}, {:nome}, {:gid}, {:abertas}, {:vencidas}, {:fechadas30}, {:total}, {:idade}, {:agora}, {:agora}) ' +
        'ON CONFLICT(bitrix_id, projeto_group_id) DO UPDATE SET nome = excluded.nome, abertas = excluded.abertas, vencidas = excluded.vencidas, fechadas_30d = excluded.fechadas_30d, total = excluded.total, idade_mediana_abertas = excluded.idade_mediana_abertas, updated = excluded.updated'

      var porRespProj = {}
      for (var i5 = 0; i5 < todasTarefas.length; i5++) {
        var tt = todasTarefas[i5]
        var st5 = inteiro(campo(tt, ['STATUS', 'status']))
        var rid5 = inteiro(campo(tt, ['RESPONSIBLE_ID', 'responsibleId']))
        var fe5 = epoch(campo(tt, ['CLOSED_DATE', 'closedDate']))
        var pz5 = epoch(campo(tt, ['DEADLINE', 'deadline']))
        var cr5 = epoch(campo(tt, ['CREATED_DATE', 'createdDate']))
        var alvos = [tt.__projeto, 0]
        for (var ai = 0; ai < alvos.length; ai++) {
          var ch = String(rid5) + '|' + alvos[ai]
          if (!porRespProj[ch]) {
            porRespProj[ch] = {
              rid: rid5,
              gid: alvos[ai],
              abertas: 0,
              vencidas: 0,
              fechadas30: 0,
              total: 0,
              idades: [],
            }
          }
          var reg = porRespProj[ch]
          reg.total++
          if (st5 !== 5) {
            reg.abertas++
            if (pz5 !== null && pz5 < agora) reg.vencidas++
            if (cr5 !== null) reg.idades.push(hojeDia - diaLocal(cr5))
          } else if (fe5 !== null && agora - fe5 <= 30 * 86400000) {
            reg.fechadas30++
          }
        }
      }
      var chavesResp = Object.keys(porRespProj)
      for (var i6 = 0; i6 < chavesResp.length; i6++) {
        var r6 = porRespProj[chavesResp[i6]]
        var med = mediana(r6.idades)
        $app
          .db()
          .newQuery(sqlResp)
          .bind({
            id: $security.randomString(15),
            bitrix_id: r6.rid === null ? 0 : r6.rid,
            nome: nomes[String(r6.rid)] || 'Usuário ' + r6.rid,
            gid: r6.gid,
            abertas: r6.abertas,
            vencidas: r6.vencidas,
            fechadas30: r6.fechadas30,
            total: r6.total,
            idade: med === null ? 0 : Math.round(med),
            agora: sqlDat(agora),
          })
          .execute()
      }

      // ---------- contadores dos projetos ----------
      for (var i7 = 0; i7 < PROJETOS.length; i7++) {
        var listaP = porProjeto[PROJETOS[i7].gid] || []
        var abertasP = 0
        for (var i8 = 0; i8 < listaP.length; i8++) {
          if (inteiro(campo(listaP[i8], ['STATUS', 'status'])) !== 5) abertasP++
        }
        $app
          .db()
          .newQuery(
            'UPDATE bhc_projetos SET tarefas_total = {:total}, abertas = {:abertas}, ultima_sync = {:agora}, updated = {:agora} WHERE group_id = {:gid}',
          )
          .bind({
            total: listaP.length,
            abertas: abertasP,
            gid: PROJETOS[i7].gid,
            agora: sqlDat(agora),
          })
          .execute()
      }

      resultado.ok = true
      resultado.tarefas_lidas = gravadas
      resultado.mensagem = 'Sincronizacao concluida: ' + gravadas + ' tarefas lidas do Bitrix.'
      registrar('ok', resultado.mensagem, gravadas, PROJETOS.length)
    } catch (err) {
      resultado.ok = false
      resultado.mensagem = 'Falha na sincronizacao: ' + String(err)
      $app.logger().error('bhc sync falhou', 'erro', String(err))
      registrar('erro', resultado.mensagem, resultado.tarefas_lidas, resultado.projetos)
    }
    return resultado
  })()
})
