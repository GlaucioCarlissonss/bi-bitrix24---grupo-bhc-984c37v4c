// Garante o fechamento: leitura de dado do painel exige sessao; escrita so pelo servidor.
// Este arquivo nao cria conta nem guarda senha — a primeira conta nasce pela rota
// /backend/v1/bhc-primeiro-acesso, que se fecha sozinha depois da primeira.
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
      let col = null
      try {
        col = app.findCollectionByNameOrId(colecoes[i])
      } catch (err) {
        col = null
      }
      if (!col) continue
      col.listRule = "@request.auth.id != ''"
      col.viewRule = "@request.auth.id != ''"
      col.createRule = null
      col.updateRule = null
      col.deleteRule = null
      app.save(col)
    }

    // cadastro publico de usuario: fechado
    const users = app.findCollectionByNameOrId('users')
    if (users.createRule !== null) {
      users.createRule = null
      app.save(users)
    }
  },
  (app) => {
    // nada a reverter: a 0004 ja restabelece as regras anteriores
  },
)
