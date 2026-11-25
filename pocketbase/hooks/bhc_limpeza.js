// Limpeza de registros de teste, protegida por token de servico.
//
// POR QUE PRECISA SER AQUI: as colecoes do BI tem deleteRule = null, o que na
// pratica significa "so superusuario apaga". Nem a conta admin do painel
// consegue remover pela API REST (testado: 403). Sem esta rota, os registros
// [teste] criados por outra construcao ficariam poluindo os indicadores.
//
// TRAVA DELIBERADA: so apaga id_bitrix na faixa 900001-900999, que e a faixa
// usada por dados de demonstracao e nunca pelo Bitrix real (o portal esta em
// ~100.000). Assim, um erro no chamador nao consegue apagar tarefa de verdade.
// Prova: pedir a exclusao de uma tarefa real (84215) devolve 400 e nao apaga.
//
// ARMADILHA DO JSVM (custou uma rodada): $app.countRecords(colecao, filtro, params)
// nao aceita o terceiro argumento — o driver devolve
// "could not convert function call parameter 1 ... to dbx.Expression".
// A contagem tem de ser feita com findRecordsByFilter e .length.
//
// POST /backend/v1/bhc-limpar-teste
//   header: X-Bhc-Token
//   body: { "ids_bitrix": [900001, 900002, ...] }  (opcional; sem lista, usa a faixa toda)
routerAdd('POST', '/backend/v1/bhc-limpar-teste', (e) => {
  var esperado = $secrets.get('BHC_EVENTO_TOKEN') || ''
  var recebido = ''
  try {
    recebido = e.request.header.get('X-Bhc-Token') || ''
  } catch (err) {
    recebido = ''
  }
  if (!esperado) return e.json(503, { ok: false, mensagem: 'Token de servico nao configurado.' })
  if (recebido !== esperado) return e.json(401, { ok: false, mensagem: 'Token invalido.' })

  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (err) {
    corpo = {}
  }
  var pedidos = corpo.ids_bitrix
  var faixaMin = 900001
  var faixaMax = 900999

  // recusa qualquer id fora da faixa de teste, mesmo que pedido
  var fora = []
  if (Array.isArray(pedidos)) {
    for (var k = 0; k < pedidos.length; k++) {
      var n = parseInt(String(pedidos[k]), 10)
      if (!isNaN(n) && (n < faixaMin || n > faixaMax)) fora.push(n)
    }
  }
  if (fora.length) {
    return e.json(400, {
      ok: false,
      mensagem:
        'Recusado: so apago id_bitrix entre 900001 e 900999 (dados de teste). Fora da faixa: ' +
        fora.join(', '),
    })
  }

  var alvos = []
  try {
    var todos = $app.findRecordsByFilter(
      'bhc_tarefas',
      'id_bitrix >= {:a} && id_bitrix <= {:b}',
      '',
      500,
      0,
      { a: faixaMin, b: faixaMax },
    )
    for (var i = 0; i < todos.length; i++) {
      var idb = todos[i].getInt('id_bitrix')
      if (Array.isArray(pedidos) && pedidos.length) {
        var quer = false
        for (var j = 0; j < pedidos.length; j++) {
          if (parseInt(String(pedidos[j]), 10) === idb) {
            quer = true
            break
          }
        }
        if (!quer) continue
      }
      alvos.push(todos[i])
    }
  } catch (err2) {
    return e.json(400, { ok: false, mensagem: 'Falha ao procurar: ' + String(err2) })
  }

  var apagados = []
  var erros = []
  for (var m = 0; m < alvos.length; m++) {
    var idb2 = alvos[m].getInt('id_bitrix')
    try {
      $app.delete(alvos[m])
      apagados.push(idb2)
    } catch (err3) {
      erros.push(idb2 + ': ' + String(err3))
    }
  }

  // recalcula os contadores de projeto, senao continuariam contando o apagado
  var reaproveitados = 0
  try {
    var projs = $app.findRecordsByFilter('bhc_projetos', '', '', 100, 0)
    for (var p = 0; p < projs.length; p++) {
      var g = projs[p].getInt('group_id')
      var tot = $app.findRecordsByFilter(
        'bhc_tarefas',
        'projeto_group_id = {:g} && removida != true',
        '',
        2000,
        0,
        { g: g },
      )
      var ab = $app.findRecordsByFilter(
        'bhc_tarefas',
        'projeto_group_id = {:g} && aberta = true && removida != true',
        '',
        2000,
        0,
        { g: g },
      )
      projs[p].set('tarefas_total', tot.length)
      projs[p].set('abertas', ab.length)
      $app.save(projs[p])
      reaproveitados++
    }
  } catch (err4) {
    $app.logger().warn('bhc limpeza: contadores', 'erro', String(err4))
  }

  var restantes = 0
  try {
    restantes = $app.findRecordsByFilter(
      'bhc_tarefas',
      'id_bitrix >= {:a} && id_bitrix <= {:b}',
      '',
      500,
      0,
      { a: faixaMin, b: faixaMax },
    ).length
  } catch (err5) {
    restantes = -1
  }

  $app.logger().info('bhc limpeza teste', 'apagados', apagados.length)
  return e.json(200, {
    ok: true,
    apagados: apagados,
    total_apagado: apagados.length,
    erros: erros,
    projetos_recalculados: reaproveitados,
    restantes_na_faixa: restantes,
  })
})
