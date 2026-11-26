// DIAGNOSTICO TEMPORARIO — sera apagado. Descobre o formato real do retorno
// de $app.db().newQuery(...).all() e .one() neste runtime.
routerAdd('GET', '/backend/v1/bhc-diag', (e) => {
  var out = { ok: true, passos: [] }
  function nota(nome, valor) {
    out.passos.push({ passo: nome, valor: valor })
  }

  try {
    var q1 = $app.db().newQuery('SELECT COUNT(*) AS q FROM bhc_tarefas').one()
    nota('one_sem_bind', JSON.stringify(q1) + ' | typeof=' + typeof q1)
  } catch (e1) {
    nota('one_sem_bind_ERRO', String(e1))
  }

  try {
    var q2 = $app.db().newQuery('SELECT COUNT(*) AS q FROM bhc_tarefas').bind({}).one()
    nota('one_com_bind', JSON.stringify(q2) + ' | tipo=' + typeof q2)
  } catch (e2) {
    nota('one_com_bind_ERRO', String(e2))
  }

  try {
    var q3 = $app
      .db()
      .newQuery(
        'SELECT projeto_group_id AS gid, COUNT(*) AS total FROM bhc_tarefas GROUP BY projeto_group_id',
      )
      .bind({})
      .all()
    nota('all_tipo', Object.prototype.toString.call(q3) + ' | len=' + (q3 && q3.length))
    if (q3 && q3.length) {
      nota('all_item0', JSON.stringify(q3[0]))
      var k = Object.keys(q3[0])
      nota('all_keys', k.join(','))
      nota('all_item0_tipo', typeof q3[0] + ' | isArray=' + Array.isArray(q3[0]))
      // tenta leituras alternativas
      try {
        nota('leitura_gid', String(q3[0].gid))
      } catch (eq) {
        nota('leitura_gid_ERRO', String(eq))
      }
      try {
        nota('leitura_indice', String(q3[0][0]) + ' / ' + String(q3[0][1]))
      } catch (ei) {
        nota('leitura_indice_ERRO', String(ei))
      }
    }
  } catch (e3) {
    nota('all_ERRO', String(e3))
  }

  try {
    var q4 = $app.db().newQuery('SELECT COUNT(*) AS q FROM bhc_snapshots').bind({}).one()
    nota('snapshots', JSON.stringify(q4))
  } catch (e4) {
    nota('snapshots_ERRO', String(e4))
  }

  try {
    var q5 = $app
      .db()
      .newQuery('SELECT COUNT(*) AS q FROM bhc_tarefas WHERE painel_id = {:p}')
      .bind({ p: 'x' })
      .one()
    nota('tabela_inexistente', JSON.stringify(q5))
  } catch (e5) {
    nota('tabela_inexistente_ERRO', String(e5).slice(0, 200))
  }

  return e.json(200, out)
})
