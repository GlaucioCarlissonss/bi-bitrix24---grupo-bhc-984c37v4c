// DIAGNOSTICO MINIMO — apagar depois.
routerAdd('GET', '/backend/v1/bhc-diag2', (e) => {
  return e.json(200, { ok: true, vivo: true })
})
