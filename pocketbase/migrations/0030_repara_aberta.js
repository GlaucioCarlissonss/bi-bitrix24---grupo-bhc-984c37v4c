// MIGRAÇÃO — REPARO DA REGRA DE "ABERTA" (29/11/2026, DONA)
//
// ESTA MIGRAÇÃO CONSERTA UM ERRO MEU. Ordem dos fatos:
//
//   versão 1:  aberta = status !== 5
//              -> status 4 (que TEM data de fechamento) ficava aberto para
//                 sempre. 1 tarefa no 331.
//   versão 2:  aberta = !(3 || 4 || 5)          [minha correção desta manhã]
//              -> ERRADA: no Bitrix o status 3 é "Em andamento", não
//                 "deferida". O próprio dicionário ROTULO do bhc_ingest.js
//                 diz `3: 'Em andamento'` e eu contradisse o código do mesmo
//                 arquivo. Fechou por engano 212 tarefas em execução no
//                 portal e 11 no 331. A parede caiu de 152 para 141.
//   versão 3:  fechada = tem CLOSED_DATE || status 5 || status 7
//              (aplicada no bhc_ingest.js junto com esta migração)
//
// A FONTE DE VERDADE é a data de fechamento, não o status. Medido no 331:
// 350 tarefas com status 5 têm CLOSED_DATE (100%); status 3 tem 0 de 11.
//
// ESTA MIGRAÇÃO REPARA O QUE A VERSÃO 2 GRAVOU, para as duas direções:
//   a) REABRE o que tem status 3 ou 4 e NÃO tem data de fechamento
//      (são tarefas em andamento que eu escondi da parede);
//   b) FECHA o que tem data de fechamento gravada e ainda está aberta.
//
// É idempotente e pode rodar quantas vezes quiser.
migrate(
  (app) => {
    try {
      // (a) a versão 2 fechou por status 3/4 sem data de fechamento: reabre.
      // Estes status significam "em andamento" (3) e "aguardando aceite" (4).
      app
        .db()
        .newQuery(
          'UPDATE bhc_tarefas SET aberta = TRUE ' +
            'WHERE aberta = FALSE AND status IN (3, 4) ' +
            "AND (fechada_em IS NULL OR fechada_em = '')",
        )
        .execute()
    } catch (e) {}

    try {
      // (b) tem data de fechamento mas segue aberta: fecha.
      // É o caso do status 4 com CLOSED_DATE, que a versão 1 errava.
      app
        .db()
        .newQuery(
          'UPDATE bhc_tarefas SET aberta = FALSE ' +
            'WHERE aberta = TRUE AND fechada_em IS NOT NULL AND fechada_em != ""',
        )
        .execute()
    } catch (e) {}
  },
  (app) => {
    // sem volta: as duas direções só aproximam do Bitrix
  },
)
