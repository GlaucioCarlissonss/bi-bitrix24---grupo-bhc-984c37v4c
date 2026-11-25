migrate(
  (app) => {
    // Painel de BI: leitura aberta (dado de gestão interna, compartilhado por link),
    // escrita SOMENTE pelo hook de sincronização. Nenhuma coleção aceita escrita pela API.
    const abertas = [
      'bhc_projetos',
      'bhc_tarefas',
      'bhc_snapshots',
      'bhc_responsaveis',
      'bhc_sync_log',
    ]
    for (let i = 0; i < abertas.length; i++) {
      const col = app.findCollectionByNameOrId(abertas[i])
      col.listRule = ''
      col.viewRule = ''
      col.createRule = null
      col.updateRule = null
      col.deleteRule = null
      app.save(col)
    }
    // sem cadastro público de usuário: nada de conta anônima entrando no app
    try {
      const users = app.findCollectionByNameOrId('users')
      if (users.createRule === '') {
        users.createRule = null
        app.save(users)
      }
    } catch (err) {}
  },
  (app) => {
    const fechadas = [
      'bhc_projetos',
      'bhc_tarefas',
      'bhc_snapshots',
      'bhc_responsaveis',
      'bhc_sync_log',
    ]
    for (let i = 0; i < fechadas.length; i++) {
      const col = app.findCollectionByNameOrId(fechadas[i])
      col.listRule = "@request.auth.id != ''"
      col.viewRule = "@request.auth.id != ''"
      app.save(col)
    }
  },
)
