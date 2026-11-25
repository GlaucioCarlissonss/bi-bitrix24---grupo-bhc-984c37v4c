// Primeiro acesso: cria a conta inicial do painel enquanto nao existe nenhuma.
// Fecha sozinha depois da primeira conta — nao serve de cadastro publico.
routerAdd('POST', '/backend/v1/bhc-primeiro-acesso', (e) => {
  var out = { ok: false, mensagem: '' }
  try {
    var corpo = e.requestInfo().body || {}
    var email = String(corpo.email || '')
      .trim()
      .toLowerCase()
    var senha = String(corpo.senha || '')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      out.mensagem = 'E-mail invalido.'
      return e.json(400, out)
    }
    if (senha.length < 8) {
      out.mensagem = 'A senha precisa ter pelo menos 8 caracteres.'
      return e.json(400, out)
    }

    var total = $app.findRecordsByFilter('users', '', '', 1, 0, {})
    if (total.length > 0) {
      out.mensagem = 'O painel ja tem conta. Use "Entrar" com o seu e-mail.'
      return e.json(409, out)
    }

    var col = $app.findCollectionByNameOrId('users')
    var rec = new Record(col)
    rec.setEmail(email)
    rec.setPassword(senha)
    rec.setVerified(true)
    rec.set('name', email.split('@')[0])
    rec.set('admin', true)
    $app.save(rec)

    out.ok = true
    out.mensagem = 'Acesso de administrador criado.'
    return e.json(200, out)
  } catch (err) {
    out.mensagem = 'Falha ao criar o primeiro acesso: ' + String(err)
    $app.logger().error('bhc primeiro acesso falhou', 'erro', String(err))
    return e.json(400, out)
  }
})
