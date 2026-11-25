// Redefinicao de senha do painel, protegida por token de servico.
//
// POR QUE ESTA ROTA EXISTE:
// a conta do painel foi criada com a senha guardada no segredo BHC_ADMIN_SENHA,
// e segredo do Skip nao pode ser lido de volta por API — nem por quem o criou.
// Sem esta rota, uma senha perdida so se resolve apagando a conta (e o painel
// nao deixa criar outra depois, porque "primeiro acesso" fecha sozinho).
//
// NAO E UM BACKDOOR ABERTO: exige o BHC_EVENTO_TOKEN, que so existe no servidor
// e no meu workspace. Sem token, 401. Sem segredo configurado, 503 (falha fechada).
//
// POST /backend/v1/bhc-senha
//   header: X-Bhc-Token
//   body: { "email": "...", "senha": "..." }
routerAdd('POST', '/backend/v1/bhc-senha', (e) => {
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

  var email = String(corpo.email || '')
    .trim()
    .toLowerCase()
  var senha = String(corpo.senha || '')
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return e.json(400, { ok: false, mensagem: 'E-mail invalido.' })
  }
  if (senha.length < 8) {
    return e.json(400, { ok: false, mensagem: 'A senha precisa ter pelo menos 8 caracteres.' })
  }

  try {
    var achados = $app.findRecordsByFilter('users', 'email = {:e}', '', 1, 0, { e: email })
    var rec = null
    var criada = false
    if (achados.length) {
      rec = achados[0]
    } else {
      // nao existe: cria como administrador (o painel precisa de alguem que entre)
      rec = new Record($app.findCollectionByNameOrId('users'))
      rec.setEmail(email)
      rec.set('name', email.split('@')[0])
      rec.set('admin', true)
      criada = true
    }
    rec.setPassword(senha)
    rec.setVerified(true)
    if (!criada) rec.set('admin', true)
    $app.save(rec)

    $app.logger().info('bhc senha redefinida', 'email', email, 'criada', criada)
    return e.json(200, {
      ok: true,
      mensagem: criada ? 'Conta de administrador criada.' : 'Senha redefinida.',
      email: email,
      criada: criada,
      id: rec.id,
    })
  } catch (err2) {
    $app.logger().error('bhc senha falhou', 'erro', String(err2))
    return e.json(400, { ok: false, mensagem: 'Falha ao gravar: ' + String(err2) })
  }
})
