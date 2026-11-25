// Conta administradora inicial do painel.
// A senha NAO vive no codigo: vem do segredo BHC_ADMIN_SENHA, configurado no backend.
// Sem o segredo, a migration nao cria conta nenhuma (falha fechada) — assim o painel
// nunca nasce com uma senha padrao conhecida.
migrate(
  (app) => {
    const senha = $secrets.get('BHC_ADMIN_SENHA')
    if (!senha || senha.length < 8) return

    const users = app.findCollectionByNameOrId('users')

    // uma conta so e criada se ainda nao houver administrador nenhum
    let jaTemAdmin = false
    try {
      const admins = app.findRecordsByFilter('users', 'admin = true', '', 1, 0, {})
      jaTemAdmin = admins.length > 0
    } catch (err) {
      jaTemAdmin = false
    }
    if (jaTemAdmin) return

    let existente = null
    try {
      existente = app.findAuthRecordByEmail('users', 'glaucio@bhc.local')
    } catch (err) {
      existente = null
    }
    if (existente) {
      existente.set('admin', true)
      app.save(existente)
      return
    }

    const conta = new Record(users)
    conta.setEmail('glaucio@bhc.local')
    conta.setPassword(senha)
    conta.setVerified(true)
    conta.set('name', 'Glaucio')
    conta.set('admin', true)
    app.save(conta)
  },
  (app) => {
    // nao remove conta de acesso: apagar login nao e reversao de schema
  },
)
