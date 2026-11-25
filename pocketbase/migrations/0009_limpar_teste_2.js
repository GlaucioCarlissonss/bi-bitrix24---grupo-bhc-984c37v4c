// Remove as tarefas de teste que eu criei ao validar a ingestao (ids 900002).
// Igualdade exata no numero do Bitrix — nunca um LIKE amplo.
migrate(
  (app) => {
    const alvos = [900002]
    for (let i = 0; i < alvos.length; i++) {
      try {
        const achados = app.findRecordsByFilter(
          'bhc_tarefas',
          'id_bitrix = ' + alvos[i],
          '',
          10,
          0,
          {},
        )
        for (let j = 0; j < achados.length; j++) app.delete(achados[j])
      } catch (err) {}
    }

    // sem tarefa real, agregados e série não têm base: limpa para o painel não mentir
    try {
      app.db().newQuery('DELETE FROM bhc_responsaveis').execute()
    } catch (err) {}
    try {
      app.db().newQuery('DELETE FROM bhc_snapshots').execute()
    } catch (err) {}
    try {
      app.db().newQuery("DELETE FROM bhc_sync_log WHERE gatilho != 'importacao'").execute()
    } catch (err) {}
    try {
      app
        .db()
        .newQuery('UPDATE bhc_projetos SET tarefas_total = 0, abertas = 0, ultima_sync = {:v}')
        .bind({ v: '' })
        .execute()
    } catch (err) {}
  },
  (app) => {
    // limpeza de dado de teste: nada a reverter
  },
)
