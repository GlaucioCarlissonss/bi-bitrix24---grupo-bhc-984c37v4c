// Conta de administrador do painel, criada a partir de um SEGREDO (nunca senha no codigo).
// Idempotente: se ja existir a conta, nao faz nada. O segredo BHC_SENHA_BOOTSTRAP
// deve ser trocado depois do primeiro acesso.
migrate(
  (app) => {
    const senha = ($secrets.get('BHC_SENHA_BOOTSTRAP') || '').trim()
    if (senha.length < 8) return

    try {
      app.findAuthRecordByEmail('users', 'admin@bhcbi.local')
      return // ja existe
    } catch (err) {}

    const users = app.findCollectionByNameOrId('users')
    const rec = new Record(users)
    rec.setEmail('admin@bhcbi.local')
    rec.setPassword(senha)
    rec.setVerified(true)
    rec.set('name', 'Administrador do painel')
    rec.set('admin', true)
    app.save(rec)
  },
  (app) => {
    // nao remove a conta: desfazer isso tiraria o acesso de quem ja usa o painel
  },
)
