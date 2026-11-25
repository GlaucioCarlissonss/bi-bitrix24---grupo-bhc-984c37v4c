// REPARO DE DADO — aging das tarefas abertas (corrigido em 25/11/2026)
//
// DEFEITO QUE ESTA MIGRACAO CONSERTA, JA NO BANCO:
// o calculo da faixa de idade vinha, desde o inicio, com o teste de prazo
// ANTES do teste de idade:
//     if (pz === null) faixa = 'sem_prazo' else if (aging <= 30) ...
// Consequencia medida no banco antes desta migracao (176 tarefas abertas):
//     faixa_aging gravada: 0-30 = 69, 31-90 = 9, >90 = 71, sem_prazo = 27
//     idade real por criada_em: 0-30 = 71, 31-90 = 17, >90 = 88
// Ou seja: 27 tarefas (2 + 8 + 17) ficaram em 'sem_prazo' e nao entraram em
// faixa nenhuma. Casos reais: 84867 (232 dias), 95073 e 95075 (99 dias).
//
// O QUE 'sem_prazo' SIGNIFICA AGORA: ausencia de prazo, nao idade. Uma tarefa
// aberta ha 200 dias e sem prazo e '>90' na idade e continua sendo "sem prazo"
// no semaforo (ambar). As tres faixas de idade passam a somar o total aberto.
//
// O codigo ja foi corrigido (pocketbase/hooks/bhc_ingest.js e bhc_importar.js,
// build 0.0.42). Esta migracao aplica a mesma regra ao que ja estava gravado:
// nao espera a proxima coleta para o painel dizer a verdade.
//
// A IDADE E CALCULADA EM DIAS DE SAO PAULO (UTC-3), igual ao hook: dia local =
// floor(ms - 3h / 86400000). Em SQL isso vira o truncamento de julianday dos
// dois lados, que e a mesma conta.
//
// ESCOPO DELIBERADO: mexe em `faixa_aging`/`aging_dias` das tarefas ABERTAS com
// criada_em, e nas colunas de aging do RETRATO MAIS RECENTE de bhc_snapshots.
// Nao apaga linha, nao toca em prazo, status, titulo nem em nenhum outro campo.
// Retrato de dia anterior fica como esta: e o registro do que se sabia naquele
// dia, e recalcular o passado com a tabela de hoje inventaria historia.

migrate(
  (app) => {
    // ---------- 1. faixa e idade de cada tarefa aberta ----------
    // substr(...,1,19) descarta a fracao de segundo e o 'Z' que o driver grava:
    // julianday espera 'YYYY-MM-DD HH:MM:SS'.
    var sqlTarefas =
      'UPDATE bhc_tarefas SET ' +
      " aging_dias = CAST(julianday('now','-3 hours') AS INTEGER) - CAST(julianday(substr(criada_em,1,19),'-3 hours') AS INTEGER), " +
      ' faixa_aging = CASE ' +
      "   WHEN CAST(julianday('now','-3 hours') AS INTEGER) - CAST(julianday(substr(criada_em,1,19),'-3 hours') AS INTEGER) <= 30 THEN '0-30' " +
      "   WHEN CAST(julianday('now','-3 hours') AS INTEGER) - CAST(julianday(substr(criada_em,1,19),'-3 hours') AS INTEGER) <= 90 THEN '31-90' " +
      "   ELSE '>90' END " +
      "WHERE aberta = 1 AND criada_em != '' AND criada_em IS NOT NULL"
    app.db().newQuery(sqlTarefas).execute()

    // ---------- 2. retrato mais recente: aging pela idade, sem_prazo pela coluna ----------
    var coluna = function (faixa) {
      return (
        ' (SELECT COUNT(*) FROM bhc_tarefas t WHERE t.aberta = 1 AND t.removida != 1' +
        ' AND (bhc_snapshots.projeto_group_id = 0 OR t.projeto_group_id = bhc_snapshots.projeto_group_id)' +
        " AND t.faixa_aging = '" +
        faixa +
        "') "
      )
    }
    var sqlSnap =
      'UPDATE bhc_snapshots SET ' +
      ' aging_0_30 = ' +
      coluna('0-30') +
      ',' +
      ' aging_31_90 = ' +
      coluna('31-90') +
      ',' +
      ' aging_90_mais = ' +
      coluna('>90') +
      ',' +
      ' sem_prazo = (SELECT COUNT(*) FROM bhc_tarefas t WHERE t.aberta = 1 AND t.removida != 1' +
      '   AND (bhc_snapshots.projeto_group_id = 0 OR t.projeto_group_id = bhc_snapshots.projeto_group_id)' +
      "   AND (t.prazo IS NULL OR t.prazo = '')) " +
      'WHERE data = (SELECT MAX(data) FROM bhc_snapshots)'

    try {
      app.db().newQuery(sqlSnap).execute()
    } catch (err) {
      // o retrato e conveniencia; se falhar, o proximo ingestao regrava. A
      // correcao das tarefas acima e a que importa e ela ja foi aplicada.
      app.logger().warn('reparo aging: snapshot nao atualizado', 'erro', String(err))
    }
  },
  (app) => {
    // sem volta: a faixa antiga era defeito, nao um estado a restaurar.
    // O down registra a intencao e nao mexe em dado.
    app.logger().info('reparo aging: down sem acao (a faixa antiga era o defeito)')
  },
)
