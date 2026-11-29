// MIGRAÇÃO — CORREÇÃO DE "ABERTA" (29/11/2026, DONA)
//
// O QUE ESTAVA ERRADO: o cliente do BI calculava
//     var aberta = statusV !== 5
// e só o status 5 (concluída) fechava a tarefa. Os status 3 (feita/deferida) e
// 4 (suprimida) continuavam marcados como ABERTOS para sempre.
//
// MEDIDO no projeto 331: 12 tarefas com status 3 ou 4 apareciam abertas no BI
// enquanto o Bitrix já não as contava. Efeito na parede: 153 abertas contra 141
// reais; Dayvson com 88 quando o Bitrix mostra 80; Sara com 45 contra 44.
//
// Esta migração corrige o que JÁ ESTÁ GRAVADO, sem depender de nova carga.
// É idempotente: rodar duas vezes dá o mesmo resultado.
//
// A REGRA, do Bitrix (task.status): 1 novo, 2 em andamento, 3 deferida,
// 4 suprimida, 5 concluída, 6 adiada. ABERTA = 1, 2 ou 6.
migrate(
  (app) => {
    // ESCRITA por SQL é o que funciona neste runtime (a LEITURA crua dá panic
    // do Go); a ingestão em produção usa o mesmo caminho.
    try {
      app
        .db()
        .newQuery(
          'UPDATE bhc_tarefas SET aberta = FALSE ' + 'WHERE aberta = TRUE AND status IN (3, 4, 5)',
        )
        .execute()
    } catch (e) {
      // tabela pode não existir numa instalação nova: nada a corrigir
    }
  },
  (app) => {
    // não há volta: a correção só torna o dado fiel ao Bitrix
  },
)
