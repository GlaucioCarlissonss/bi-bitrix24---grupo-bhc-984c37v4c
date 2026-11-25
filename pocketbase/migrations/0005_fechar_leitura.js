migrate(
  (app) => {
    // Painel fechado: titulo de tarefa do Bitrix pode conter nome de paciente,
    // entao nada de leitura anonima. Login obrigatorio em todas as colecoes bhc_*.
    // Escrita continua bloqueada na API (so o hook de ingestao grava, via $app).
    const colecoes = [
      'bhc_projetos',
      'bhc_tarefas',
      'bhc_snapshots',
      'bhc_responsaveis',
      'bhc_sync_log',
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

    // Conta de servico: quem empurra o dado (DONA) le o que gravou, e nao escreve nada
    // pela API — a escrita e do hook de ingestao.
    const users = app.findCollectionByNameOrId('users')
    try {
      app.findAuthRecordByEmail('users', 'servico.ingestao@bhc.local')
    } catch (err) {
      const conta = new Record(users)
      conta.setEmail('servico.ingestao@bhc.local')
      // Senha inicial: troque no painel do Skip Cloud assim que a ingestao estiver ligada.
      conta.setPassword('BhcIngest#2026!Trocar')
      conta.setVerified(true)
      conta.set('name', 'Servico de Ingestao (DONA)')
      app.save(conta)
    }
  },
  (app) => {
    const colecoes = [
      'bhc_projetos',
      'bhc_tarefas',
      'bhc_snapshots',
      'bhc_responsaveis',
      'bhc_sync_log',
    ]
    for (let i = 0; i < colecoes.length; i++) {
      const col = app.findCollectionByNameOrId(colecoes[i])
      col.listRule = ''
      col.viewRule = ''
      app.save(col)
    }
  },
)
