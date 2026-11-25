// Carrossel da TV: quantos segundos cada slide fica na tela.
//
// POR QUE UM CAMPO E NAO UMA CONSTANTE NO CODIGO: o tempo de leitura depende
// da sala, nao do programa. Numa TV de corredor, 20 s bastam para ler cinco
// numeros; numa sala de reuniao, 40 s deixam a conversa acompanhar. Mudar isso
// nao pode exigir build novo, e por isso mora em bhc_config, editavel em
// /tv/config.
//
// O piso de 10 s e regra de produto, nao preferencia: abaixo disso a tela troca
// antes de o olho terminar de ler o numero grande, e o painel vira ruido.
// O teto de 600 s existe para o rodizio nao virar, na pratica, tela parada sem
// ninguem perceber.
//
// O campo nasce com 20 s gravado no registro existente: sem valor, a TV teria
// que supor um padrao em cada leitura, e suposicao espalhada em tela e como
// bug de data — aparece so quando muda.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('bhc_config')
    // campo em colecao existente exige o construtor tipado: objeto literal
    // estoura "could not convert [object Object] to core.Field"
    if (!col.fields.getByName('tv_segundos_slide')) {
      col.fields.add(
        new NumberField({ name: 'tv_segundos_slide', onlyInt: true, min: 10, max: 600 }),
      )
    }
    app.save(col)

    try {
      const achados = app.findRecordsByFilter('bhc_config', '', '', 1, 0)
      if (achados.length) {
        const atual = achados[0].getInt('tv_segundos_slide')
        if (!atual || atual < 10) {
          achados[0].set('tv_segundos_slide', 20)
          app.save(achados[0])
        }
      }
    } catch (err) {
      // config ausente nao impede a migracao: a rota aplica o padrao de 20
      app.logger().warn('0016: config da TV ausente', 'erro', String(err))
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('bhc_config')
      const campo = col.fields.getByName('tv_segundos_slide')
      if (campo) col.fields.removeByName('tv_segundos_slide')
      app.save(col)
    } catch (err) {}
  },
)
