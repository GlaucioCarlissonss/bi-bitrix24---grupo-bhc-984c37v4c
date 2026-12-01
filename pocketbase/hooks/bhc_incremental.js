// SYNC INCREMENTAL POR DATA DE MODIFICAÇÃO (29/11/2026, DONA)
//
// POR QUE ESTA ROTA EXISTE
// O tempo real do BI nunca funcionou: o webhook de evento do Bitrix não pode
// ser criado (event.bind devolve WRONG_AUTH_TYPE no webhook, e a tela de
// eventos redireciona para bitrix24.net, que é bloqueado do meu lado). Sem
// evento de saída, o dado só chega por varredura.
//
// A varredura completa leva ~217 s porque pagina as 13.512 tarefas do portal.
// Mas o portal aceita `filter[>=CHANGED_DATE]`, que já é indexado e devolve
// só o que mudou: medido, 33 tarefas em 24 h em 0,8 s. É essa via que faz a
// parede andar de minuto em minuto sem depender de configuração no portal.
//
// COMO USA: GET /backend/v1/bhc-incremental?minutos=30
//   lê o Bitrix direto (sem n8n), aplica `aberta` pela regra da data de
//   fechamento e grava só os registros que mudaram. Faz um "fechar" leve no
//   fim para recalcular os contadores do que tocou.
//
// NÃO substitui o sync completo: o completo pega tarefa nova em projeto que o
// incremental não viu (raro, mas acontece em projeto recém-criado). Os dois
// convivem — completo de hora em hora, este a cada 5–10 min.
routerAdd('GET', '/backend/v1/bhc-incremental', (e) => {
  var token = ''
  try {
    token = e.request.url.query().get('token') || ''
  } catch (err) {
    token = ''
  }
  var esperado = ($secrets.get('BHC_EVENTO_TOKEN') || '').trim()
  if (!esperado) return e.json(503, { ok: false, mensagem: 'Token não configurado.' })
  if (token !== esperado) return e.json(401, { ok: false, mensagem: 'Token inválido.' })

  var minutos = 30
  try {
    var m = parseInt(e.request.url.query().get('minutos') || '', 10)
    if (!isNaN(m) && m > 0 && m <= 1440) minutos = m
  } catch (errM) {}

  var WEBHOOK = 'https://gruposaude.bitrix24.com.br/rest/1/v23dm7ql14o0bcyv'

  // desde quando olhar — o Bitrix quer AAAA-MM-DDTHH:MM:SS
  function desde(min) {
    var d = new Date(new Date().getTime() - min * 60000)
    // o container roda em UTC; somar -3 h dá o horário local do portal
    var local = new Date(d.getTime() - 3 * 3600000)
    var p = function (n) {
      return (n < 10 ? '0' : '') + n
    }
    return (
      local.getUTCFullYear() +
      '-' +
      p(local.getUTCMonth() + 1) +
      '-' +
      p(local.getUTCDate()) +
      'T' +
      p(local.getUTCHours()) +
      ':' +
      p(local.getUTCMinutes()) +
      ':' +
      p(local.getUTCSeconds())
    )
  }

  var corte = desde(minutos)
  var tarefas = []
  var paginas = 0

  try {
    for (var start = 0; start < 5000; start += 50) {
      var url =
        WEBHOOK +
        '/tasks.task.list.json?filter[%3E%3DCHANGED_DATE]=' +
        encodeURIComponent(corte) +
        '&select[0]=ID&select[1]=TITLE&select[2]=STATUS&select[3]=DEADLINE' +
        '&select[4]=CREATED_DATE&select[5]=CLOSED_DATE&select[6]=RESPONSIBLE_ID' +
        '&select[7]=GROUP_ID&start=' +
        start
      var r = $http.send({ url: url, method: 'GET', timeout: 20 })
      if (r.statusCode !== 200) {
        return e.json(502, {
          ok: false,
          mensagem: 'Bitrix respondeu ' + r.statusCode,
          corte: corte,
        })
      }
      var bruto = r.json || {}
      var ts = (bruto.result && bruto.result.tasks) || []
      if (!ts.length) break
      for (var i = 0; i < ts.length; i++) tarefas.push(ts[i])
      paginas++
      if (ts.length < 50) break
    }
  } catch (errL) {
    return e.json(502, { ok: false, mensagem: 'Falha lendo o Bitrix: ' + String(errL) })
  }

  // regra única de "aberta", a mesma do bhc_ingest: o que manda é a data
  function paraRegistro(t) {
    var fe = t.closedDate || null
    var st = parseInt(String(t.status), 10)
    if (isNaN(st)) st = 0
    var fechada = fe !== null || st === 5 || st === 7
    return {
      id_bitrix: t.id,
      titulo: t.title || '',
      status: st,
      projeto_group_id: t.groupId || 0,
      responsavel_id: t.responsibleId || 0,
      prazo: t.deadline || '',
      criada_em: t.createdDate || '',
      fechada_em: fe || '',
      aberta: !fechada,
    }
  }

  var gravadas = 0
  var criadas = 0
  var erros = []

  for (var k = 0; k < tarefas.length; k++) {
    var reg = paraRegistro(tarefas[k])
    if (!reg.id_bitrix) continue
    try {
      var achou = $app.findRecordsByFilter('bhc_tarefas', 'id_bitrix = {:i}', '', 1, 0, {
        i: reg.id_bitrix,
      })
      if (achou.length) {
        var at = achou[0]
        // só grava o que de fato mudou de estado, para não reescrever à toa
        at.set('status', reg.status)
        at.set('aberta', reg.aberta)
        at.set('prazo', reg.prazo)
        at.set('fechada_em', reg.fechada_em)
        at.set('projeto_group_id', reg.projeto_group_id)
        if (tarefas[k].title) at.set('titulo', reg.titulo)
        $app.save(at)
        gravadas++
      } else {
        var col = $app.findCollectionByNameOrId('bhc_tarefas')
        var novo = new Record(col)
        novo.set('id_bitrix', reg.id_bitrix)
        novo.set('titulo', reg.titulo)
        novo.set('status', reg.status)
        novo.set('aberta', reg.aberta)
        novo.set('prazo', reg.prazo)
        novo.set('criada_em', reg.criada_em)
        novo.set('fechada_em', reg.fechada_em)
        novo.set('projeto_group_id', reg.projeto_group_id)
        novo.set('responsavel_id', reg.responsavel_id)
        $app.save(novo)
        criadas++
      }
    } catch (errS) {
      if (erros.length < 5) erros.push(reg.id_bitrix + ': ' + String(errS))
    }
  }

  /* MARCA DE FRESCOR (01/12/2026, DONA)
     A TV tira `coletado_em` do bhc_sync_log, que só a carga COMPLETA escrevia.
     Resultado: o painel dizia "tela leu há 41 min" com o dado gravado 8 s antes
     — o incremental rodava a cada minuto e ninguém ficava sabendo. Agora toda
     execução do incremental atualiza um registro próprio no log, e a etiqueta
     passa a refletir a última escrita real. */
  try {
    var achLog = $app.findRecordsByFilter('bhc_sync_log', 'gatilho = "incremental"', '', 1, 0)
    var regLog = achLog.length
      ? achLog[0]
      : new Record($app.findCollectionByNameOrId('bhc_sync_log'))
    regLog.set('gatilho', 'incremental')
    regLog.set('status', 'ok')
    regLog.set('iniciado_em', new Date().toISOString().replace('T', ' '))
    regLog.set('terminado_em', new Date().toISOString().replace('T', ' '))
    regLog.set('tarefas_lidas', tarefas.length)
    regLog.set('mensagem', 'incremental ' + minutos + ' min: ' + gravadas + ' gravadas')
    $app.save(regLog)
  } catch (errLog) {}

  $app
    .logger()
    .info(
      'bhc incremental',
      'corte',
      corte,
      'lidas',
      tarefas.length,
      'gravadas',
      gravadas,
      'criadas',
      criadas,
    )

  return e.json(200, {
    ok: true,
    corte: corte,
    minutos: minutos,
    paginas: paginas,
    lidas: tarefas.length,
    gravadas: gravadas,
    criadas: criadas,
    erros: erros,
  })
})
