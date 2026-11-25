// Canal do painel: uma rota so responde duas perguntas.
//
//   GET  /backend/v1/bhc-canaltempo  -> o canal do N8N existe e o Bitrix responde?
//   POST /backend/v1/bhc-sincronizar -> pede ao N8N que leia o Bitrix e entregue
//
// POR QUE TUDO AQUI: as duas coisas dependem da mesma URL secreta e da mesma
// permissao. Separar em arquivos diferentes so criava duas chances de configurar
// errado. E, principalmente: o Glaucio pediu que a busca va pelo N8N para NAO
// consumir credito do assistente — entao o painel nunca le o Bitrix sozinho.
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

  try {
    var r = $http.send({
      url: url,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      timeout: 240,
    })

    if (r.statusCode < 200 || r.statusCode >= 300) {
      $app.logger().warn('bhc sincronizar: n8n ' + r.statusCode)
      return e.json(502, {
        ok: false,
        mensagem: 'O N8N respondeu ' + r.statusCode + ' e a sincronizacao nao completou.',
      })
    }

    var corpo = r.json || {}
    // o webhook responde "Workflow was started" quando nao espera o fim
    if (corpo.ok === undefined && corpo.message) {
      return e.json(202, {
        ok: true,
        assincrono: true,
        tarefas: 0,
        responsaveis: 0,
        snapshots: 0,
        ignoradas: 0,
        mensagem: 'Sincronizacao pedida ao N8N. Recarregue em alguns segundos.',
      })
    }

    return e.json(200, {
      ok: corpo.ok === true,
      tarefas: corpo.tarefas || 0,
      responsaveis: corpo.responsaveis || 0,
      snapshots: corpo.snapshots || 0,
      ignoradas: corpo.ignoradas || 0,
      mensagem: corpo.mensagem || 'Sincronizacao concluida.',
      duracao_seg: corpo.duracao_seg || 0,
    })
  } catch (err2) {
    $app.logger().error('bhc sincronizar falhou', 'erro', String(err2))
    return e.json(502, { ok: false, mensagem: 'Nao consegui falar com o N8N: ' + String(err2) })
  }
})
