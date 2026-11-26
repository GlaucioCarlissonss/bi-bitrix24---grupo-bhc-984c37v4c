// PROGRESSO DA CARGA EM LOTES — uma linha por lote em bhc_sync_log.
//
// POR QUE AQUI E NÃO NUMA COLEÇÃO NOVA: o log de coletas já é a linha do tempo
// das entradas de dado, e o botão Atualizar já lê dele o "Dados de HH:MM". Uma
// coleção separada criaria duas verdades sobre o mesmo fato (quando o dado
// entrou). O que faltava era o log saber ONDE a carga está.
//
// O QUE ENTRA:
//   lote        qual pedaço da carga chegou (1, 2, 3…)
//   total_lotes quantos pedaços a carga tem ao todo
//   enviadas    tarefas já aplicadas até este lote (acumulado, vem do N8N)
//   total       tarefas da carga inteira (vem do N8N)
//   corrida     identificador opcional da execução, para amarrar os lotes
//
// STATUS ganha 'em_andamento': é o que marca "esta carga não terminou". Sem
// esse valor, uma carga interrompida no lote 3 ficaria indistinguível de uma
// carga fechada — e a barra do botão mentiria dizendo que acabou.
//
// As linhas de lote são filtradas da tela de Coletas e do "Dados de HH:MM":
// elas dizem ONDE a carga está, não que o dado já está pronto.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('bhc_sync_log')
    // campo em coleção existente exige o construtor tipado: objeto literal
    // estoura "could not convert [object Object] to core.Field"
    if (!col.fields.getByName('lote')) {
      col.fields.add(new NumberField({ name: 'lote', onlyInt: true }))
    }
    if (!col.fields.getByName('total_lotes')) {
      col.fields.add(new NumberField({ name: 'total_lotes', onlyInt: true }))
    }
    if (!col.fields.getByName('enviadas')) {
      col.fields.add(new NumberField({ name: 'enviadas', onlyInt: true }))
    }
    if (!col.fields.getByName('total')) {
      col.fields.add(new NumberField({ name: 'total', onlyInt: true }))
    }
    if (!col.fields.getByName('corrida')) {
      col.fields.add(new TextField({ name: 'corrida' }))
    }

    // acrescentar valor a select existente é permitido; trocar o tipo não é
    const st = col.fields.getByName('status')
    if (st && st.values.indexOf('em_andamento') < 0) {
      st.values = st.values.concat(['em_andamento'])
    }

    const idx = 'CREATE INDEX `idx_bhc_log_corrida` ON `bhc_sync_log` (`corrida`)'
    try {
      if (!col.indexes.includes(idx)) col.indexes.push(idx)
    } catch (errIdx) {}

    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('bhc_sync_log')
      const campos = ['lote', 'total_lotes', 'enviadas', 'total', 'corrida']
      for (let i = 0; i < campos.length; i++) {
        if (col.fields.getByName(campos[i])) col.fields.removeByName(campos[i])
      }
      const st = col.fields.getByName('status')
      if (st) {
        st.values = st.values.filter((v) => v !== 'em_andamento')
      }
      app.save(col)
    } catch (err) {}
  },
)
