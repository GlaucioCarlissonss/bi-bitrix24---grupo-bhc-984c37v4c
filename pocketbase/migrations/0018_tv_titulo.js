// TÍTULO DA TV — o cabeçalho da parede é o PAINEL, não o slide.
//
// POR QUE UM CAMPO E NÃO REUSAR `nome`: `nome` é o rótulo interno da lista de
// painéis ("Painel da parede", "Cópia 2"); o título é o que fica escrito no
// topo da televisão, lido de três metros. Separar os dois evita que renomear um
// painel na tela de gestão mude o texto da parede sem ninguém pedir.
//
// SEM VALOR, A TV MOSTRA O `nome` (fallback na rota): painel antigo não fica
// sem título por causa desta migração. E o painel que já está na parede nasce
// com o título preenchido com o próprio nome, para o admin ver o que está no ar
// em vez de um campo vazio.
//
// 60 CARACTERES é o teto do nome do painel: o mesmo teto no título mantém a
// parede previsível — o cabeçalho é dimensionado para caber inteiro, e texto
// sem limite obrigaria a cortar, que é justamente o que não pode acontecer.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('bhc_paineis')
    // campo em coleção existente exige o construtor tipado: objeto literal
    // estoura "could not convert [object Object] to core.Field"
    if (!col.fields.getByName('tv_titulo')) {
      col.fields.add(new TextField({ name: 'tv_titulo', max: 60 }))
    }
    app.save(col)

    // painel existente: o título passa a ser o nome que já está no ar
    try {
      const todos = app.findRecordsByFilter('bhc_paineis', '', 'nome', 200, 0)
      for (let i = 0; i < todos.length; i++) {
        if (!String(todos[i].getString('tv_titulo') || '').trim()) {
          todos[i].set('tv_titulo', todos[i].getString('nome') || 'Painel')
          app.save(todos[i])
        }
      }
    } catch (e) {
      app.logger().warn('0018: titulo inicial do painel', 'erro', String(e))
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('bhc_paineis')
      if (col.fields.getByName('tv_titulo')) col.fields.removeByName('tv_titulo')
      app.save(col)
    } catch (err) {}
  },
)
