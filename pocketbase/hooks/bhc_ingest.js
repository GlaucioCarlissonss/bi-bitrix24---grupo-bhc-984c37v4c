// Ingestao por lote, autenticada por token de servico.
// O webhook do Bitrix24 de escrita/leitura vive fora deste app: a coleta e feita
// por quem tem a credencial e o dado ja lido chega aqui.
// POST /backend/v1/bhc-ingest   header: X-Ingest-Token
// { "coletado_em": "...", "tarefas": [...], "usuarios": [...], "projetos": [...] }
//
// CORRIGIDO EM 24/11/2026: o snapshot era calculado sobre o lote recebido. Um
// evento com uma tarefa gravava "1 aberta, 0 fechada" como retrato do dia e, como
// o snapshot e unico por (data, projeto), destruia o numero bom. Agora ele e
// sempre recalculado a partir da tabela inteira — ver hooks/lib/bhc_comum.js.
//
// ARMADILHA DO JSVM: o callback roda em outro pool de VM, entao NADA declarado
// fora dele e visivel (nem require, nem const). O require tem de ser feito
// DENTRO do callback — foi o QA de integracao que pegou isso.
routerAdd('POST', '/backend/v1/bhc-ingest', (e) => {
  const comum = require(`${__hooks}/lib/bhc_comum.js`)

  var esperado = $secrets.get('BHC_INGEST_TOKEN') || ''
  var recebido = ''
  try {
    recebido = e.request.header.get('X-Ingest-Token') || ''
  } catch (err) {
    recebido = ''
  }
  if (!esperado) return e.json(503, { ok: false, mensagem: 'BHC_INGEST_TOKEN nao configurado.' })
  if (recebido !== esperado)
    return e.json(401, { ok: false, mensagem: 'Token de ingestao invalido.' })

  var out = {
    ok: false,
    mensagem: '',
    tarefas: 0,
    responsaveis: 0,
    snapshots: 0,
    ignoradas: 0,
    projetos: 0,
  }
  var t0 = Date.now()

  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (err) {
    return e.json(400, { ok: false, mensagem: 'Corpo invalido: esperado JSON.' })
  }
  var brutas = corpo.tarefas || corpo.tasks || corpo.items
  if (!Array.isArray(brutas) || !brutas.length) {
    return e.json(400, { ok: false, mensagem: 'Nenhuma tarefa recebida (campo "tarefas").' })
  }

  var agora = comum.msDe(corpo.coletado_em) || Date.now()
  var ROTULO = {
    1: 'Nova',
    2: 'Pendente',
    3: 'Em andamento',
    4: 'Quase concluída',
    5: 'Concluída',
    6: 'Adiada',
    7: 'Recusada',
  }

  function limpar(v) {
    if (v === null || v === undefined) return ''
    return String(v)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }
  function inteiro(v) {
    if (v === null || v === undefined || v === '') return null
    var n = parseInt(String(v), 10)
    return isNaN(n) ? null : n
  }
  function campo(o, nomes) {
    for (var i = 0; i < nomes.length; i++) {
      var v = o[nomes[i]]
      if (v !== undefined && v !== null && v !== '') return v
    }
    return null
  }

  var nomes = {}
  var usuarios = corpo.usuarios || []
  for (var iu = 0; iu < usuarios.length; iu++) {
    var nomeU = limpar(
      usuarios[iu].nome || limpar(usuarios[iu].NAME) + ' ' + limpar(usuarios[iu].LAST_NAME),
    )
    if (usuarios[iu].id && nomeU) nomes[String(usuarios[iu].id)] = nomeU
  }
  var nomesProjeto = {}
  var projetosP = corpo.projetos || []
  for (var ip = 0; ip < projetosP.length; ip++) {
    var gidP = inteiro(projetosP[ip].group_id || projetosP[ip].GROUP_ID)
    var nomeP = limpar(projetosP[ip].nome || projetosP[ip].NAME)
    if (gidP !== null && nomeP) nomesProjeto[String(gidP)] = nomeP
  }

  var logRec = new Record($app.findCollectionByNameOrId('bhc_sync_log'))
  logRec.set('iniciado_em', comum.sqlDat(agora))
  logRec.set('gatilho', limpar(corpo.gatilho) || 'ingestao-externa')

  try {
    var norm = []
    var ignoradas = 0
    for (var i = 0; i < brutas.length; i++) {
      var b = brutas[i]
      var idB = inteiro(campo(b, ['id_bitrix', 'id', 'ID', 'taskId']))
      var gid = inteiro(campo(b, ['projeto_group_id', 'group_id', 'GROUP_ID']))
      if (!idB || gid === null) {
        ignoradas++
        continue
      }
      var st = inteiro(campo(b, ['status', 'STATUS']))
      var pz = comum.msDe(campo(b, ['prazo', 'DEADLINE', 'deadline']))
      var cr = comum.msDe(campo(b, ['criada_em', 'CREATED_DATE', 'createdDate']))
      var fe = comum.msDe(campo(b, ['fechada_em', 'CLOSED_DATE', 'closedDate']))
      var at = comum.msDe(campo(b, ['atividade_em', 'ACTIVITY_DATE', 'activityDate']))
      var uc = comum.msDe(campo(b, ['ultimo_comentario_em', 'ultimoComentarioEm']))
      var rid = inteiro(campo(b, ['responsavel_id', 'RESPONSIBLE_ID', 'responsibleId']))
      var descr = limpar(campo(b, ['descricao', 'DESCRIPTION', 'description']))
      var nomeResp = limpar(campo(b, ['responsavel_nome', 'RESPONSIBLE_NAME', 'responsavelNome']))
      if (rid && nomeResp && !nomes[String(rid)]) nomes[String(rid)] = nomeResp
      var ct = inteiro(campo(b, ['comentarios_total', 'COMMENTS_COUNT', 'commentsCount']))

      var statusV = st === null ? 0 : st
      var aberta = statusV !== 5
      var hojeDia = comum.diaLocal(agora)
      var aging = cr !== null ? hojeDia - comum.diaLocal(cr) : null
      var faixa = ''
      if (aberta) {
        if (pz === null) faixa = 'sem_prazo'
        else if (aging === null || aging <= 30) faixa = '0-30'
        else if (aging <= 90) faixa = '31-90'
        else faixa = '>90'
      }
      var ref = uc !== null ? uc : at
      var parada = aberta && ref !== null ? Math.floor((agora - ref) / 86400000) : 0

      norm.push({
        id_bitrix: idB,
        gid: gid,
        gidNome:
          limpar(campo(b, ['projeto_nome', 'projetoNome'])) || nomesProjeto[String(gid)] || '',
        titulo: limpar(campo(b, ['titulo', 'TITLE', 'title'])),
        status: statusV,
        prazo: pz,
        criada: cr,
        fechada: fe,
        atividade: at,
        ultimoComentario: uc,
        respId: rid === null ? 0 : rid,
        temDescricao: descr.length > 0,
        comentarios: ct === null ? 0 : ct,
        aberta: aberta,
        reaberta: fe !== null && aberta,
        aderente: fe !== null && pz !== null && fe <= pz,
        aging: aging === null ? 0 : aging,
        faixa: faixa,
        parada: parada,
      })
    }

    if (!norm.length) {
      return e.json(400, {
        ok: false,
        mensagem: 'Nenhuma tarefa valida: cada linha precisa de id e do grupo (GROUP_ID).',
      })
    }

    var campos = [
      'id',
      'id_bitrix',
      'projeto_group_id',
      'projeto_nome',
      'titulo',
      'status',
      'status_rotulo',
      'prazo',
      'criada_em',
      'fechada_em',
      'atividade_em',
      'responsavel_id',
      'responsavel_nome',
      'tem_descricao',
      'comentarios_total',
      'ultimo_comentario_em',
      'comentarios_verificados_em',
      'aging_dias',
      'faixa_aging',
      'aberta',
      'ja_fechou',
      'reaberta',
      'aderente_prazo',
      'dias_parada',
      'snapshot_em',
      'removida',
      'created',
      'updated',
    ]
    var marc = []
    for (var m1 = 0; m1 < campos.length; m1++) marc.push('{:' + campos[m1] + '}')
    var sets = []
    for (var m2 = 2; m2 < campos.length; m2++) sets.push(campos[m2] + ' = excluded.' + campos[m2])
    var sqlUpsert =
      'INSERT INTO bhc_tarefas (' +
      campos.join(', ') +
      ') VALUES (' +
      marc.join(', ') +
      ')' +
      ' ON CONFLICT(id_bitrix) DO UPDATE SET ' +
      sets.join(', ')

    var gravadas = 0
    for (var i2 = 0; i2 < norm.length; i2++) {
      var t = norm[i2]
      $app
        .db()
        .newQuery(sqlUpsert)
        .bind({
          id: $security.randomString(15),
          id_bitrix: t.id_bitrix,
          projeto_group_id: t.gid,
          projeto_nome: t.gidNome,
          titulo: t.titulo,
          status: t.status,
          status_rotulo: ROTULO[t.status] || '',
          prazo: comum.sqlDat(t.prazo),
          criada_em: comum.sqlDat(t.criada),
          fechada_em: comum.sqlDat(t.fechada),
          atividade_em: comum.sqlDat(t.atividade),
          responsavel_id: t.respId,
          responsavel_nome: nomes[String(t.respId)] || '',
          tem_descricao: t.temDescricao ? 1 : 0,
          comentarios_total: t.comentarios,
          ultimo_comentario_em: comum.sqlDat(t.ultimoComentario),
          comentarios_verificados_em: comum.sqlDat(agora),
          aging_dias: t.aging,
          faixa_aging: t.faixa,
          aberta: t.aberta ? 1 : 0,
          ja_fechou: t.fechada !== null ? 1 : 0,
          reaberta: t.reaberta ? 1 : 0,
          aderente_prazo: t.aderente ? 1 : 0,
          dias_parada: t.parada,
          snapshot_em: comum.sqlDat(agora),
          removida: 0,
          created: comum.sqlDat(agora),
          updated: comum.sqlDat(agora),
        })
        .execute()
      gravadas++
    }
    out.tarefas = gravadas

    // ---- carga por responsavel (retrato atual) ----
    var sqlResp =
      'INSERT INTO bhc_responsaveis (id, bitrix_id, nome, projeto_group_id, abertas, vencidas, fechadas_30d, total, idade_mediana_abertas, created, updated) ' +
      'VALUES ({:id}, {:bid}, {:nome}, {:gid}, {:abertas}, {:vencidas}, {:f30}, {:total}, {:idade}, {:agora}, {:agora}) ' +
      'ON CONFLICT(bitrix_id, projeto_group_id) DO UPDATE SET nome = excluded.nome, abertas = excluded.abertas, vencidas = excluded.vencidas, fechadas_30d = excluded.fechadas_30d, total = excluded.total, idade_mediana_abertas = excluded.idade_mediana_abertas, updated = excluded.updated'

    var acum = {}
    for (var ir = 0; ir < norm.length; ir++) {
      var tr = norm[ir]
      var alvos = [tr.gid, 0]
      for (var ia = 0; ia < alvos.length; ia++) {
        var ch = String(tr.respId) + '|' + alvos[ia]
        if (!acum[ch])
          acum[ch] = {
            rid: tr.respId,
            gid: alvos[ia],
            abertas: 0,
            vencidas: 0,
            f30: 0,
            total: 0,
            idades: [],
          }
        var rg = acum[ch]
        rg.total++
        if (tr.aberta) {
          rg.abertas++
          if (tr.prazo !== null && tr.prazo < agora) rg.vencidas++
          rg.idades.push(tr.aging)
        } else if (tr.fechada !== null && agora - tr.fechada <= 30 * 86400000) rg.f30++
      }
    }
    var krs = Object.keys(acum)
    for (var kr = 0; kr < krs.length; kr++) {
      var r2 = acum[krs[kr]]
      var md = comum.mediana(r2.idades)
      $app
        .db()
        .newQuery(sqlResp)
        .bind({
          id: $security.randomString(15),
          bid: r2.rid,
          nome: nomes[String(r2.rid)] || 'Usuario ' + r2.rid,
          gid: r2.gid,
          abertas: r2.abertas,
          vencidas: r2.vencidas,
          f30: r2.f30,
          total: r2.total,
          idade: md === null ? 0 : Math.round(md),
          agora: comum.sqlDat(agora),
        })
        .execute()
      out.responsaveis++
    }

    // ---- projetos ----
    var colProjetos = $app.findCollectionByNameOrId('bhc_projetos')
    var gids = {}
    for (var ig = 0; ig < norm.length; ig++) gids[String(norm[ig].gid)] = true
    var listaGids = Object.keys(gids)

    for (var ip2 = 0; ip2 < listaGids.length; ip2++) {
      var gid2 = inteiro(listaGids[ip2])
      var qtd = 0
      var ab = 0
      for (var iz = 0; iz < norm.length; iz++) {
        if (norm[iz].gid !== gid2) continue
        qtd++
        if (norm[iz].aberta) ab++
      }
      var reg = null
      try {
        var achados = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, {
          g: gid2,
        })
        if (achados.length > 0) reg = achados[0]
      } catch (err) {
        reg = null
      }
      if (!reg) {
        reg = new Record(colProjetos)
        reg.set('group_id', gid2)
        reg.set('ativo', true)
      }
      var nomeProj = nomesProjeto[String(gid2)]
      if (nomeProj) reg.set('nome', nomeProj)
      reg.set('tarefas_total', qtd)
      reg.set('abertas', ab)
      reg.set('ultima_sync', comum.sqlDat(agora))
      $app.save(reg)
      out.projetos++
    }

    // ---- retrato do dia: SEMPRE da tabela, nunca do lote ----
    out.snapshots = comum.recomputarSnapshots($app, nomesProjeto)

    out.ok = true
    out.mensagem =
      'Ingestao concluida: ' +
      gravadas +
      ' tarefas, ' +
      out.responsaveis +
      ' linhas de carga, ' +
      out.snapshots +
      ' snapshots.'
    out.ignoradas = ignoradas
    out.duracao_seg = Math.round((Date.now() - t0) / 1000)

    logRec.set('status', 'ok')
    logRec.set('mensagem', out.mensagem)
    logRec.set('tarefas_lidas', gravadas)
    logRec.set('projetos', out.projetos)
    logRec.set('terminado_em', comum.sqlDat(Date.now()))
    logRec.set('duracao_seg', out.duracao_seg)
    try {
      $app.save(logRec)
    } catch (err) {}
    return e.json(200, out)
  } catch (err) {
    out.mensagem = 'Falha na ingestao: ' + String(err)
    $app.logger().error('bhc ingest falhou', 'erro', String(err))
    try {
      logRec.set('status', 'erro')
      logRec.set('mensagem', out.mensagem)
      logRec.set('terminado_em', comum.sqlDat(Date.now()))
      $app.save(logRec)
    } catch (err2) {}
    return e.json(200, out)
  }
})
