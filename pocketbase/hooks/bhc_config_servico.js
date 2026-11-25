// Configuracao e canal do painel, protegidos por token de servico.
//
// POR QUE ESTA ROTA EXISTE (e nao um PATCH direto): bhc_config tem updateRule
// nulo, o que na pratica significa "so superusuario". Nem a conta administrativa
// do painel consegue gravar (testado: 403). Sem esta rota, o endereco do portal
// Bitrix24 nunca seria preenchido — e sem ele nenhuma tarefa ganha link.
//
// POST /backend/v1/bhc-config   header X-Bhc-Token
//   body: { "bitrix_portal": "gruposaude.bitrix24.com.br" }
routerAdd('POST', '/backend/v1/bhc-config', (e) => {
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
    return e.json(400, { ok: false, mensagem: 'Corpo invalido: esperado JSON.' })
  }

  var portal = String(corpo.bitrix_portal || '').trim()
  if (!portal) return e.json(400, { ok: false, mensagem: 'Informe bitrix_portal.' })
  // guarda so o dominio: aceita "https://x/" e reduz a "x"
  portal = portal.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(portal)) {
    return e.json(400, { ok: false, mensagem: 'Dominio invalido: ' + portal })
  }

  try {
    var col = $app.findCollectionByNameOrId('bhc_config')
    var achados = $app.findRecordsByFilter('bhc_config', '', '', 1, 0)
    var reg = null
    if (achados.length) {
      reg = achados[0]
    } else {
      reg = new Record(col)
      reg.set('titulo', 'Grupo BHC')
    }
    reg.set('bitrix_portal', portal)
    $app.save(reg)
    return e.json(200, { ok: true, bitrix_portal: portal, id: reg.id })
  } catch (err2) {
    $app.logger().error('bhc config falhou', 'erro', String(err2))
    return e.json(400, { ok: false, mensagem: 'Falha ao gravar: ' + String(err2) })
  }
})
