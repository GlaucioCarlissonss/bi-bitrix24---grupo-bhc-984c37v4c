// Configuracao do painel BI (porta de entrada dos dados e conta administradora).
migrate(
  (app) => {
    const config = new Collection({
      name: 'bhc_config',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'bitrix_portal', type: 'text' },
        { name: 'admin_email', type: 'text' },
        { name: 'titulo', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(config)

    let existente = null
    try {
      existente = app.findFirstRecordByData('bhc_config', 'titulo', 'Grupo BHC')
    } catch (err) {
      existente = null
    }
    if (!existente) {
      const rec = new Record(app.findCollectionByNameOrId('bhc_config'))
      rec.set('bitrix_portal', '')
      rec.set('admin_email', 'admin@bhcbi.local')
      rec.set('titulo', 'Grupo BHC')
      app.save(rec)
    }
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('bhc_config'))
    } catch (err) {}
  },
)
