// Lista de quem tem acesso ao painel. Somente administrador.
routerAdd('GET', '/backend/v1/bhc-acessos', (e) => {
  var auth = e.auth
  if (!auth) return e.json(401, { ok: false, mensagem: 'Sem sessao.' })
  if (!auth.getBool('admin')) return e.json(403, { ok: false, mensagem: 'Somente administrador.' })
  try {
    var registros = $app.findRecordsByFilter('users', '', 'created', 200, 0, {})
    var contas = []
    for (var i = 0; i < registros.length; i++) {
      contas.push({
        id: registros[i].id,
        email: registros[i].getString('email'),
        nome: registros[i].getString('name'),
        admin: registros[i].getBool('admin'),
      })
    }
    return e.json(200, { ok: true, contas: contas })
  } catch (err) {
    return e.json(400, { ok: false, mensagem: 'Falha ao listar: ' + String(err) })
  }
})
