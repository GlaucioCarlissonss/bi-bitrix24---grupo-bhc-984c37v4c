// Remove uma linha-fantasma criada por um teste de ingestao anterior (tarefa sem numero de
// grupo e sem titulo). Filtro por valor EXATO: nunca um LIKE amplo, para nao apagar dado real.
migrate(
  (app) => {
    try {
      app
        .db()
        .newQuery(
          'DELETE FROM bhc_tarefas WHERE id_bitrix = 1 AND (titulo IS NULL OR titulo = :vazio)',
        )
        .bind({ vazio: '' })
        .execute()
    } catch (err) {}
    try {
      app
        .db()
        .newQuery('DELETE FROM bhc_snapshots WHERE projeto_group_id = 0 AND abertas <= 1')
        .execute()
    } catch (err) {}
  },
  (app) => {
    // nada a reverter: a linha removida era residuo de teste
  },
)
