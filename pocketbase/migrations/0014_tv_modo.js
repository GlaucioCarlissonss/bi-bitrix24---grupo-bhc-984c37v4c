// Modo TV: guarda quais blocos aparecem na tela de gestao a vista.
//
// POR QUE UM CAMPO NOVO E NAO UMA COLECAO: a TV tem uma configuracao so, do
// painel inteiro. Uma colecao inteira para cinco booleanos seria estrutura
// demais para um problema que cabe numa linha.
//
// O conteudo e JSON em texto ({"numeros":true,...}) porque o conjunto de blocos
// vai mudar mais de uma vez, e cada mudanca viraria uma migracao de campo.
// A validacao vive na rota /backend/v1/bhc-tv-config, que e quem grava: a
// colecao continua com updateRule null (nem o admin grava por PATCH direto).
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('bhc_config')
    // campo em colecao existente exige o construtor tipado: objeto literal
    // estoura "could not convert [object Object] to core.Field"
    if (!col.fields.getByName('tv_blocos')) {
      col.fields.add(new TextField({ name: 'tv_blocos' }))
    }
    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('bhc_config')
      const campo = col.fields.getByName('tv_blocos')
      if (campo) col.fields.removeByName('tv_blocos')
      app.save(col)
    } catch (err) {}
  },
)
