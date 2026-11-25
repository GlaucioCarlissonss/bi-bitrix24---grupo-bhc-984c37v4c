// Rota de evento: o Bitrix24 avisa que UMA tarefa mudou, e so essa linha e
// atualizada aqui.
//
// Por que esta rota existe separada da ingestao em lote:
// a ingestao recalcula o dia inteiro (e agora recalcula da tabela, o que e caro).
// Um evento chega dezenas de vezes por hora; se cada evento disparasse o recalculo
// completo, o banco viraria gargalo no meio do horario comercial.
// Entao: evento -> atualiza a linha e atualiza bhc_projetos. O retrato do dia
// continua sendo trabalho da rotina diaria das 03:00. Sao ritmos diferentes.
//
// O que o Bitrix manda (webhook de saida, x-www-form-urlencoded):
//   event=ONTASKUPDATE&data[FIELDS_AFTER][ID]=101603&auth[application_token]=...
// e no delete: data[FIELDS_BEFORE][ID]
//
// Resposta sempre 200 para o Bitrix nao reenfileirar; o motivo vai no corpo.
//
// ARMADILHA DO JSVM: o callback roda em outro pool de VM — nenhuma funcao ou
// variavel declarada fora dele e visivel. Tudo aqui dentro, por obrigacao.
routerAdd('POST', '/backend/v1/bhc-evento', (e) => {
  var req = e.request

  function tokenDoPedido() {
    var t = ''
    try {
      t = req.header.get('X-Bhc-Token') || ''
    } catch (err) {
      t = ''
    }
    if (!t) {
      try {
        t = req.formValue('token') || ''
      } catch (err2) {
        t = ''
      }
    }
    return String(t || '')
  }

  var corrigido = false
  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (err) {
    corpo = {}
  }

  var dados = corpo['data'] || {}
  var depois = dados['FIELDS_AFTER'] || dados['FIELDS'] || {}
  var antes = dados['FIELDS_BEFORE'] || {}
  var evento = String(corpo['event'] || corpo['EVENT'] || '')
  var idTexto = depois['ID'] || antes['ID'] || corpo['id'] || corpo['ID'] || ''
  var auth = corpo['auth'] || {}

  // o token pode vir no header, no form ou no application_token do proprio Bitrix
  var recebido = tokenDoPedido()
  if (!recebido) recebido = String(auth['application_token'] || '')

  var esperado = $secrets.get('BHC_WEBHOOK_TOKEN') || ''
  // falha fechada: sem segredo configurado a rota nao aceita nada
  if (!esperado || recebido !== esperado) {
    $app.logger().warn('bhc evento recusado', 'motivo', esperado ? 'token' : 'sem-segredo')
    return e.json(401, { ok: false, mensagem: 'Token de evento invalido.' })
  }

  function resposta(m, extra) {
    var o = { ok: true }
    for (var k in m) o[k] = m[k]
    if (extra) for (var k2 in extra) o[k2] = extra[k2]
    return o
  }

  var idBitrix = parseInt(String(idTexto), 10)
  if (!idBitrix || isNaN(idBitrix)) {
    return e.json(200, { ok: false, mensagem: 'Evento sem ID de tarefa.', evento: evento })
  }

  // ---------- EXCLUSAO: marca, nao apaga ----------
  if (evento.toUpperCase().indexOf('DELETE') >= 0) {
    try {
      var achou = $app.findRecordsByFilter('bhc_tarefas', 'id_bitrix = {:i}', '', 1, 0, {
        i: idBitrix,
      })
      if (achou.length) {
        var r = achou[0]
        r.set('removida', true)
        r.set('removida_em', new Date().toISOString().replace('T', ' '))
        r.set('aberta', false)
        $app.save(r)
        $app.logger().info('bhc evento delete', 'id_bitrix', idBitrix)
        return e.json(200, { ok: true, acao: 'marcada_removida', id_bitrix: idBitrix })
      }
    } catch (err) {
      $app.logger().error('bhc evento delete falhou', 'erro', String(err))
    }
    return e.json(200, { ok: true, acao: 'delete-sem-registro', id_bitrix: idBitrix })
  }

  // ---------- CRIACAO/ALTERACAO: le no Bitrix e faz upsert da linha ----------
  var WEBHOOK = $secrets.get('BHC_BITRIX_WEBHOOK') || ''
  if (!WEBHOOK) {
    return e.json(200, {
      ok: false,
      mensagem: 'BHC_BITRIX_WEBHOOK nao configurado.',
      id_bitrix: idBitrix,
    })
  }

  var tarefa = null
  try {
    var resp = $http.send({
      url: WEBHOOK + 'tasks.task.get.json?id=' + idBitrix,
      method: 'GET',
      timeout: 20,
    })
    if (resp.statusCode !== 200) {
      $app.logger().warn('bhc evento: bitrix ' + resp.statusCode, 'id', idBitrix)
      return e.json(200, {
        ok: false,
        mensagem: 'Bitrix respondeu ' + resp.statusCode,
        id_bitrix: idBitrix,
      })
    }
    var corpoB = resp.json || {}
    var res = corpoB.result || {}
    tarefa = res.task || null
  } catch (err3) {
    $app.logger().error('bhc evento: falha ao ler bitrix', 'erro', String(err3))
    return e.json(200, { ok: false, mensagem: 'Falha ao ler o Bitrix.', id_bitrix: idBitrix })
  }

  function limpa(v) {
    if (v === null || v === undefined) return ''
    return String(v)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }
  function msDe(v) {
    if (v === null || v === undefined || v === '') return null
    var t = new Date(String(v).replace(' ', 'T')).getTime()
    if (isNaN(t)) t = new Date(v).getTime()
    return isNaN(t) ? null : t
  }

  if (!tarefa) {
    // sumiu do Bitrix entre o evento e a leitura -> trata como removida
    try {
      var a2 = $app.findRecordsByFilter('bhc_tarefas', 'id_bitrix = {:i}', '', 1, 0, {
        i: idBitrix,
      })
      if (a2.length) {
        a2[0].set('removida', true)
        a2[0].set('aberta', false)
        a2[0].set('removida_em', new Date().toISOString().replace('T', ' '))
        $app.save(a2[0])
        return e.json(200, { ok: true, acao: 'marcada_removida', id_bitrix: idBitrix })
      }
    } catch (err4) {}
    return e.json(200, {
      ok: false,
      mensagem: 'Tarefa nao encontrada no Bitrix.',
      id_bitrix: idBitrix,
    })
  }

  var gid = parseInt(String(tarefa.groupId || tarefa.GROUP_ID || 0), 10)
  if (!gid) {
    // fora dos projetos monitorados: ignorar e o comportamento correto
    return e.json(200, { ok: true, acao: 'ignorada-sem-projeto', id_bitrix: idBitrix })
  }

  var st = parseInt(String(tarefa.status || 0), 10)
  var ROTULO = {
    1: 'Nova',
    2: 'Pendente',
    3: 'Em andamento',
    4: 'Quase concluída',
    5: 'Concluída',
    6: 'Adiada',
    7: 'Recusada',
  }
  var rid = parseInt(String(tarefa.responsibleId || 0), 10)
  var nomeResp = ''
  try {
    if (tarefa.responsible && tarefa.responsible.name) nomeResp = limpa(tarefa.responsible.name)
  } catch (errN) {
    nomeResp = ''
  }

  var col = $app.findCollectionByNameOrId('bhc_tarefas')
  var existente = null
  try {
    var ach = $app.findRecordsByFilter('bhc_tarefas', 'id_bitrix = {:i}', '', 1, 0, { i: idBitrix })
    if (ach.length) existente = ach[0]
  } catch (err5) {}

  var reg = existente || new Record(col)
  if (!existente) reg.set('id_bitrix', idBitrix)
  reg.set('projeto_group_id', gid)
  reg.set('titulo', limpa(tarefa.title))
  reg.set('status', st)
  reg.set('status_rotulo', ROTULO[st] || '')
  reg.set('prazo', tarefa.deadline || null)
  reg.set('criada_em', tarefa.createdDate || null)
  reg.set('fechada_em', tarefa.closedDate || null)
  reg.set('atividade_em', tarefa.activityDate || null)
  reg.set('responsavel_id', rid)
  reg.set('tem_descricao', limpa(tarefa.description).length > 0)
  reg.set('snapshot_em', new Date().toISOString().replace('T', ' '))
  reg.set('removida', false)

  // nome do projeto: vem da tabela de projetos (o evento nao traz)
  try {
    var proj = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, { g: gid })
    if (proj.length) reg.set('projeto_nome', proj[0].getString('nome'))
  } catch (err6) {}

  // nome do responsavel: usa o que veio; se faltou, pergunta ao Bitrix
  if (nomeResp) {
    reg.set('responsavel_nome', nomeResp)
  } else if (!existente || !existente.getString('responsavel_nome')) {
    if (rid) {
      try {
        var u = $http.send({ url: WEBHOOK + 'user.get.json?id=' + rid, method: 'GET', timeout: 15 })
        var us = (u.json && u.json.result) || []
        if (us.length) reg.set('responsavel_nome', limpa(us[0].NAME + ' ' + us[0].LAST_NAME))
      } catch (err7) {}
    }
  }

  // aging e faixa recalculados aqui: a linha precisa ficar coerente na hora
  var hoje = Math.floor((Date.now() - 3 * 3600 * 1000) / 86400000)
  var crMs = msDe(tarefa.createdDate)
  var pzMs = msDe(tarefa.deadline)
  var feMs = msDe(tarefa.closedDate)
  var aging = crMs !== null ? hoje - Math.floor((crMs - 3 * 3600 * 1000) / 86400000) : 0
  var aberta = st !== 5
  var faixa = ''
  if (aberta) {
    if (pzMs === null) faixa = 'sem_prazo'
    else if (aging <= 30) faixa = '0-30'
    else if (aging <= 90) faixa = '31-90'
    else faixa = '>90'
  }
  reg.set('aberta', aberta)
  reg.set('aging_dias', aging)
  reg.set('faixa_aging', faixa)
  reg.set('ja_fechou', feMs !== null)
  reg.set('reaberta', feMs !== null && aberta)
  reg.set('aderente_prazo', feMs !== null && pzMs !== null && feMs <= pzMs)

  try {
    $app.save(reg)
  } catch (err8) {
    $app.logger().error('bhc evento: falha ao gravar', 'erro', String(err8))
    return e.json(200, {
      ok: false,
      mensagem: 'Falha ao gravar: ' + String(err8),
      id_bitrix: idBitrix,
    })
  }

  // contadores do projeto: ajuste barato, sem recalcular o dia
  try {
    var achP = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, { g: gid })
    var totalG = (
      $app.findRecordsByFilter(
        'bhc_tarefas',
        'projeto_group_id = {:g} && removida != true',
        '',
        1,
        0,
        {
          g: gid,
        },
      ) || []
    ).length
    var abertasG = (
      $app.findRecordsByFilter(
        'bhc_tarefas',
        'projeto_group_id = {:g} && aberta = true && removida != true',
        '',
        1,
        0,
        { g: gid },
      ) || []
    ).length
    // findRecordsByFilter com limit 1 nao conta; usa count
    totalG = $app.countRecords('bhc_tarefas', 'projeto_group_id = {:g} && removida != true', {
      g: gid,
    })
    abertasG = $app.countRecords(
      'bhc_tarefas',
      'projeto_group_id = {:g} && aberta = true && removida != true',
      { g: gid },
    )
    if (achP.length) {
      var pReg = achP[0]
      pReg.set('tarefas_total', totalG)
      pReg.set('abertas', abertasG)
      pReg.set('ultima_sync', new Date().toISOString().replace('T', ' '))
      $app.save(pReg)
    }
  } catch (err9) {
    $app.logger().warn('bhc evento: contadores do projeto', 'erro', String(err9))
  }

  $app.logger().info('bhc evento aplicado', 'id_bitrix', idBitrix, 'evento', evento)
  return e.json(200, {
    ok: true,
    acao: existente ? 'atualizada' : 'criada',
    id_bitrix: idBitrix,
    grupo: gid,
  })
})
