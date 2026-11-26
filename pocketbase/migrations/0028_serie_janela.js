// REPARO — SÉRIE SEMANAL: JANELA DE 3 MESES ALINHADA NO DOMINGO (26/11/2026)
//
// DEFEITOS MEDIDOS ANTES DESTA MIGRAÇÃO (coleção bhc_serie_semana, grupo 331):
//   1. As chaves NÃO eram semanas: `chaveSemana` contava blocos de 7 dias a
//      partir de 1º de janeiro, mas o rótulo era o DOMINGO daquele dia. Dois
//      blocos caíam no mesmo rótulo ('04/10' duas vezes, '25/10' duas vezes) e
//      faltavam semanas no meio (não havia 26/09 nem 18/10).
//   2. A janela não terminava hoje: começava em 16/08 num grupo e trazia 14
//      semanas em outro. A parede mostrava um período que ninguém pediu.
//   3. Somando as barras: 134 criadas / 82 fechadas, enquanto a tela dizia
//      "252 criadas / 206 resolvidas" — o número do rodapé vinha de outra conta.
//
// REGRA DAQUI EM DIANTE (uma só, sem ambiguidade):
//   - semana = DOMINGO a SÁBADO (é o rótulo que já ia para a parede);
//   - `chave` = data do domingo em 'AAAA-MM-DD' — ordena como texto e não
//     repete nunca;
//   - janela = 13 semanas, a última é a que contém hoje, terminando hoje;
//   - toda semana da janela tem linha, mesmo zerada: barra que falta mente
//     sobre o intervalo.
//
// CONFERIDO À MÃO com as tarefas do projeto 331: 30/08 a 26/11 = 134 criadas e
// 78 fechadas — exatamente o que a parede passa a mostrar.
//
// media_criadas/media_fechadas NÃO são calculadas aqui: o hook bhc_tv.js
// recalcula a média móvel DENTRO da janela exibida (a média gravada é
// cumulativa desde o começo da coleção e faria a linha começar alta e descer).
// A coluna fica com o valor da semana só para não ficar nula.
//
// NÃO TOCA em bhc_tarefas, bhc_paineis, bhc_snapshots nem em nenhum outro lugar.
// IDEMPOTENTE: apaga a coleção inteira e regrava a partir das tarefas.

migrate(
  (app) => {
    var agora = new Date().toISOString().replace('T', ' ')
    app.db().newQuery('DELETE FROM bhc_serie_semana').execute()

    // domingo desta semana, no fuso de São Paulo (o mesmo `-3 hours` do hook)
    var hojeLocal = "date('now','-3 hours')"
    var domingo = hojeLocal + ", '-' || strftime('%w', " + hojeLocal + ") || ' days'"
    // primeira semana da janela: 12 semanas antes da atual
    var inicio = 'date(' + domingo + ", '-84 days')"

    var sql =
      'WITH RECURSIVE sem(n, ini) AS (' +
      ' SELECT 0 AS n, ' +
      inicio +
      ' AS ini' +
      ' UNION ALL SELECT n + 1, date(ini, "+7 days") FROM sem WHERE n < 12' +
      '), grupos AS (' +
      ' SELECT DISTINCT projeto_group_id AS g FROM bhc_tarefas' +
      ' WHERE projeto_group_id > 0 AND (removida IS NULL OR removida = 0)' +
      ')' +
      ' INSERT INTO bhc_serie_semana' +
      ' (id, grupo, semana, chave, criadas, fechadas, media_criadas, media_fechadas, total_projeto, gerado_em, created, updated)' +
      ' SELECT substr(lower(hex(randomblob(8))), 1, 15), g.g,' +
      " substr(ini, 9, 2) || '/' || substr(ini, 6, 2), ini," +
      ' (SELECT COUNT(*) FROM bhc_tarefas t WHERE t.projeto_group_id = g.g' +
      "   AND (t.removida IS NULL OR t.removida = 0) AND t.criada_em IS NOT NULL AND t.criada_em != ''" +
      "   AND date(substr(t.criada_em,1,10), '-' || strftime('%w', substr(t.criada_em,1,10)) || ' days') = ini)," +
      ' (SELECT COUNT(*) FROM bhc_tarefas t WHERE t.projeto_group_id = g.g' +
      "   AND (t.removida IS NULL OR t.removida = 0) AND t.fechada_em IS NOT NULL AND t.fechada_em != ''" +
      "   AND date(substr(t.fechada_em,1,10), '-' || strftime('%w', substr(t.fechada_em,1,10)) || ' days') = ini)," +
      ' 0, 0,' +
      ' (SELECT COUNT(*) FROM bhc_tarefas t WHERE t.projeto_group_id = g.g' +
      '   AND (t.removida IS NULL OR t.removida = 0)),' +
      ' {:agora}, {:agora}, {:agora}' +
      ' FROM grupos g CROSS JOIN sem ORDER BY g.g, ini'

    app.db().newQuery(sql).bind({ agora: agora }).execute()
    app.logger().info('serie semanal: 13 semanas alinhadas no domingo, terminando hoje')
  },
  (app) => {
    app.logger().info('serie semanal: down sem acao (a janela anterior era o defeito)')
  },
)
