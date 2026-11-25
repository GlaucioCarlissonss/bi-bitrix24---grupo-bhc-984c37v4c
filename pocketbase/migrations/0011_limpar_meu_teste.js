// Remove APENAS a tarefa de teste que eu criei agora ao validar a rota de ingestao
// (id_bitrix = 1). Igualdade exata — nunca um LIKE, que apagaria dado real.
// As tarefas "[teste] ..." de demonstracao (900001..900006) NAO sao minhas e ficam:
// quem as criou decide. Ficam registradas aqui para nao virarem dado "real" por engano.
migrate(
  (app) => {
    try {
      const achados = app.findRecordsByFilter('bhc_tarefas', 'id_bitrix = 1', '', 10, 0, {})
      for (let i = 0; i < achados.length; i++) app.delete(achados[i])
    } catch (err) {}
  },
  (app) => {
    // limpeza de dado de teste: nada a reverter
  },
)
