// REPARO DE DADO — o nome do responsável (26/11/2026, tarefa da DONA)
//
// DEFEITO, MEDIDO NO BANCO ANTES DESTA MIGRAÇÃO (projeto 331):
//   151 tarefas abertas, 86 delas com responsavel_id VÁLIDO e
//   responsavel_nome = '' — e o nome EXISTIA em bhc_responsaveis
//   (1817 = Dayvson, 30 = Sara, 80 = Paulo, 26 = Miqueias, 22 = Lucas,
//   1 = Glaucio). Não era dado ausente: era falha de junção na ingestão.
//   O código já foi corrigido (bhc_ingest.js / bhc_importar.js / bhc_tv.js).
//
// SEGUNDO DEFEITO, que esta migração também conserta:
//   bhc_responsaveis tinha DUPLICATAS — 222 linhas para ~120 pessoas. A carga
//   era gravada por (pessoa × projeto): 1817 aparecia 9 vezes, 1 aparecia 15.
//   Nine delas com nome genérico "Usuário N", que virava nome de gente na tela.
//   Agora é UMA linha por pessoa (gid = -1 = consolidado; 0 já é "Sem projeto").
//
// O QUE ESTA MIGRAÇÃO TOCA:
//   1. responsavel_nome de TODAS as tarefas com id > 0 que estejam vazias ou
//      com nome genérico: nome real de bhc_responsaveis, senão
//      "Responsável #<id>". O responsável é obrigatório no Bitrix, então
//      vazio não é um estado legítimo — é a tela desistindo do dado.
//   2. bhc_responsaveis: apaga as 222 linhas e regrava uma por pessoa,
//      somando abertas/vencidas/fechadas/total de todos os projetos.
//
// NÃO TOCA em título, prazo, status, projeto, aging, nem em bhc_snapshots.
// IDEMPOTENTE: rodar de novo dá o mesmo resultado (o passo 1 não acha mais
// vazio, o passo 2 recria a partir da mesma agregação).

migrate(
  (app) => {
    var NOME_REAL =
      "r.nome != '' AND r.nome != 'Sem responsável' AND r.nome != 'Sem responsavel'" +
      " AND r.nome NOT LIKE 'Usuário %' AND r.nome NOT LIKE 'Usuario %'" +
      " AND r.nome NOT LIKE 'Responsável #%' AND r.nome NOT LIKE 'Responsavel #%'"
    var VAZIO_OU_GENERICO =
      "(responsavel_nome IS NULL OR responsavel_nome = ''" +
      " OR responsavel_nome = 'Sem responsável' OR responsavel_nome = 'Sem responsavel'" +
      " OR responsavel_nome LIKE 'Usuário %' OR responsavel_nome LIKE 'Usuario %'" +
      " OR responsavel_nome LIKE 'Responsável #%' OR responsavel_nome LIKE 'Responsavel #%')"

    // ---------- 1a. nome real, vindo de bhc_responsaveis ----------
    app
      .db()
      .newQuery(
        'UPDATE bhc_tarefas SET responsavel_nome = COALESCE((' +
          ' SELECT r.nome FROM bhc_responsaveis r' +
          ' WHERE r.bitrix_id = bhc_tarefas.responsavel_id AND ' +
          NOME_REAL +
          " LIMIT 1), 'Responsável #' || responsavel_id) " +
          'WHERE responsavel_id > 0 AND ' +
          VAZIO_OU_GENERICO,
      )
      .execute()

    // ---------- 1b. quem não tem nome em lugar nenhum ----------
    // Não inventa nome de pessoa: "Responsável #2281" é honesto e responde "de
    // quem é esta fila?" sem fingir que sabe. Só aparece se a pessoa não tiver
    // nome em nenhum registro desta base.
    app
      .db()
      .newQuery(
        "UPDATE bhc_tarefas SET responsavel_nome = 'Responsável #' || responsavel_id " +
          'WHERE responsavel_id > 0 AND ' +
          VAZIO_OU_GENERICO,
      )
      .execute()

    // ---------- 2. uma linha por pessoa ----------
    var agora = new Date().toISOString().replace('T', ' ')
    var corte = new Date(Date.now() - 30 * 86400000).toISOString().replace('T', ' ')
    app.db().newQuery('DELETE FROM bhc_responsaveis').execute()
    app
      .db()
      .newQuery(
        'INSERT INTO bhc_responsaveis (id, bitrix_id, nome, projeto_group_id, abertas, vencidas, fechadas_30d, total, idade_mediana_abertas, created, updated) ' +
          'SELECT substr(lower(hex(randomblob(8))), 1, 15) AS id, responsavel_id AS bitrix_id, ' +
          ' MAX(responsavel_nome) AS nome, -1 AS projeto_group_id, ' +
          ' SUM(CASE WHEN aberta = 1 THEN 1 ELSE 0 END) AS abertas, ' +
          " SUM(CASE WHEN aberta = 1 AND prazo IS NOT NULL AND prazo != '' AND prazo < {:agora} THEN 1 ELSE 0 END) AS vencidas, " +
          " SUM(CASE WHEN aberta = 0 AND fechada_em IS NOT NULL AND fechada_em != '' AND fechada_em >= {:corte} THEN 1 ELSE 0 END) AS fechadas_30d, " +
          // AVG volta NULL quando a pessoa só tem tarefa fechada, e a coluna é
          // NOT NULL no SQLite: COALESCE resolve sem mentir (0 = não há aberta).
          ' COUNT(*) AS total, COALESCE(AVG(CASE WHEN aberta = 1 THEN aging_dias ELSE NULL END), 0) AS idade_mediana_abertas, ' +
          ' {:agora} AS created, {:agora} AS updated ' +
          'FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0) AND responsavel_id > 0 ' +
          'GROUP BY responsavel_id',
      )
      .bind({ agora: agora, corte: corte })
      .execute()

    // SEM contagem final por SQL cru: leitura por SQL cru neste runtime dá
    // panic do Go que o try/catch do JS não pega (medido no projeto). Escrita
    // por SQL cru funciona, e é só disso que esta migração precisa. A prova do
    // resultado é feita por fora, pela API.
    app.logger().info('reparo responsavel: nomes preenchidos e uma linha por pessoa')
  },
  (app) => {
    // sem volta: o estado anterior era defeito (nome vazio e pessoa repetida),
    // não um estado a restaurar. O down registra a intenção e não mexe em dado.
    app.logger().info('reparo responsavel: down sem ação')
  },
)
