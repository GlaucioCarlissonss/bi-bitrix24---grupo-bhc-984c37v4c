// Rota de evento: recebe UMA tarefa ja lida (ou um aviso de exclusao) e aplica
// so aquela linha. Nao recalcula o dia, nao le o Bitrix, nao guarda credencial
// do Bitrix.
//
// POR QUE ASSIM — e nao lendo o Bitrix aqui dentro:
// ler o Bitrix nesta rota exigiria guardar o webhook do portal (user 1, escopo
// total) como segredo do app. O N8N JA TEM essa credencial configurada, entao
// ele e o lugar certo para enriquecer o evento (o Bitrix manda so o ID) e para
// mandar o dado pronto. O painel continua recebendo apenas dado lido, por token.
//
// O QUE ESTA ROTA NAO FAZ: snapshot. O retrato do dia e trabalho da rotina das
// 03:00. Misturar os dois ritmos foi o defeito que apagou o numero do dia em
// 24/11/2026 (ver bhc_ingest.js). Evento chega dezenas de vezes por hora.
//
// Payload aceito (JSON, header X-Bhc-Token ou campo "token"):
//   { "tarefas": [ {...campos crus do Bitrix...} ] }   -> upsert
//   { "evento": "ONTASKDELETE", "id_bitrix": 101603 }  -> marca removida
//
// ARMADILHA DO JSVM: o callback roda em outro pool de VM — nada declarado fora
// dele existe em tempo de execucao. Tudo inline.
routerAdd('POST', '/backend/v1/bhc-evento', (e) => {
  function tokenDoPedido() {
    var t = ''
    try {
      t = e.request.header.get('X-Bhc-Token') || ''
    } catch (err) {
      t = ''
    }
    return String(t || '')
  }

  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (err) {
    return e.json(400, { ok: false, mensagem: 'Corpo invalido: esperado JSON.' })
  }

  var recebido = tokenDoPedido()
  if (!recebido) recebido = String(corpo['token'] || '')
  var esperado = $secrets.get('BHC_EVENTO_TOKEN') || ''
  // falha fechada: sem segredo configurado a rota nao aceita nada
  if (!esperado || recebido !== esperado) {
    $app.logger().warn('bhc evento recusado', 'motivo', esperado ? 'token' : 'sem-segredo')
    return e.json(401, { ok: false, mensagem: 'Token de evento invalido.' })
  }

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
  function limpa(v) {
    if (v === null || v === undefined) return ''
    return String(v)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }
  function inteiro(v) {
    if (v === null || v === undefined || v === '') return null
    var n = parseInt(String(v), 10)
    return isNaN(n) ? null : n
  }
  function campo(o, nomes) {
    for (var i = 0; i < nomes.length; i++) {
      var v = o[nomes[i]]
      if (v !== undefined && v !== null && v !== '') return v
    }
    return null
  }

  var agora = Date.now()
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

  // ---------- EXCLUSAO: marca, nao apaga ----------
  var evento = String(corpo['evento'] || corpo['event'] || '').toUpperCase()
  var ehDelete = evento.indexOf('DELETE') >= 0
  var idAvulso = inteiro(corpo['id_bitrix'] || corpo['id'] || corpo['ID'])

  if (ehDelete || (!corpo['tarefas'] && idAvulso)) {
    var alvo = idAvulso
    if (ehDelete && !alvo) {
      var dadosD = corpo['data'] || {}
      var dd = dadosD['FIELDS_BEFORE'] || dadosD['FIELDS_AFTER'] || {}
      alvo = inteiro(dd['ID'])
    }
    if (!alvo) {
      return e.json(200, { ok: false, mensagem: 'Exclusao sem ID de tarefa.' })
    }
    try {
      var achou = $app.findRecordsByFilter('bhc_tarefas', 'id_bitrix = {:i}', '', 1, 0, { i: alvo })
      if (achou.length) {
        var r = achou[0]
        var gidDel = r.getInt('projeto_group_id')
        r.set('removida', true)
        r.set('removida_em', sqlDat(agora))
        r.set('aberta', false)
        $app.save(r)
        // contadores do projeto: barato, sem recalcular o dia
        try {
          var pD = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, {
            g: gidDel,
          })
          if (pD.length) {
            pD[0].set(
              'tarefas_total',
              $app.countRecords('bhc_tarefas', 'projeto_group_id = {:g} && removida != true', {
                g: gidDel,
              }),
            )
            pD[0].set(
              'abertas',
              $app.countRecords(
                'bhc_tarefas',
                'projeto_group_id = {:g} && aberta = true && removida != true',
                { g: gidDel },
              ),
            )
            pD[0].set('ultima_sync', sqlDat(agora))
            $app.save(pD[0])
          }
        } catch (errP) {}
        $app.logger().info('bhc evento delete', 'id_bitrix', alvo)
        return e.json(200, { ok: true, acao: 'marcada_removida', id_bitrix: alvo })
      }
    } catch (err) {
      $app.logger().error('bhc evento delete falhou', 'erro', String(err))
    }
    return e.json(200, { ok: true, acao: 'delete-sem-registro', id_bitrix: alvo })
  }

  // ---------- CRIACAO/ALTERACAO: uma linha ----------
  var brutas = corpo['tarefas'] || corpo['tasks'] || (corpo['tarefa'] ? [corpo['tarefa']] : null)
  if (!Array.isArray(brutas) || !brutas.length) {
    return e.json(400, { ok: false, mensagem: 'Nenhuma tarefa no lote (campo "tarefas").' })
  }

  var nomesProjeto = {}
  var projetosP = corpo['projetos'] || []
  for (var ipj = 0; ipj < projetosP.length; ipj++) {
    var gidP = inteiro(projetosP[ipj].group_id || projetosP[ipj].GROUP_ID)
    var nomeP = limpa(projetosP[ipj].nome || projetosP[ipj].NAME)
    if (gidP !== null && nomeP) nomesProjeto[String(gidP)] = nomeP
  }

  var aplicadas = 0
  var ignoradas = 0
  var acoes = { criadas: 0, atualizadas: 0 }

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

  try {
    for (var i = 0; i < brutas.length; i++) {
      var b = brutas[i]
      var idB = inteiro(campo(b, ['id_bitrix', 'id', 'ID', 'taskId']))
      var gid = inteiro(campo(b, ['projeto_group_id', 'group_id', 'GROUP_ID']))
      if (!idB || gid === null) {
        ignoradas++
        continue
      }
      var st = inteiro(campo(b, ['status', 'STATUS']))
      var pz = msDe(campo(b, ['prazo', 'DEADLINE', 'deadline']))
      var cr = msDe(campo(b, ['criada_em', 'CREATED_DATE', 'createdDate']))
      var fe = msDe(campo(b, ['fechada_em', 'CLOSED_DATE', 'closedDate']))
      var at = msDe(campo(b, ['atividade_em', 'ACTIVITY_DATE', 'activityDate']))
      var uc = msDe(campo(b, ['ultimo_comentario_em', 'ultimoComentarioEm']))
      var rid = inteiro(campo(b, ['responsavel_id', 'RESPONSIBLE_ID', 'responsibleId']))
      var descr = limpa(campo(b, ['descricao', 'DESCRIPTION', 'description']))
      var nomeResp = limpa(campo(b, ['responsavel_nome', 'RESPONSIBLE_NAME', 'responsavelNome']))
      var ct = inteiro(campo(b, ['comentarios_total', 'COMMENTS_COUNT', 'commentsCount']))

      var statusV = st === null ? 0 : st
      var aberta = statusV !== 5
      var aging = cr !== null ? hojeDia - diaLocal(cr) : 0
      var faixa = ''
      if (aberta) {
        if (pz === null) faixa = 'sem_prazo'
        else if (aging <= 30) faixa = '0-30'
        else if (aging <= 90) faixa = '31-90'
        else faixa = '>90'
      }
      var ref = uc !== null ? uc : at
      var parada = aberta && ref !== null ? Math.floor((agora - ref) / 86400000) : 0

      var jaExistia = false
      try {
        var achE = $app.findRecordsByFilter('bhc_tarefas', 'id_bitrix = {:i}', '', 1, 0, { i: idB })
        jaExistia = achE.length > 0
      } catch (errE) {}

      var gidNome =
        limpa(campo(b, ['projeto_nome', 'projetoNome'])) || nomesProjeto[String(gid)] || ''
      if (!gidNome) {
        try {
          var pN = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, { g: gid })
          if (pN.length) gidNome = pN[0].getString('nome')
        } catch (errN) {}
      }

      $app
        .db()
        .newQuery(sqlUpsert)
        .bind({
          id: $security.randomString(15),
          id_bitrix: idB,
          projeto_group_id: gid,
          projeto_nome: gidNome,
          titulo: limpa(campo(b, ['titulo', 'TITLE', 'title'])),
          status: statusV,
          status_rotulo: ROTULO[statusV] || '',
          prazo: sqlDat(pz),
          criada_em: sqlDat(cr),
          fechada_em: sqlDat(fe),
          atividade_em: sqlDat(at),
          responsavel_id: rid === null ? 0 : rid,
          responsavel_nome: nomeResp,
          tem_descricao: descr.length > 0 ? 1 : 0,
          comentarios_total: ct === null ? 0 : ct,
          ultimo_comentario_em: sqlDat(uc),
          comentarios_verificados_em: sqlDat(agora),
          aging_dias: aging,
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

      if (jaExistia) acoes.atualizadas++
      else acoes.criadas++
      aplicadas++

      // contadores do projeto
      try {
        var achP = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, { g: gid })
        if (achP.length) {
          var pReg = achP[0]
          pReg.set(
            'tarefas_total',
            $app.countRecords('bhc_tarefas', 'projeto_group_id = {:g} && removida != true', {
              g: gid,
            }),
          )
          pReg.set(
            'abertas',
            $app.countRecords(
              'bhc_tarefas',
              'projeto_group_id = {:g} && aberta = true && removida != true',
              {
                g: gid,
              },
            ),
          )
          if (gidNome) pReg.set('nome', gidNome)
          pReg.set('ultima_sync', sqlDat(agora))
          $app.save(pReg)
        }
      } catch (errC) {
        $app.logger().warn('bhc evento contadores', 'erro', String(errC))
      }
    }
  } catch (errW) {
    $app.logger().error('bhc evento falhou', 'erro', String(errW))
    return e.json(200, {
      ok: false,
      mensagem: 'Falha ao aplicar: ' + String(errW),
      aplicadas: aplicadas,
    })
  }

  $app.logger().info('bhc evento aplicado', 'n', aplicadas, 'ignoradas', ignoradas)
  return e.json(200, {
    ok: true,
    acao: 'aplicada',
    aplicadas: aplicadas,
    criadas: acoes.criadas,
    atualizadas: acoes.atualizadas,
    ignoradas: ignoradas,
    atualizado_em: sqlDat(agora),
  })
})
