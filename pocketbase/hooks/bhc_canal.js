// Canal do painel: uma rota so responde duas perguntas.
//
//   GET  /backend/v1/bhc-canaltempo  -> o canal do N8N existe e o Bitrix responde?
//   POST /backend/v1/bhc-sincronizar -> pede ao N8N que leia o Bitrix e entregue
//
// POR QUE TUDO AQUI: as duas coisas dependem da mesma URL secreta e da mesma
// permissao. Separar em arquivos diferentes so criava duas chances de configurar
// errado. E, principalmente: o Glaucio pediu que a busca va pelo N8N para NAO
// consumir credito do assistente — entao o painel nunca le o Bitrix sozinho.
//
// RESPOSTA RAPIDA (26/11/2026, tarefa da DONA): esta rota NAO espera a carga
// terminar. A carga real vai em ~32 lotes de 200 tarefas e leva minutos; quem
// acompanha o andamento e a rota /backend/v1/bhc-sync-progresso, que o botao
// Atualizar consulta a cada 2 s. Antes o pedido ficava pendurado ate 240 s e o
// navegador nao tinha como saber nada no meio do caminho.
//
// A corrida (identificador desta carga) vai junto no corpo do pedido para o N8N
// devolver em cada lote: e o que amarra os lotes de UMA carga e impede que dois
// cliques sejam contados como uma carga so.
routerAdd('GET', '/backend/v1/bhc-canaltempo', (e) => {
  var out = { ok: false, n8n: false, bitrix: false, mensagem: '', verificado_em: '' }
  out.verificado_em = new Date().toISOString().replace('T', ' ')

  var url = $secrets.get('BHC_N8N_CANAL_URL') || ''
  if (!url) {
    out.mensagem = 'Canal do N8N nao configurado.'
    return e.json(200, out)
  }

  try {
    var r = $http.send({ url: url, method: 'GET', timeout: 20 })
    out.n8n = r.statusCode >= 200 && r.statusCode < 400
    var corpo = r.json || {}
    out.bitrix = corpo.bitrix === true
    out.ok = out.n8n && out.bitrix
    out.mensagem = out.ok
      ? 'Canal do N8N respondendo e Bitrix acessivel.'
      : corpo.detalhe || 'N8N respondeu ' + r.statusCode + '.'
  } catch (err) {
    out.mensagem = 'Sem resposta do N8N: ' + String(err)
  }

  return e.json(200, out)
})

routerAdd('POST', '/backend/v1/bhc-sincronizar', (e) => {
  var esperado = $secrets.get('BHC_EVENTO_TOKEN') || ''
  var token = ''
  try {
    token = e.request.header.get('X-Bhc-Token') || ''
  } catch (err) {
    token = ''
  }
  var porToken = !!esperado && token === esperado

  var porSessao = false
  try {
    porSessao = !!e.auth && e.auth.getBool('admin') === true
  } catch (errA) {
    porSessao = false
  }

  if (!porToken && !porSessao) {
    return e.json(401, { ok: false, mensagem: 'Sem autorizacao para sincronizar.' })
  }

  var url = $secrets.get('BHC_N8N_SYNC_URL') || ''
  if (!url) {
    return e.json(503, {
      ok: false,
      mensagem:
        'Canal de sincronizacao nao configurado (BHC_N8N_SYNC_URL). A atualizacao continua na rotina diaria das 03:00.',
    })
  }

  // identificador da carga: volta em cada lote e agrupa o progresso
  var corrida = $security.randomString(12)
  var iniciado = new Date().toISOString().replace('T', ' ')

  try {
    var r = $http.send({
      url: url,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ corrida: corrida, origem: 'botao-atualizar' }),
      // O webhook do N8N responde quando ACEITA o trabalho, nao quando termina.
      // 30 s e folga para o aceite; esperar a carga inteira aqui era o defeito.
      timeout: 30,
    })

    if (r.statusCode < 200 || r.statusCode >= 300) {
      var detalhe = ''
      try {
        var corpoErro = r.json || {}
        detalhe = String(corpoErro.message || corpoErro.detalhe || '')
      } catch (errD) {
        detalhe = ''
      }
      $app.logger().warn('bhc sincronizar: n8n ' + r.statusCode + ' ' + detalhe)
      return e.json(502, {
        ok: false,
        corrida: corrida,
        mensagem:
          'O N8N respondeu ' +
          r.statusCode +
          (detalhe ? ' (' + detalhe + ')' : '') +
          ' e a sincronizacao nao completou.',
      })
    }

    var corpo = r.json || {}
    // o webhook responde "Workflow was started" quando nao espera o fim
    if (corpo.ok === undefined) {
      return e.json(202, {
        ok: true,
        assincrono: true,
        corrida: corrida,
        iniciado_em: iniciado,
        tarefas: 0,
        responsaveis: 0,
        snapshots: 0,
        ignoradas: 0,
        mensagem: 'Carga pedida ao N8N. Acompanhe o andamento na barra do botao Atualizar.',
      })
    }

    return e.json(200, {
      ok: corpo.ok === true,
      corrida: corrida,
      iniciado_em: iniciado,
      tarefas: corpo.tarefas || 0,
      responsaveis: corpo.responsaveis || 0,
      snapshots: corpo.snapshots || 0,
      ignoradas: corpo.ignoradas || 0,
      mensagem: corpo.mensagem || 'Sincronizacao concluida.',
      duracao_seg: corpo.duracao_seg || 0,
    })
  } catch (err2) {
    $app.logger().error('bhc sincronizar falhou', 'erro', String(err2))
    return e.json(502, {
      ok: false,
      corrida: corrida,
      mensagem:
        'Nao consegui falar com o N8N em 30 s: ' + String(err2) + '. Nenhuma carga foi iniciada.',
    })
  }
})
