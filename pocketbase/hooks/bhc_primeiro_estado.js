// Estado do painel na porta de entrada: existe alguma conta ou esta e a primeira vez?
// Devolve apenas um booleano — nao expoe e-mail nem contagem de usuarios.
routerAdd('GET', '/backend/v1/bhc-primeiro-acesso', (e) => {
  try {
    var existentes = $app.findRecordsByFilter('users', '', '', 1, 0, {})
    return e.json(200, { ok: true, primeiro: existentes.length === 0 })
  } catch (err) {
    return e.json(200, { ok: true, primeiro: false })
  }
})
