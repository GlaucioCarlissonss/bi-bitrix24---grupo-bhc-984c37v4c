migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('bhc_projetos')
    const dados = [
      { group_id: 331, nome: 'Implantação SpinCare' },
      { group_id: 367, nome: 'TI-Contas a Pagar' },
    ]
    for (let i = 0; i < dados.length; i++) {
      const existentes = app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, {
        g: dados[i].group_id,
      })
      if (existentes.length > 0) continue
      const rec = new Record(col)
      rec.set('group_id', dados[i].group_id)
      rec.set('nome', dados[i].nome)
      rec.set('ativo', true)
      rec.set('tarefas_total', 0)
      rec.set('abertas', 0)
      app.save(rec)
    }
  },
  (app) => {
    // o seed é idempotente; a coleção é removida pela migration 0001
  },
)
