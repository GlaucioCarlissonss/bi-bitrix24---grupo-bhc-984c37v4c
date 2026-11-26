// LIMPEZA DA PROVA DA BARRA — remove as linhas de lote fabricadas na 0023.
//
// Estas três linhas não são coleta: são a prova de que a barra do botão mostra
// o que o servidor informou. Deixá-las no banco faria o painel dizer "Lote 3 de
// 5" para sempre, e o botão nasceria travado em toda abertura. Some daqui.
migrate(
  (app) => {
    const linhas = app.findRecordsByFilter('bhc_sync_log', "corrida = 'PROVA-BARRA'", 'id', 50, 0)
    for (let i = 0; i < linhas.length; i++) app.delete(linhas[i])
  },
  (app) => {
    // nada a desfazer: a prova já não deve existir
  },
)
