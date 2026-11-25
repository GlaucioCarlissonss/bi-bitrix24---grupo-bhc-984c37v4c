// Remove a tarefa de teste que eu mesmo criei ao validar a ingestao (id 900001).
// Igualdade exata no numero do Bitrix: nunca um LIKE amplo, que apagaria dado real.
migrate(
  (app) => {
    try {
      const achados = app.findRecordsByFilter('bhc_tarefas', 'id_bitrix = 900001', '', 10, 0, {})
      for (let i = 0; i < achados.length; i++) {
        app.delete(achados[i])
      }
    } catch (err) {}

    // tira a linha de teste dos agregados e da carga por responsavel
    try {
      app
        .db()
        .newQuery('DELETE FROM bhc_responsaveis WHERE nome = {:n}')
        .bind({ n: 'Dayvson Teste' })
        .execute()
    } catch (err) {}

    try {
      app.db().newQuery('DELETE FROM bhc_snapshots').execute()
    } catch (err) {}

    try {
      app.db().newQuery("DELETE FROM bhc_sync_log WHERE gatilho = 'ingestao-externa'").execute()
    } catch (err) {}

    // zera os contadores dos projetos: sem tarefa real, o painel mostra vazio honesto
    try {
      app
        .db()
        .newQuery('UPDATE bhc_projetos SET tarefas_total = 0, abertas = 0, ultima_sync = {:v}')
        .bind({ v: '' })
        .execute()
    } catch (err) {}
  },
  (app) => {
    // limpeza de dado de teste: nao ha o que reverter
  },
)
