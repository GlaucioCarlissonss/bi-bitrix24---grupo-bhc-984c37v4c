// Projetos monitorados: seed idempotente (roda de novo sem duplicar).
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('bhc_projetos')
    const dados = [
      { group_id: 331, nome: 'Implantação SpinCare' },
      { group_id: 367, nome: 'TI-Contas a Pagar' },
    ]
    for (let i = 0; i < dados.length; i++) {
      let existente = null
      try {
        existente = app.findFirstRecordByData('bhc_projetos', 'group_id', dados[i].group_id)
      } catch (err) {
        existente = null
      }
      if (existente) continue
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
    // nada a reverter: o seed e reaplicavel e a colecao e removida pela 0001
  },
)
