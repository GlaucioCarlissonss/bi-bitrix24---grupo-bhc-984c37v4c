// Primeiro acesso ao painel: cria a conta de administrador enquanto nao existe NENHUMA conta.
// Depois da primeira conta esta rota se fecha sozinha — nao e cadastro publico.
// Caminho proprio para nao colidir com a rota de estado (GET /backend/v1/bhc-estado).
routerAdd(
  'POST',
  '/backend/v1/bhc-admin-inicial',
  (e) => {
    try {
      var existentes = $app.findRecordsByFilter('users', '', '', 1, 0, {})
      if (existentes.length > 0) {
        return e.json(409, {
          ok: false,
          mensagem: 'O painel ja tem conta. Use "Entrar" com o seu e-mail.',
        })
      }

      var corpo = {}
      try {
        corpo = e.requestInfo().body || {}
      } catch (err) {
        corpo = {}
      }
      var email = String(corpo.email || '').trim().toLowerCase()
      var senha = String(corpo.senha || '')
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return e.json(400, { ok: false, mensagem: 'E-mail invalido.' })
      }
      if (senha.length < 8) {
        return e.json(400, {
          ok: false,
          mensagem: 'A senha precisa ter pelo menos 8 caracteres.',
        })
      }

      var col = $app.findCollectionByNameOrId('users')
      var rec = new Record(col)
      rec.setEmail(email)
      rec.setPassword(senha)
      rec.setVerified(true)
      rec.set('name', email.split('@')[0])
      rec.set('admin', true)
      $app.save(rec)

      return e.json(200, {
        ok: true,
        mensagem: 'Acesso de administrador criado.',
        email: email,
      })
    } catch (err) {
      $app.logger().error('bhc admin inicial falhou', 'erro', String(err))
      return e.json(400, { ok: false, mensagem: 'Falha ao criar o acesso: ' + String(err) })
    }
  },
)
