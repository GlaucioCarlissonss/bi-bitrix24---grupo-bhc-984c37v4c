// RECONCILIAÇÃO — apaga do BI a tarefa que não existe mais no Bitrix.
//
// POR QUE EXISTE (01/12/2026, DONA): a ingestão só faz UPSERT. Tarefa apagada
// no Bitrix NUNCA sai do painel: em 01/12 havia 28 fantasmas (13.682 linhas no
// BI contra 13.654 no portal, e zero no sentido contrário — o BI é superconjunto
// exato). Um deles era do 331 e aberto (102231), o que fazia a parede do
// SpinCare mentir por 1 e a conferência do sync acusar DIVERGE=1.
// Marcar `removida = true` não resolve: o filtro `removida != true` custava 23 s
// e foi REMOVIDO das consultas do painel em 01/12 — linha marcada continuaria
// contando. Aqui a linha sai da tabela.
//
// TRAVAS (uma leitura parcial do Bitrix apagaria a base):
//   1) `lidas` tem de ser >= 10.000 — abaixo disso é leitura quebrada, não portal;
//   2) `ids_bitrix` tem de ter exatamente `lidas` ids;
//   3) no máximo `max_apagar` (padrão 200) candidatos, senão recusa e não apaga
//      nada — 200 já é muito mais do que o Bitrix apaga num dia normal;
//   4) o que não estiver na lista de vivos é candidato; ids de teste
//      (>= 900.000.000) só saem se estiverem explicitamente fora da lista.
//
// Chamada: POST /backend/v1/bhc-reconciliar
//   header: X-Ingest-Token
//   body: { "ids_bitrix": [1,2,3,...], "lidas": 13654, "max_apagar": 200 }
routerAdd('POST', '/backend/v1/bhc-reconciliar', (e) => {
  var esperado = ($secrets.get('BHC_INGEST_TOKEN') || '').trim()
  var recebido = ''
  try {
    recebido = e.request.header.get('X-Ingest-Token') || ''
  } catch (err) {
    recebido = ''
  }
  if (!esperado) return e.json(503, { ok: false, mensagem: 'BHC_INGEST_TOKEN não configurado.' })
  if (recebido !== esperado)
    return e.json(401, { ok: false, mensagem: 'Token de ingestão inválido.' })

  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (err) {
    return e.json(400, { ok: false, mensagem: 'Corpo inválido: esperado JSON.' })
  }

  var ids = corpo.ids_bitrix
  var lidas = parseInt(corpo.lidas, 10) || 0
  var maxApagar = parseInt(corpo.max_apagar, 10)
  if (isNaN(maxApagar) || maxApagar <= 0) maxApagar = 200

  // MODO PROJETO (02/12/2026, DONA): quando o corpo traz `projeto`, a lista é
  // a dos vivos DAQUELE projeto e a varredura fica restrita a ele. Sem esta
  // restrição, a chamada do 331 (≈493 ids) apagaria as outras 13 mil linhas do
  // BI. O modo global exige o portal inteiro (>= 10.000); o modo projeto exige
  // pelo menos 10 ids e recusa qualquer varredura fora do group_id.
  var projeto = parseInt(corpo.projeto, 10)
  var escopoProjeto = !isNaN(projeto) && projeto > 0

  if (!Array.isArray(ids))
    return e.json(400, {
      ok: false,
      mensagem: 'ids_bitrix ausente: é a lista do que existe hoje no Bitrix.',
    })
  if (escopoProjeto) {
    if (lidas < 10)
      return e.json(400, {
        ok: false,
        mensagem: 'Recusado: projeto ' + projeto + ' com lidas=' + lidas + ' (< 10).',
      })
  } else if (lidas < 10000) {
    return e.json(400, {
      ok: false,
      mensagem: 'Recusado: lidas=' + lidas + ' (< 10.000). Leitura parcial não apaga nada.',
    })
  }
  if (ids.length !== lidas)
    return e.json(400, {
      ok: false,
      mensagem: 'Recusado: ids_bitrix tem ' + ids.length + ' ids e lidas diz ' + lidas + '.',
    })

  var vivos = {}
  for (var i = 0; i < ids.length; i++) {
    var n = parseInt(String(ids[i]), 10)
    if (!isNaN(n)) vivos[String(n)] = true
  }

  // ---------- 1) varre a base inteira e separa os candidatos ----------
  var candidatos = []
  var pagina = 0
  try {
    for (;;) {
      var filtroVarredura = escopoProjeto ? 'projeto_group_id = {:g}' : ''
      var lote = $app.findRecordsByFilter(
        'bhc_tarefas',
        filtroVarredura,
        'id',
        500,
        pagina * 500,
        escopoProjeto ? { g: projeto } : {},
      )
      for (var k = 0; k < lote.length; k++) {
        var idb = lote[k].getInt('id_bitrix')
        if (!vivos[String(idb)]) candidatos.push(lote[k])
      }
      if (lote.length < 500) break
      pagina++
      if (pagina > 60) break
    }
  } catch (errL) {
    return e.json(500, { ok: false, mensagem: 'Falha ao varrer bhc_tarefas: ' + String(errL) })
  }

  if (candidatos.length > maxApagar) {
    var amostra = []
    for (var a = 0; a < candidatos.length && a < 20; a++)
      amostra.push(candidatos[a].getInt('id_bitrix'))
    return e.json(409, {
      ok: false,
      mensagem:
        'Recusado: ' +
        candidatos.length +
        ' candidatos (> ' +
        maxApagar +
        '). Sinal de leitura parcial, não de exclusão real. Nada foi apagado.',
      amostra: amostra,
    })
  }

  // ---------- 2) apaga ----------
  var apagados = []
  var porProjeto = {}
  var erros = []
  for (var c = 0; c < candidatos.length; c++) {
    var idc = candidatos[c].getInt('id_bitrix')
    var gidc = candidatos[c].getInt('projeto_group_id')
    try {
      apagados.push(idc)
      porProjeto[String(gidc)] = (porProjeto[String(gidc)] || 0) + 1
      $app.delete(candidatos[c])
    } catch (errD) {
      erros.push(idc + ': ' + String(errD))
    }
  }

  // ---------- 3) contadores dos projetos afetados ----------
  // o `fechar` recalcula tudo, mas a rota também pode rodar sozinha: aqui só
  // os grupos que perderam linha, para não varrer 13 mil registros de novo
  var gidsAfetados = Object.keys(porProjeto)
  var projetosRecalculados = 0
  for (var g = 0; g < gidsAfetados.length; g++) {
    var gidA = parseInt(gidsAfetados[g], 10)
    if (!gidA) continue
    try {
      var achP = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, { g: gidA })
      if (!achP.length) continue
      var totA = $app.findRecordsByFilter('bhc_tarefas', 'projeto_group_id = {:g}', '', 2000, 0, {
        g: gidA,
      })
      var abA = $app.findRecordsByFilter(
        'bhc_tarefas',
        'projeto_group_id = {:g} && aberta = true',
        '',
        2000,
        0,
        { g: gidA },
      )
      achP[0].set('tarefas_total', totA.length)
      achP[0].set('abertas', abA.length)
      $app.save(achP[0])
      projetosRecalculados++
    } catch (errP) {
      $app.logger().warn('bhc reconciliar: projeto', 'grupo', gidA, 'erro', String(errP))
    }
  }

  $app.logger().info('bhc reconciliar', 'apagados', apagados.length, 'lidas', lidas)
  return e.json(200, {
    ok: true,
    lidas: lidas,
    candidatos: candidatos.length,
    total_apagado: apagados.length,
    apagados: apagados,
    por_projeto: porProjeto,
    projetos_recalculados: projetosRecalculados,
    erros: erros,
    mensagem:
      'Reconciliação: ' +
      apagados.length +
      ' fantasma(s) removido(s) de ' +
      lidas +
      ' tarefas vivas no Bitrix.',
  })
})
