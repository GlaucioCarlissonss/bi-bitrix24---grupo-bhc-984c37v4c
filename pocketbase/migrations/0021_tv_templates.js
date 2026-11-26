// TEMPLATES DE VISUAL POR PROJETO + TELA PRIVADA (tarefa da DONA, 26/11/2026).
//
// O QUE MUDA: até aqui cada projeto marcado no painel gerava UM slide, sempre o
// mesmo resumo (números, aging, carga, série, risco). Agora cada projeto pode
// ter 1+ templates e cada template é um slide: gantt, kanban_prazo,
// kanban_basico, grafico, lista_escada — mais o 'resumo' que já existia, que
// fica como padrão para o painel que está na parede não mudar sozinho.
//
// POR QUE UM CAMPO DE TEXTO COM JSON E NÃO UMA COLEÇÃO: a seleção é pequena
// (no máximo 5 projetos × 6 templates), muda junto com o painel e é lida
// inteira em toda requisição da TV. Uma coleção à parte seria uma junção a
// mais no caminho mais quente do sistema, e um painel apagado deixaria linha
// órfã. O formato gravado é:
//   {"331":["gantt","lista_escada"],"367":["kanban_prazo"]}
// A ORDEM do array é a ordem dos slides daquele projeto.
//
// tela_privada: NUNCA nasce ligada. Gantt, kanban e lista mostram título de
// tarefa, e no Bitrix deste cliente o título carrega nome de paciente (medido:
// "SOLICITAR REMOÇÃO DA PAC DAYANNA COSTA"). Com tela_privada=false — o padrão
// de todo painel, inclusive dos que já existem — o servidor devolve o título
// MASCARADO (#id + até 28 caracteres sem nome próprio). Só um painel de sala
// fechada pode pedir o título inteiro, e a tela avisa em vermelho.
//
// Nada é reescrito aqui: painel existente fica com templates vazio, que o
// servidor lê como ['resumo'] — a parede ligada hoje continua idêntica.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('bhc_paineis')
    if (!col.fields.getByName('templates')) {
      col.fields.add(new TextField({ name: 'templates' }))
    }
    if (!col.fields.getByName('tela_privada')) {
      col.fields.add(new BoolField({ name: 'tela_privada' }))
    }
    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('bhc_paineis')
      if (col.fields.getByName('templates')) col.fields.removeByName('templates')
      if (col.fields.getByName('tela_privada')) col.fields.removeByName('tela_privada')
      app.save(col)
    } catch (e) {}
  },
)
