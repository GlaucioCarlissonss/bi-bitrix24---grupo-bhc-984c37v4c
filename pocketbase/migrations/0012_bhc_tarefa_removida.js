// Campo `removida` em bhc_tarefas.
//
// Por que: quando uma tarefa e apagada no Bitrix, o ONTASKDELETE traz apenas o ID.
// Sem uma marca, o painel continuaria contando a tarefa para sempre (fantasma) e
// os indicadores nunca desceriam. Apagar o registro seria pior: perderia o
// historico de lead time e de retrabalho. Entao a linha fica, marcada.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('bhc_tarefas')
    col.fields.add(new Field({ name: 'removida', type: 'bool' }))
    col.fields.add(new Field({ name: 'removida_em', type: 'date' }))
    col.indexes = col.indexes.concat([
      'CREATE INDEX `idx_bhc_tarefas_removida` ON `bhc_tarefas` (`removida`)',
    ])
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('bhc_tarefas')
    col.fields.removeByName('removida')
    col.fields.removeByName('removida_em')
    col.indexes = col.indexes.filter((i) => i.indexOf('idx_bhc_tarefas_removida') === -1)
    app.save(col)
  },
)
