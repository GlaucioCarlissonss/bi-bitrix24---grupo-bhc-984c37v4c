// Perfil de acesso do painel: campo admin e regras de users.
// O cadastro publico fica FECHADO; a primeira conta nasce pela rota /backend/v1/bhc-primeiro-acesso
// e as demais por um administrador. Nenhuma senha vive no codigo.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')

    // Campo adicionado em colecao existente exige o construtor tipado:
    // um objeto literal aqui estoura "could not convert [object Object] to core.Field".
    if (!users.fields.getByName('admin')) {
      users.fields.add(new BoolField({ name: 'admin' }))
    }

    // leitura somente do proprio registro; escrita do proprio registro,
    // mas ninguem muda o proprio papel (evita auto-promocao)
    users.listRule = 'id = @request.auth.id'
    users.viewRule = 'id = @request.auth.id'
    users.createRule = null
    users.updateRule =
      '(id = @request.auth.id && @request.body.admin:changed = false) || @request.auth.admin = true'
    users.deleteRule = '@request.auth.admin = true'
    app.save(users)

    // colecoes do painel: leitura exige sessao, escrita so pelo servidor (hooks)
    const colecoes = [
      'bhc_projetos',
      'bhc_tarefas',
      'bhc_snapshots',
      'bhc_responsaveis',
      'bhc_sync_log',
      'bhc_config',
    ]
    for (let i = 0; i < colecoes.length; i++) {
      const col = app.findCollectionByNameOrId(colecoes[i])
      col.listRule = "@request.auth.id != ''"
      col.viewRule = "@request.auth.id != ''"
      col.createRule = null
      col.updateRule = null
      col.deleteRule = null
      app.save(col)
    }
  },
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    users.createRule = ''
    users.listRule = 'id = @request.auth.id'
    users.viewRule = 'id = @request.auth.id'
    users.updateRule = 'id = @request.auth.id'
    users.deleteRule = 'id = @request.auth.id'
    app.save(users)
  },
)
