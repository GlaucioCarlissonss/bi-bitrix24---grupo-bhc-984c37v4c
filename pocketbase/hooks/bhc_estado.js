// Estado da porta de entrada: existe administrador no painel?
// Devolve apenas um booleano — nao expoe e-mail, nome nem contagem de contas.
routerAdd('GET', '/backend/v1/bhc-estado', (e) => {
  try {
    var admins = $app.findRecordsByFilter('users', 'admin = true', '', 1, 0, {})
    return e.json(200, { ok: true, primeiro: admins.length === 0 })
  } catch (err) {
    // falha fechada: sem conseguir verificar, nao oferece o bootstrap
    return e.json(200, { ok: true, primeiro: false })
  }
})
