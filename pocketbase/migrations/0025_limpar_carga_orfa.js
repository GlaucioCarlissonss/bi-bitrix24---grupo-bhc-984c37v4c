// LIMPEZA DE CARGA ÓRFÃ — linha que ficou "em andamento" sem nunca fechar.
//
// O QUE ACONTECEU: o pacote de 985 tarefas do workflow atual rodou na versão
// anterior do ingest, que gravava SEMPRE gatilho 'lote' + status 'em_andamento'
// esperando um modo:"fechar" que o N8N nunca manda. Resultado: a rota de
// progresso passou a responder em_andamento=true para sempre, e o botão
// Atualizar abriria com a barra girando em cima de uma carga que não existe.
//
// POR QUE É SEGURO APAGAR: só apaga linha de lote que (a) não tem `total`
// (nenhum lote real declarou total), (b) não tem `corrida` (a carga real carrega
// a corrida) e (c) está com status em_andamento. Um lote legítimo sempre traz
// total_lotes e corrida, então não cai neste filtro.
//
// A regra que fica: modo é declarado, não inventado — o ingest agora fecha
// sozinho quando o pacote vem sem modo (ver bhc_ingest.js).
migrate(
  (app) => {
    let apagadas = 0
    try {
      const orfas = app.findRecordsByFilter(
        'bhc_sync_log',
        "gatilho = 'lote' && status = 'em_andamento' && total = 0 && corrida = ''",
        'id',
        100,
        0,
      )
      for (let i = 0; i < orfas.length; i++) {
        app.delete(orfas[i])
        apagadas++
      }
    } catch (err) {
      app.logger().warn('0025: limpeza de carga orfa', 'erro', String(err))
    }
    app.logger().info('0025: linhas de carga orfa removidas', 'n', apagadas)
  },
  (app) => {
    // nada a desfazer: a linha apagada era estado inválido
  },
)
