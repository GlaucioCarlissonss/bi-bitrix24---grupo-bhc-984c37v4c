// Fecha tudo que ainda estiver aberto: titulo de tarefa pode conter nome de paciente,
// entao o painel nao pode ser lido por link publico. Nenhuma conta nasce sem convite.
migrate(
  (app) => {
    const colecoes = [
      'bhc_projetos',
      'bhc_tarefas',
      'bhc_snapshots',
      'bhc_responsaveis',
      'bhc_sync_log',
      'bhc_config',
    ]
    for (let i = 0; i < colecoes.length; i++) {
      let col
      try {
        col = app.findCollectionByNameOrId(colecoes[i])
      } catch (err) {
        continue
      }
      col.listRule = "@request.auth.id != ''"
      col.viewRule = "@request.auth.id != ''"
      col.createRule = null
      col.updateRule = null
      col.deleteRule = null
      app.save(col)
    }

    // sem cadastro publico: conta nasce pelo primeiro acesso ou por um administrador
    try {
      const users = app.findCollectionByNameOrId('users')
      users.createRule = null
      app.save(users)
    } catch (err) {}
  },
  (app) => {
    const colecoes = [
      'bhc_projetos',
      'bhc_tarefas',
      'bhc_snapshots',
      'bhc_responsaveis',
      'bhc_sync_log',
      'bhc_config',
    ]
    for (let i = 0; i < colecoes.length; i++) {
      try {
        const col = app.findCollectionByNameOrId(colecoes[i])
        col.listRule = ''
        col.viewRule = ''
        app.save(col)
      } catch (err) {}
    }
  },
)
