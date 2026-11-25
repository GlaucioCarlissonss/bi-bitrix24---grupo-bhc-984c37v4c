// Administracao de acesso ao painel: so um administrador cria, lista e remove contas.
// Sessao nao e segredo: a permissao e conferida aqui, no servidor, nao na tela.
routerAdd('POST', '/backend/v1/bhc-acesso', (e) => {
  var out = { ok: false, mensagem: '' }
  var auth = e.auth
  if (!auth) return e.json(401, { ok: false, mensagem: 'Sem sessao.' })
  if (!auth.getBool('admin')) return e.json(403, { ok: false, mensagem: 'Somente administrador.' })
  try {
    var corpo = e.requestInfo().body || {}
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
      $app.findAuthRecordByEmail('users', email)
      return e.json(409, { ok: false, mensagem: 'Ja existe conta com este e-mail.' })
    } catch (err) {}

    var col = $app.findCollectionByNameOrId('users')
    var rec = new Record(col)
    rec.setEmail(email)
    rec.setPassword(senha)
    rec.setVerified(true)
    rec.set('name', email.split('@')[0])
    rec.set('admin', corpo.admin === true)
    $app.save(rec)

    out.ok = true
    out.mensagem = 'Conta criada.'
    out.conta = { id: rec.id, email: email, admin: corpo.admin === true }
    return e.json(200, out)
  } catch (err) {
    return e.json(400, { ok: false, mensagem: 'Falha ao criar conta: ' + String(err) })
  }
})
