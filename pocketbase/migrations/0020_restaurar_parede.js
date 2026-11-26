// RESTAURA A SELEÇÃO DO PAINEL DA PAREDE (reparo de dado, não regra).
//
// POR QUE ESTA MIGRAÇÃO EXISTE: em 25/11/2026 a rotina de prova da tarefa
// (máximo 5 por painel) salvou o painel da parede com 5 grupos para testar a
// gravação, e o painel ficou com 5 dos 8 projetos que tinha. Isso é alteração
// da seleção de uma TV que está no ar — e não cabe a uma rotina de teste
// escolher quais projetos a diretoria vê.
//
// A 0019 tentou o mesmo e não pegou nada: procurou slug 'parede' e o slug real
// é 'painel-da-parede'. Esta 0020 casa por nome E por slug, e a condição de
// entrada é estreita: só age se o painel estiver com o subconjunto exato que o
// teste deixou. Se o administrador já tiver ajustado a seleção, não toca.
//
// A regra de máximo 5 continua valendo para SALVAR pela tela e pela rota; ela
// não reescreve sozinha um painel existente. Quem escolhe quais 5 ficam é o
// administrador, com a lista na frente.
migrate(
  (app) => {
    const DEIXADO_PELO_TESTE = [4, 12, 331, 367, 391]
    const ORIGINAL = [331, 367, 391, 4, 12, 437, 387, 311]
    try {
      let achados = app.findRecordsByFilter('bhc_paineis', 'slug = {:s}', '', 5, 0, {
        s: 'painel-da-parede',
      })
      if (!achados.length) {
        achados = app.findRecordsByFilter('bhc_paineis', 'nome = {:n}', '', 5, 0, {
          n: 'Painel da parede',
        })
      }
      if (!achados.length) {
        app.logger().info('0020: painel da parede nao encontrado, nada a fazer')
        return
      }
      const p = achados[0]
      let atuais = []
      try {
        atuais = JSON.parse(p.getString('grupos') || '[]').map(Number)
      } catch (e1) {
        return
      }
      const ordenado = (a) => a.slice().sort((x, y) => x - y)
      const iguais =
        JSON.stringify(ordenado(atuais)) === JSON.stringify(ordenado(DEIXADO_PELO_TESTE))
      if (!iguais) {
        app
          .logger()
          .info(
            '0020: selecao do painel da parede ja e outra, nao mexo',
            'grupos',
            atuais.join(','),
          )
        return
      }
      p.set('grupos', JSON.stringify(ORIGINAL))
      app.save(p)
      // o cache guarda a assinatura dos grupos: sem apagar, a TV serviria o
      // recorte dos 5 por até 30 s
      try {
        app
          .db()
          .newQuery('DELETE FROM bhc_tv_cache WHERE painel_id = {:p}')
          .bind({ p: p.id })
          .execute()
      } catch (e2) {}
      app
        .logger()
        .info('0020: selecao do painel da parede restaurada', 'grupos', ORIGINAL.join(','))
    } catch (e) {
      app.logger().warn('0020: restauracao do painel da parede', 'erro', String(e))
    }
  },
  () => {},
)
