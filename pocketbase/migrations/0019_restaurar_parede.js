// RESTAURA A SELEÇÃO DO PAINEL DA PAREDE (reparo de dado, não regra).
//
// POR QUE ESTA MIGRAÇÃO EXISTE: em 25/11/2026 a rotina de prova da tarefa
// (maximo 5 por painel) salvou o painel da parede com os 5 primeiros grupos
// para testar a gravação, e o painel ficou com 5 dos 8 projetos que tinha. Isso
// é uma alteração de seleção da TV que está no ar — e não cabe a uma rotina de
// teste escolher quais projetos a diretoria vê.
//
// O QUE ESTA MIGRAÇÃO FAZ: devolve ao painel da parede exatamente os 8 grupos
// anteriores. A regra de máximo 5 continua valendo para SALVAR pela tela e pela
// rota; ela não reescreve sozinha um painel existente — quem escolhe quais 5
// ficam é o administrador, com a lista na frente. Até essa escolha, a TV mostra
// o mesmo recorte de antes.
//
// A CONDIÇÃO DE ENTRADA é estreita de propósito: só age se o painel estiver
// exatamente com o subconjunto que o teste deixou. Se o administrador já tiver
// ajustado a seleção, esta migração não toca em nada.
migrate(
  (app) => {
    const DEIXADO_PELO_TESTE = [331, 367, 391, 4, 12]
    const ORIGINAL = [331, 367, 391, 4, 12, 437, 387, 311]
    try {
      const achados = app.findRecordsByFilter('bhc_paineis', 'slug = {:s}', '', 5, 0, {
        s: 'parede',
      })
      if (!achados.length) return
      const p = achados[0]
      let atuais = []
      try {
        atuais = JSON.parse(p.getString('grupos') || '[]')
      } catch (e1) {
        return
      }
      const igual = (a, b) =>
        a.length === b.length &&
        a
          .slice()
          .sort((x, y) => x - y)
          .every((v, i) => v === b.slice().sort((x, y) => x - y)[i])
      if (!igual(atuais.map(Number), DEIXADO_PELO_TESTE)) {
        app
          .logger()
          .info('0019: painel da parede ja tem outra selecao, nao mexo', 'grupos', atuais.join(','))
        return
      }
      p.set('grupos', JSON.stringify(ORIGINAL))
      app.save(p)
      // o cache do painel guarda a assinatura dos grupos: sem apagar, a TV
      // serviria o recorte dos 5 por até 30 s
      try {
        app
          .db()
          .newQuery('DELETE FROM bhc_tv_cache WHERE painel_id = {:p}')
          .bind({ p: p.id })
          .execute()
      } catch (e2) {}
      app
        .logger()
        .info('0019: selecao do painel da parede restaurada', 'grupos', ORIGINAL.join(','))
    } catch (e) {
      app.logger().warn('0019: restauracao do painel da parede', 'erro', String(e))
    }
  },
  () => {},
)
