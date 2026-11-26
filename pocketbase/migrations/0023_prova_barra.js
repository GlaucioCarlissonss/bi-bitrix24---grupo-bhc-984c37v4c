// PROVA DA BARRA DE PROGRESSO — linhas de lote no log, e nada além disso.
//
// POR QUE ESTA MIGRAÇÃO EXISTE: o FIX 1 (lotes dentro do workflow do N8N) não
// pôde ser aplicado nesta rodada — a credencial do N8N não estava no workspace.
// Sem o N8N mandando lotes, não havia como ver a barra funcionando. Estas três
// linhas são EXATAMENTE o que o ingest grava quando recebe um lote (mesmos
// campos, mesmo gatilho, mesmo status) e servem para provar a tela.
//
// O QUE ESTA MIGRAÇÃO NÃO FAZ: não toca em bhc_tarefas. Reenviar tarefa de
// teste pelo ingest reescreveria snapshot_em, comentarios_total e tem_descricao
// de tarefa real — prova não pode custar dado.
//
// A limpeza é a 0024, que roda logo depois de capturada a prova.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('bhc_sync_log')
    const agora = Date.now()
    for (let i = 1; i <= 3; i++) {
      const rec = new Record(col)
      // 2 minutos atrás no primeiro, para a barra já mostrar tempo correndo
      const inicio = new Date(agora - (4 - i) * 60000).toISOString().replace('T', ' ')
      rec.set('iniciado_em', inicio)
      rec.set('status', 'em_andamento')
      rec.set('gatilho', 'lote')
      rec.set('lote', i)
      rec.set('total_lotes', 5)
      rec.set('enviadas', i * 200)
      rec.set('total', 1000)
      rec.set('corrida', 'PROVA-BARRA')
      rec.set('mensagem', 'Lote ' + i + ' de 5: 200 tarefas aplicadas')
      app.save(rec)
    }
  },
  (app) => {
    try {
      const linhas = app.findRecordsByFilter('bhc_sync_log', "corrida = 'PROVA-BARRA'", 'id', 50, 0)
      for (let i = 0; i < linhas.length; i++) app.delete(linhas[i])
    } catch (err) {}
  },
)
