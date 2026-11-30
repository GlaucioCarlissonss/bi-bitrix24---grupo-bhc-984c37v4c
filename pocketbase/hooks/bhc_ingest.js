// INGESTÃO EM LOTES — todas as tarefas do portal, sem estourar.
//
// POR QUE MUDOU (25/11/2026, tarefa da DONA): o portal tem ~3.585 abertas em 57
// grupos (~13.450 no total). Mandar tudo numa chamada estoura (medido: 983 já
// davam 500 por timeout). E o custo escondido era pior: a versão anterior
// recalculava o retrato do dia lendo a TABELA INTEIRA a cada chamada.
//
// DOIS MODOS:
//   modo "lote"    → grava só as tarefas do lote (até 300). Barato, idempotente.
//   modo "fechar"  → recalcula projetos, carga e retrato do dia UMA vez e fecha
//                    o log. O N8N manda N lotes e depois UM fechar.
//
// GRUPO 0 = "SEM PROJETO": tarefa do Bitrix sem GROUP_ID (228 abertas medidas).
// Antes eram DESCARTADAS e não apareciam em lugar nenhum. Agora entram no grupo
// 0, que aparece na seleção de painel como "Sem projeto" e tem o seu slide.
// No retrato do dia o grupo 0 grava em -1, porque 0 naquela tabela é o
// CONSOLIDADO desde a primeira versão.
//
// LEITURA: NUNCA por SQL cru nesta app. $app.db().newQuery(...).one()/.all()
// provoca panic do Go, que não é capturável por try/catch do JS (medido hoje:
// a rota devolvia 500 sem mensagem). ESCRITA por SQL cru (INSERT ... ON
// CONFLICT) funciona e continua aqui — é ela que faz o lote ser rápido.
// Leitura é sempre $app.findRecordsByFilter / $app.countRecords.
routerAdd('POST', '/backend/v1/bhc-ingest', (e) => {
  var esperado = ($secrets.get('BHC_INGEST_TOKEN') || '').trim()
  var recebido = ''
  try {
    recebido = e.request.header.get('X-Ingest-Token') || ''
  } catch (err) {
    recebido = ''
  }
  // falha fechada: sem segredo configurado a rota não aceita nada
  if (!esperado) return e.json(503, { ok: false, mensagem: 'BHC_INGEST_TOKEN não configurado.' })
  if (recebido !== esperado)
    return e.json(401, { ok: false, mensagem: 'Token de ingestão inválido.' })

  // ---------- utilidades (inline: nada fora do callback existe em runtime) ----------
  function sqlDat(ms) {
    if (ms === null || ms === undefined) return ''
    return new Date(ms).toISOString().replace('T', ' ')
  }
  function msDe(v) {
    if (v === null || v === undefined || v === '') return null
    var s = String(v)
    var t = new Date(s.replace(' ', 'T')).getTime()
    if (isNaN(t)) t = new Date(s).getTime()
    return isNaN(t) ? null : t
  }
  function diaLocal(ms) {
    return Math.floor((ms - 3 * 3600 * 1000) / 86400000)
  }
  function epoch(v) {
    if (v === null || v === undefined || v === '') return null
    if (typeof v === 'number') return v > 1e12 ? v : v * 1000
    var s = String(v).trim()
    if (/^\d+$/.test(s)) {
      var nn = parseInt(s, 10)
      return nn > 1e12 ? nn : nn * 1000
    }
    var t = new Date(s).getTime()
    if (isNaN(t)) {
      var m = s.match(/^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/)
      if (m) {
        t = new Date(
          m[3] +
            '-' +
            m[2] +
            '-' +
            m[1] +
            'T' +
            m[4] +
            ':' +
            m[5] +
            ':' +
            (m[6] || '00') +
            '-03:00',
        ).getTime()
      }
    }
    return isNaN(t) ? null : t
  }
  function inteiro(v) {
    if (v === null || v === undefined || v === '') return null
    var n = parseInt(String(v), 10)
    return isNaN(n) ? null : n
  }
  function limpar(v) {
    if (v === null || v === undefined) return ''
    return String(v)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }
  // ---------- NOME DO RESPONSÁVEL (corrigido 26/11/2026, tarefa da DONA) ----------
  // FATO MEDIDO: no 331, 86 das 151 abertas tinham responsavel_id válido e
  // responsavel_nome vazio — e o nome EXISTIA em bhc_responsaveis. Era falha de
  // junção na ingestão, não dado ausente. Três defeitos somados:
  //   1) o dicionário de nomes só vinha de corpo.usuarios (o N8N não manda);
  //   2) nome gravado no fechar é "Usuário <id>" quando a pessoa não tem nome —
  //      e esse nome genérico ENTRAVA na tabela como se fosse nome;
  //   3) sem nome nenhum, gravava '' — e a tela mostrando "" virou "Sem
  //      responsável" DUAS vezes (ids diferentes), parecendo duas pessoas.
  // REGRA: no Bitrix o responsável é obrigatório. Nome sempre existe: ou o real
  // (de bhc_responsaveis), ou "Responsável #<id>". NUNCA vazio, e nunca "Sem
  // responsável" — essa frase não é dado, é a tela desistindo.
  function generico(n) {
    var s = String(n || '').trim()
    if (!s) return true
    if (s === 'Sem responsável' || s === 'Sem responsavel') return true
    if (/^Usuário\s+\d+$/.test(s)) return true
    if (/^Usuario\s+\d+$/.test(s)) return true
    if (/^Responsável\s+#\d+$/.test(s)) return true
    return false
  }
  // sem rest params: o runtime dos hooks não é Node e argumento variádico já
  // derrubou build aqui. Três fontes, na ordem de confiança.
  function nomeResponsavel(rid, a, b, c) {
    var fontes = [a, b, c]
    for (var nf = 0; nf < fontes.length; nf++) {
      var cand = limpar(fontes[nf])
      if (cand && !generico(cand)) return cand
    }
    return rid ? 'Responsável #' + rid : ''
  }
  function campo(o, nomes) {
    for (var i = 0; i < nomes.length; i++) {
      var v = o[nomes[i]]
      if (v !== undefined && v !== null && v !== '') return v
    }
    return null
  }
  function n0(v) {
    var x = parseInt(String(v === null || v === undefined ? 0 : v), 10)
    return isNaN(x) ? 0 : x
  }
  function pct(parte, total) {
    return total ? Math.round((parte / total) * 1000) / 10 : 0
  }

  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (err) {
    return e.json(400, { ok: false, mensagem: 'Corpo inválido: esperado JSON.' })
  }

  var agora = epoch(corpo.coletado_em) || Date.now()
  var hojeDia = diaLocal(agora)
  // declarado aqui (fora do modo lote) porque o modo fechar também usa: var
  // dentro do if não existe no outro caminho, e o nome cairia para vazio
  var nomesBase = {}
  var modo = String(corpo.modo || '').toLowerCase()
  if (modo !== 'lote' && modo !== 'fechar') {
    // sem modo explícito: lote grande é lote, pequeno fecha sozinho
    // (compatível com o N8N que já existe e com o envio pela tela)
    var temTarefas = corpo.tarefas || corpo.tasks || corpo.items
    modo = temTarefas && temTarefas.length > 200 ? 'lote' : 'fechar'
  }
  /* MODO INVENTADO x MODO DECLARADO — a diferença decide se a carga fecha.
     O N8N atual (workflow wBvqWUknhmflfRY6) manda tudo num POST só, SEM campo
     modo. Nesse caso o pacote é a carga inteira: ela começa e termina na mesma
     chamada. Sem esta distinção, a linha de progresso ficava "em andamento"
     para sempre e a barra do botão virava erro falso 3 minutos depois — o dado
     tinha entrado, e a tela diria que não.
     Já o N8N em lotes declara modo:"lote" e fecha com modo:"fechar": aí a carga
     continua aberta até o fechamento chegar. */
  var modoDeclarado = corpo.modo !== undefined && String(corpo.modo || '') !== ''
  var cargaUnica = !modoDeclarado && modo === 'lote'

  var out = {
    ok: false,
    modo: modo,
    mensagem: '',
    tarefas: 0,
    ignoradas: 0,
    responsaveis: 0,
    snapshots: 0,
    projetos: 0,
    recebidas: 0,
  }

  // =====================================================================
  // MODO LOTE — só as tarefas
  // =====================================================================
  if (modo === 'lote') {
    var brutasL = corpo.tarefas || corpo.tasks || corpo.items
    /* LOTE SÓ DE PROJETOS (29/11/2026, DONA)
       Antes, lote sem tarefa era recusado com 400 "Nenhuma tarefa no lote".
       Isso criava um buraco real: os NOMES dos projetos vivem no campo
       `projetos`, que só é lido no modo "lote" — e o sync só descobria o nome
       de um projeto quando tinha tarefa dele no mesmo lote. Projeto sem tarefa
       no lote ficava com o genérico "Projeto N" para sempre. E como o modo
       "fechar" ignora `projetos` do corpo (usa o nome que está nas tarefas),
       não havia outro caminho para gravar o nome.
       Agora um lote com `projetos` e sem tarefas é aceito: grava só o cadastro
       de projeto. Zero risco — não toca em tarefa, não recalcula indicador. */
    if (!Array.isArray(brutasL) || !brutasL.length) {
      var projsSo = corpo.projetos
      if (Array.isArray(projsSo) && projsSo.length) {
        var gravados = 0
        var semNome = 0
        for (var ip = 0; ip < projsSo.length; ip++) {
          var gidS = inteiro(projsSo[ip].group_id || projsSo[ip].GROUP_ID)
          var nomeS = limpar(projsSo[ip].nome || projsSo[ip].NAME)
          if (gidS === null || gidS === 0) continue
          if (!nomeS) {
            semNome++
            continue
          }
          try {
            var achS = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, {
              g: gidS,
            })
            var regS
            if (achS.length) {
              regS = achS[0]
            } else {
              regS = new Record($app.findCollectionByNameOrId('bhc_projetos'))
              regS.set('group_id', gidS)
              regS.set('ativo', true)
              regS.set('tarefas_total', 0)
              regS.set('abertas', 0)
            }
            regS.set('nome', nomeS)
            $app.save(regS)
            gravados++
          } catch (errP) {
            $app.logger().warn('bhc lote: projeto', 'grupo', gidS, 'erro', String(errP))
          }
        }
        return e.json(200, {
          ok: true,
          modo: 'lote-projetos',
          mensagem:
            'Cadastro de projetos atualizado: ' +
            gravados +
            ' gravado(s)' +
            (semNome ? ', ' + semNome + ' sem nome' : '') +
            '.',
          projetos: gravados,
          tarefas: 0,
        })
      }
      return e.json(400, { ok: false, mensagem: 'Nenhuma tarefa no lote (campo "tarefas").' })
    }
    // TETO INTERNO (26/11/2026) — a razão do 500 no botão Atualizar.
    //
    // O workflow do N8N manda tudo num POST só. Antes esta rota recusava acima
    // de 300 com 400 "Lote grande demais", e o N8N devolvia 500 ao painel. A
    // conta fechava assim: 900 tarefas → 400 → 500 → botão quebrado.
    //
    // Agora o teto sobe para 2.000 e o pedido é ACEITO em vez de recusado, com
    // uma linha de progresso gravada. Quem manda em lotes de 200 (o certo)
    // continua igual; quem manda um pacote de 900 passa a entrar.
    //
    // O teto de 2.000 NÃO é vaidade: mandar a base inteira numa requisição
    // estoura o tempo da função (medido antes: ~500 s). Acima de 2.000 a
    // resposta é 413 dizendo como fatiar — erro explicado, não 500.
    var FATIA = 300
    if (brutasL.length > 2000) {
      return e.json(413, {
        ok: false,
        mensagem:
          'Pacote grande demais (' +
          brutasL.length +
          '). Mande em lotes de até 200 com {modo:"lote", lote, total_lotes} e um ' +
          '{modo:"fechar"} no fim. Acima de 2.000 numa chamada estoura o tempo.',
      })
    }
    out.recebidas = brutasL.length

    var ROTULO = {
      1: 'Nova',
      2: 'Pendente',
      3: 'Em andamento',
      4: 'Quase concluída',
      5: 'Concluída',
      6: 'Adiada',
      7: 'Recusada',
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
    for (var ipj = 0; ipj < projetosP.length; ipj++) {
      var gidP = inteiro(projetosP[ipj].group_id || projetosP[ipj].GROUP_ID)
      var nomeP = limpar(projetosP[ipj].nome || projetosP[ipj].NAME)
      if (gidP !== null && nomeP) nomesProjeto[String(gidP)] = nomeP
    }
    // nomes reais que já estão no banco: é a ÚNICA fonte que o N8N não manda.
    // 222 linhas = uma página de 500; leitura, não escrita, por
    // findRecordsByFilter (SQL cru de leitura estoura o runtime).
    try {
      var rsBase = $app.findRecordsByFilter('bhc_responsaveis', 'bitrix_id > 0', '', 500, 0)
      for (var irb = 0; irb < rsBase.length; irb++) {
        var bidB = rsBase[irb].getInt('bitrix_id')
        var nomeB = rsBase[irb].getString('nome')
        if (bidB && !generico(nomeB)) nomesBase[String(bidB)] = nomeB
      }
    } catch (errNB) {
      $app.logger().warn('bhc ingest: nomes da base', 'erro', String(errNB))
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
      ') ON CONFLICT(id_bitrix) DO UPDATE SET ' +
      sets.join(', ')

    var normL = []
    for (var i = 0; i < brutasL.length; i++) {
      var b = brutasL[i]
      var idB = inteiro(campo(b, ['id_bitrix', 'id', 'ID', 'taskId']))
      // GRUPO 0 É VÁLIDO: tarefa sem projeto entra como "Sem projeto"
      var gidBruto = campo(b, ['projeto_group_id', 'group_id', 'GROUP_ID'])
      var gid = gidBruto === null ? 0 : inteiro(gidBruto)
      if (gid === null) gid = 0
      if (!idB) {
        out.ignoradas++
        continue
      }
      var st = inteiro(campo(b, ['status', 'STATUS']))
      var pz = epoch(campo(b, ['prazo', 'DEADLINE', 'deadline']))
      var cr = epoch(campo(b, ['criada_em', 'CREATED_DATE', 'createdDate']))
      var fe = epoch(campo(b, ['fechada_em', 'CLOSED_DATE', 'closedDate']))
      var at = epoch(campo(b, ['atividade_em', 'ACTIVITY_DATE', 'activityDate']))
      var uc = epoch(campo(b, ['ultimo_comentario_em', 'ultimoComentarioEm']))
      var rid = inteiro(campo(b, ['responsavel_id', 'RESPONSIBLE_ID', 'responsibleId']))
      var descr = limpar(campo(b, ['descricao', 'DESCRIPTION', 'description']))
      var nomeResp = limpar(campo(b, ['responsavel_nome', 'RESPONSIBLE_NAME', 'responsavelNome']))
      if (rid && nomeResp && !nomes[String(rid)]) nomes[String(rid)] = nomeResp
      var ct = inteiro(campo(b, ['comentarios_total', 'COMMENTS_COUNT', 'commentsCount']))

      var statusV = st === null ? 0 : st
      /* REGRA DE ABERTA — POR DATA DE FECHAMENTO (29/11/2026, DONA, 3ª versão)
         ---------------------------------------------------------------------
         HISTÓRICO DESTA LINHA, porque ela já errou duas vezes:
         1) `statusV !== 5`  -> só o 5 fechava. O status 4 (que TEM data de
            fechamento) ficava aberto para sempre. 1 tarefa no 331.
         2) `!(3 || 4 || 5)` -> fechava também o status 3, e o status 3 NÃO
            significa "deferida": no Bitrix ele é **Em andamento** (o próprio
            dicionário ROTULO deste arquivo diz `3: 'Em andamento'`). Fechou
            por engano 212 tarefas em execução no portal, 11 no 331 — a parede
            caiu de 152 para 141 abertas.
         3) ESTA: a fonte de verdade não é o status, é **ter data de
            fechamento**. Medido no 331: 350 tarefas com status 5 têm
            CLOSED_DATE (100%), e status 3 quase nunca tem (0 de 11).
            FECHADA = tem CLOSED_DATE, ou status 5/7 (concluída/cancelada).
            ABERTA  = todo o resto: 1 novo, 2 em andamento, 3 em execução,
                      4 aguardando aceite, 6 adiada.
         `REAL_STATUS` não ajuda: é o mesmo valor de `status`, só muda o filtro. */
      var fechada = fe !== null || statusV === 5 || statusV === 7
      var aberta = !fechada
      var aging = cr !== null ? hojeDia - diaLocal(cr) : null
      var faixa = ''
      if (aberta) {
        // IDADE VALE PARA TODA ABERTA, COM OU SEM PRAZO (corrigido 2026-11-25)
        if (aging === null || aging <= 30) faixa = '0-30'
        else if (aging <= 90) faixa = '31-90'
        else faixa = '>90'
      }
      var ref = uc !== null ? uc : at
      var parada = aberta && ref !== null ? Math.floor((agora - ref) / 86400000) : 0
      var nomeProj =
        limpar(campo(b, ['projeto_nome', 'projetoNome'])) ||
        nomesProjeto[String(gid)] ||
        (gid === 0 ? 'Sem projeto' : '')

      $app
        .db()
        .newQuery(sqlUpsert)
        .bind({
          id: $security.randomString(15),
          id_bitrix: idB,
          projeto_group_id: gid,
          projeto_nome: nomeProj,
          titulo: limpar(campo(b, ['titulo', 'TITLE', 'title'])),
          status: statusV,
          status_rotulo: ROTULO[statusV] || '',
          prazo: sqlDat(pz),
          criada_em: sqlDat(cr),
          fechada_em: sqlDat(fe),
          atividade_em: sqlDat(at),
          responsavel_id: rid === null ? 0 : rid,
          responsavel_nome: nomeResponsavel(
            rid,
            nomes[String(rid)],
            nomeResp,
            nomesBase[String(rid)],
          ),
          tem_descricao: descr.length > 0 ? 1 : 0,
          comentarios_total: ct === null ? 0 : ct,
          ultimo_comentario_em: sqlDat(uc),
          comentarios_verificados_em: sqlDat(agora),
          aging_dias: aging === null ? 0 : aging,
          faixa_aging: faixa,
          aberta: aberta ? 1 : 0,
          ja_fechou: fe !== null ? 1 : 0,
          reaberta: fe !== null && aberta ? 1 : 0,
          aderente_prazo: fe !== null && pz !== null && fe <= pz ? 1 : 0,
          dias_parada: parada,
          snapshot_em: sqlDat(agora),
          removida: 0,
          created: sqlDat(agora),
          updated: sqlDat(agora),
        })
        .execute()
      out.tarefas++
    }

    // nomes de projeto do lote: o N8N manda o dicionário no primeiro lote e a
    // TV precisa do nome no slide seguinte
    var chavesP = Object.keys(nomesProjeto)
    for (var ikp = 0; ikp < chavesP.length; ikp++) {
      try {
        var gP = parseInt(chavesP[ikp], 10)
        var achP = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, { g: gP })
        if (achP.length) {
          if (achP[0].getString('nome') !== nomesProjeto[chavesP[ikp]]) {
            achP[0].set('nome', nomesProjeto[chavesP[ikp]])
            $app.save(achP[0])
          }
        } else if (gP !== 0) {
          var novoP = new Record($app.findCollectionByNameOrId('bhc_projetos'))
          novoP.set('group_id', gP)
          novoP.set('nome', nomesProjeto[chavesP[ikp]])
          novoP.set('ativo', true)
          novoP.set('tarefas_total', 0)
          novoP.set('abertas', 0)
          novoP.set('ultima_sync', sqlDat(agora))
          $app.save(novoP)
          out.projetos++
        }
      } catch (errNP) {
        $app.logger().warn('bhc ingest lote: projeto', 'erro', String(errNP))
      }
    }

    // ---------- progresso: uma linha por lote (26/11/2026) ----------
    // O N8N manda N lotes e o botão Atualizar precisa mostrar onde a carga
    // está. A linha vai em bhc_sync_log porque é a linha do tempo oficial das
    // entradas de dado — e porque $app.save() emite evento de realtime, então
    // a tela sabe do lote sem ficar perguntando.
    //
    // FALHA DE LOG NÃO DERRUBA O LOTE: o dado já foi aplicado; perder a linha
    // de progresso é ruim, desfazer a carga seria pior.
    var loteN = inteiro(corpo.lote)
    var totalLotesN = inteiro(corpo.total_lotes)
    var totalN = inteiro(corpo.total)
    var enviadasN = inteiro(corpo.enviadas)
    // sem o acumulado do N8N, o melhor honesto é lote × tamanho do lote: os
    // lotes são de tamanho fixo, então a conta bate
    if (enviadasN === null && loteN !== null) enviadasN = loteN * brutasL.length
    try {
      var logLote = new Record($app.findCollectionByNameOrId('bhc_sync_log'))
      logLote.set('iniciado_em', sqlDat(agora))
      // pacote único (N8N antigo, sem modo): a carga começa e fecha aqui mesmo.
      // Declarado como lote: fica aberta até o modo:"fechar" chegar.
      logLote.set('status', cargaUnica ? 'ok' : 'em_andamento')
      if (cargaUnica) logLote.set('terminado_em', sqlDat(agora))
      logLote.set('gatilho', cargaUnica ? 'carga-unica' : 'lote')
      logLote.set('lote', loteN === null ? 0 : loteN)
      logLote.set('total_lotes', totalLotesN === null ? 0 : totalLotesN)
      logLote.set('enviadas', enviadasN === null ? out.tarefas : enviadasN)
      logLote.set('total', totalN === null ? 0 : totalN)
      logLote.set('corrida', limpar(corpo.corrida))
      logLote.set(
        'mensagem',
        'Lote ' +
          (loteN === null ? '?' : loteN) +
          ' de ' +
          (totalLotesN === null ? '?' : totalLotesN) +
          ': ' +
          out.tarefas +
          ' tarefas aplicadas',
      )
      $app.save(logLote)
    } catch (errLogLote) {
      $app.logger().warn('bhc ingest: log do lote', 'erro', String(errLogLote))
    }

    out.ok = true
    out.lote = loteN
    out.total_lotes = totalLotesN
    out.enviadas = enviadasN
    out.mensagem =
      'Lote aplicado: ' +
      out.tarefas +
      ' tarefas' +
      (out.ignoradas ? ', ' + out.ignoradas + ' sem número' : '')
    return e.json(200, out)
  }

  // =====================================================================
  // MODO FECHAR — projetos, carga e retrato do dia, uma vez
  // =====================================================================
  var logRec = new Record($app.findCollectionByNameOrId('bhc_sync_log'))
  logRec.set('iniciado_em', sqlDat(agora))
  logRec.set('gatilho', limpar(corpo.gatilho) || 'carga-completa')

  try {
    // ---------- 1) lê a base inteira UMA vez ----------
    // 13.450 linhas em páginas de 500 = 27 leituras. É o preço de fechar a
    // carga; acontece uma vez por sincronização, não a cada lote.
    var todas = []
    var pagina = 0
    for (;;) {
      var lote = $app.findRecordsByFilter(
        'bhc_tarefas',
        'removida != true',
        'id',
        500,
        pagina * 500,
        {},
      )
      for (var iL = 0; iL < lote.length; iL++) {
        var r = lote[iL]
        todas.push({
          gid: r.getInt('projeto_group_id'),
          nomeProj: r.getString('projeto_nome'),
          status: r.getInt('status'),
          aberta: r.getBool('aberta'),
          prazo: msDe(r.getString('prazo')),
          criada: msDe(r.getString('criada_em')),
          fechada: msDe(r.getString('fechada_em')),
          aging: r.getInt('aging_dias'),
          temDesc: r.getBool('tem_descricao'),
          reab: r.getBool('reaberta'),
          parada: r.getInt('dias_parada'),
          aderente: r.getBool('aderente_prazo'),
          rid: r.getInt('responsavel_id'),
          rnome: r.getString('responsavel_nome'),
        })
      }
      if (lote.length < 500) break
      pagina++
      if (pagina > 60) break
    }
    out.lidas = todas.length

    // ---------- 2) acumuladores por grupo ----------
    function novo() {
      return {
        total: 0,
        abertas: 0,
        wip: 0,
        a30: 0,
        a90: 0,
        a900: 0,
        sp: 0,
        semDesc: 0,
        reab: 0,
        paradas: 0,
        comPrazo: 0,
        aderentes: 0,
        criadas7: 0,
        fechadas7: 0,
        leads: [],
        pessoas: {},
        nome: '',
      }
    }
    /* NOMES DE PROJETO JÁ CONHECIDOS (29/11/2026, DONA)
       Defeito que este bloco conserta: o "fechar" fazia
         var nomeR = Ag.nome || 'Projeto ' + gidR
       e logo abaixo, sempre que Ag.nome vinha vazio, gravava 'Projeto 24'.
       Como o sync completo manda nome só para os grupos que ele conhece, o
       nome REAL já gravado era SOBRESCREVTO por um genérico a cada carga — o
       painel perdia nome que já tinha. Agora o banco é a segunda fonte: o nome
       existente é preservado, e só é trocado por um nome de verdade. */
    var nomesProjetosBase = {}
    try {
      var projsBase = $app.findRecordsByFilter('bhc_projetos', 'group_id > 0', '', 300, 0)
      for (var ipb = 0; ipb < projsBase.length; ipb++) {
        var gidB = projsBase[ipb].getInt('group_id')
        var nomeBase = projsBase[ipb].getString('nome')
        // só guarda nome que não seja o genérico 'Projeto N'
        if (gidB && nomeBase && nomeBase !== 'Projeto ' + gidB) nomesProjetosBase[gidB] = nomeBase
      }
    } catch (errPB) {
      $app.logger().warn('bhc fechar: nomes base', 'erro', String(errPB))
    }

    var porGrupo = {}
    var geral = novo()
    for (var it = 0; it < todas.length; it++) {
      var t = todas[it]
      var chave = String(t.gid)
      if (!porGrupo[chave]) porGrupo[chave] = novo()
      var alvos = [porGrupo[chave], geral]
      for (var ia = 0; ia < alvos.length; ia++) {
        var A = alvos[ia]
        A.total++
        if (t.aberta) {
          A.abertas++
          /* WIP DE VERDADE (29/11/2026, DONA)
           Antes contava status 2, 3 e 4 — mas com a regra de aberta atual
           (aberta = sem data de fechamento e status != 5/7) esse conjunto é
           praticamente o próprio "abertas". Resultado medido no 331:
           wip=152 e abertas=152, idênticos, então o indicador nunca mediu
           progresso, só repetiu a fila. WIP é o que está em execução:
           **status 3 (Em andamento)**. Status 2 é fila, 4 é aguardando. */
          if (t.status === 3) A.wip++
          if (t.prazo === null) A.sp++
          // faixa pela IDADE, não pela gravada: a gravada envelhece entre coletas
          var idade = t.criada !== null ? hojeDia - diaLocal(t.criada) : t.aging || 0
          if (idade > 90) A.a900++
          else if (idade > 30) A.a90++
          else A.a30++
          if (!t.temDesc) A.semDesc++
          if (t.reab) A.reab++
          if (t.parada > 30) A.paradas++
          var rid = String(t.rid)
          if (!A.pessoas[rid]) A.pessoas[rid] = { nome: t.rnome || '', abertas: 0, vencidas: 0 }
          A.pessoas[rid].abertas++
          /* ADERÊNCIA — ABERTA JÁ VENCIDA CONTA NO DIVISOR (30/11/2026, DONA)
             Defeito medido: a parede mostrava 71,7% e o Bitrix, contado por
             fora, dá 55,7%. A diferença de 92 tarefas era uma omissão de um lado
             só — tarefa com prazo estourado e ainda aberta não entrava em nada.
             Ficar fora dos dois lados INFLA o percentual.
             Regra: entra no divisor o que já teve sentença. Aberta com prazo no
             futuro não entra, porque ainda pode ser cumprida. */
          if (t.prazo !== null && t.prazo < agora) {
            A.comPrazo++
            A.pessoas[rid].vencidas++
          }
          if (t.rnome && (!A.pessoas[rid].nome || generico(A.pessoas[rid].nome)))
            A.pessoas[rid].nome = nomeResponsavel(t.rid, t.rnome, nomesBase[String(t.rid)])
        } else if (t.fechada !== null) {
          if (t.prazo !== null) {
            A.comPrazo++
            if (t.aderente) A.aderentes++
          }
          if (t.criada !== null && t.fechada >= t.criada) {
            A.leads.push((t.fechada - t.criada) / 86400000)
          }
          if (agora - t.fechada <= 30 * 86400000) A.fechadas30 = (A.fechadas30 || 0) + 1
        }
        if (t.criada !== null && agora - t.criada <= 7 * 86400000) A.criadas7++
        if (t.fechada !== null && agora - t.fechada <= 7 * 86400000) A.fechadas7++
      }
      if (t.nomeProj && !porGrupo[chave].nome) porGrupo[chave].nome = t.nomeProj
    }

    function mediana(arr) {
      if (!arr.length) return null
      var a = arr.slice(0).sort(function (x, y) {
        return x - y
      })
      var m = Math.floor(a.length / 2)
      return a.length % 2 === 1 ? a[m] : (a[m - 1] + a[m]) / 2
    }

    // ---------- 3) projetos ----------
    var chavesG = Object.keys(porGrupo)
    for (var ipr = 0; ipr < chavesG.length; ipr++) {
      var gidR = parseInt(chavesG[ipr], 10)
      // grupo 0 não vira projeto no cadastro: "Sem projeto" é recorte de painel
      if (gidR === 0) continue
      var Ag = porGrupo[chavesG[ipr]]
      // prioridade: nome vindo na carga > nome real já no banco > genérico
      var nomeR = Ag.nome || nomesProjetosBase[gidR] || 'Projeto ' + gidR
      try {
        var ach = $app.findRecordsByFilter('bhc_projetos', 'group_id = {:g}', '', 1, 0, { g: gidR })
        var reg
        if (ach.length) {
          reg = ach[0]
        } else {
          reg = new Record($app.findCollectionByNameOrId('bhc_projetos'))
          reg.set('group_id', gidR)
          reg.set('ativo', true)
        }
        // grava o nome resolvido; nunca rebaixa um nome real para o genérico
        if (Ag.nome || nomesProjetosBase[gidR] || !reg.getString('nome')) reg.set('nome', nomeR)
        reg.set('tarefas_total', Ag.total)
        reg.set('abertas', Ag.abertas)
        reg.set('ultima_sync', sqlDat(agora))
        $app.save(reg)
        out.projetos++
      } catch (errProj) {
        $app.logger().warn('bhc fechar: projeto', 'erro', String(errProj))
      }
    }

    // ---------- 4) carga por pessoa (apaga e refaz) ----------
    // DUPLICATAS (corrigido 26/11/2026, tarefa da DONA): antes esta carga era
    // gravada por (pessoa × projeto) — 1817 aparecia 9 vezes, 1 aparecia 15. A
    // coleção é "quem está com a fila", não "quem está com a fila em cada
    // projeto": o mesmo Dayvson em duas linhas na tela é leitura errada. Agora
    // é UMA linha por pessoa, somando todos os projetos, em -1 (consolidado).
    // -1 e não 0 porque 0 já significa "Sem projeto" nesta base.
    //
    // NOME REAL: nomesBase é lido nesta rota também — no modo fechar o
    // dicionário de usuarios não veio no corpo, e sem ele o nome virava
    // "Usuário <id>" (o genérico que a TV depois mostrava como se fosse gente).
    try {
      var nomesBaseF = {}
      try {
        var rsF = $app.findRecordsByFilter('bhc_responsaveis', 'bitrix_id > 0', '', 500, 0)
        for (var irf = 0; irf < rsF.length; irf++) {
          var bidF = rsF[irf].getInt('bitrix_id')
          var nomeF = rsF[irf].getString('nome')
          if (bidF && !generico(nomeF)) nomesBaseF[String(bidF)] = nomeF
        }
      } catch (errNF) {
        $app.logger().warn('bhc fechar: nomes da base', 'erro', String(errNF))
      }
      var antigos = $app.findRecordsByFilter('bhc_responsaveis', '', 'id', 500, 0, {})
      for (var iar = 0; iar < antigos.length; iar++) $app.delete(antigos[iar])
      var sqlResp =
        'INSERT INTO bhc_responsaveis (id, bitrix_id, nome, projeto_group_id, abertas, vencidas, fechadas_30d, total, idade_mediana_abertas, created, updated) ' +
        'VALUES ({:id}, {:bid}, {:nome}, {:gid}, {:ab}, {:ve}, {:f30}, {:tt}, {:im}, {:ag}, {:ag})'
      var chavesGP = Object.keys(geral.pessoas)
      for (var irp = 0; irp < chavesGP.length; irp++) {
        var P = geral.pessoas[chavesGP[irp]]
        var bidR = parseInt(chavesGP[irp], 10) || 0
        // id 0 = tarefa sem responsável no Bitrix: não é pessoa, e gravar uma
        // linha sem nome recria o defeito que esta correção remove
        if (!bidR) continue
        $app
          .db()
          .newQuery(sqlResp)
          .bind({
            id: $security.randomString(15),
            bid: bidR,
            nome: nomeResponsavel(bidR, P.nome, nomesBaseF[String(bidR)]),
            gid: -1,
            ab: P.abertas,
            ve: P.vencidas,
            f30: 0,
            tt: P.abertas + P.vencidas,
            im: 0,
            ag: sqlDat(agora),
          })
          .execute()
        out.responsaveis++
      }
    } catch (errResp) {
      $app.logger().warn('bhc fechar: responsaveis', 'erro', String(errResp))
    }

    // ---------- 5) retrato do dia ----------
    // "Sem projeto" grava em -1; 0 é o consolidado desde a migração 0001.
    var diaSem = sqlDat(hojeDia * 86400000 + 3 * 3600000 + 12 * 3600000)
    var sqlSnap =
      'INSERT INTO bhc_snapshots (id, data, projeto_group_id, projeto_nome, abertas, wip, criadas_semana, fechadas_semana, throughput, backlog_delta, lead_time_mediano, aderencia_pct, aging_0_30, aging_31_90, aging_90_mais, sem_prazo, sem_descricao_pct, concentracao_pct, maior_responsavel, paradas_30d, reabertas, created, updated) ' +
      'VALUES ({:id}, {:data}, {:gid}, {:nome}, {:abertas}, {:wip}, {:cs}, {:fs}, {:th}, {:bd}, {:lead}, {:ader}, {:a30}, {:a90}, {:a900}, {:sp}, {:sd}, {:co}, {:maior}, {:par}, {:reab}, {:agora}, {:agora}) ' +
      'ON CONFLICT(data, projeto_group_id) DO UPDATE SET projeto_nome = excluded.projeto_nome, abertas = excluded.abertas, wip = excluded.wip, criadas_semana = excluded.criadas_semana, fechadas_semana = excluded.fechadas_semana, throughput = excluded.throughput, backlog_delta = excluded.backlog_delta, lead_time_mediano = excluded.lead_time_mediano, aderencia_pct = excluded.aderencia_pct, aging_0_30 = excluded.aging_0_30, aging_31_90 = excluded.aging_31_90, aging_90_mais = excluded.aging_90_mais, sem_prazo = excluded.sem_prazo, sem_descricao_pct = excluded.sem_descricao_pct, concentracao_pct = excluded.concentracao_pct, maior_responsavel = excluded.maior_responsavel, paradas_30d = excluded.paradas_30d, reabertas = excluded.reabertas, updated = excluded.updated'

    function gravaSnap(gidSnap, nomeSnap, A) {
      var maiorQ = 0
      var maiorN = ''
      var ks = Object.keys(A.pessoas)
      for (var kk = 0; kk < ks.length; kk++) {
        if (A.pessoas[ks[kk]].abertas > maiorQ) {
          maiorQ = A.pessoas[ks[kk]].abertas
          maiorN = A.pessoas[ks[kk]].nome
        }
      }
      var lead = mediana(A.leads)
      $app
        .db()
        .newQuery(sqlSnap)
        .bind({
          id: $security.randomString(15),
          data: diaSem,
          gid: gidSnap,
          nome: nomeSnap,
          abertas: A.abertas,
          wip: A.wip,
          cs: A.criadas7,
          fs: A.fechadas7,
          th: A.fechadas7,
          bd: A.criadas7 - A.fechadas7,
          lead: lead === null ? 0 : Math.round(lead * 10) / 10,
          ader: pct(A.aderentes, A.comPrazo),
          a30: A.a30,
          a90: A.a90,
          a900: A.a900,
          sp: A.sp,
          sd: pct(A.semDesc, A.abertas),
          co: A.abertas ? pct(maiorQ, A.abertas) : 0,
          maior: maiorN,
          par: A.paradas,
          reab: A.reab,
          agora: sqlDat(agora),
        })
        .execute()
      out.snapshots++
    }

    for (var ig2 = 0; ig2 < chavesG.length; ig2++) {
      var gv = parseInt(chavesG[ig2], 10)
      gravaSnap(
        gv === 0 ? -1 : gv,
        gv === 0 ? 'Sem projeto' : porGrupo[chavesG[ig2]].nome || 'Projeto ' + gv,
        porGrupo[chavesG[ig2]],
      )
    }
    gravaSnap(0, 'Consolidado', geral)

    out.ok = true
    out.mensagem =
      'Carga fechada: ' +
      todas.length +
      ' tarefas lidas, ' +
      chavesG.length +
      ' grupos, ' +
      geral.abertas +
      ' abertas, ' +
      out.snapshots +
      ' snapshots.'
    logRec.set('status', 'ok')
    logRec.set('mensagem', out.mensagem)
    logRec.set('tarefas_lidas', todas.length)
    logRec.set('projetos', out.projetos)
    logRec.set('terminado_em', sqlDat(Date.now()))
    logRec.set('duracao_seg', Math.round((Date.now() - agora) / 1000))
    try {
      $app.save(logRec)
    } catch (errLog) {}

    // dados novos invalidam o cache da TV (a próxima leitura já mostra o certo)
    try {
      var cacheados = $app.findRecordsByFilter('bhc_tv_cache', '', 'id', 200, 0, {})
      for (var ic2 = 0; ic2 < cacheados.length; ic2++) $app.delete(cacheados[ic2])
    } catch (errCache) {}

    return e.json(200, out)
  } catch (errF) {
    out.mensagem = 'Falha ao fechar a carga: ' + String(errF)
    $app.logger().error('bhc fechar falhou', 'erro', String(errF))
    try {
      logRec.set('status', 'erro')
      logRec.set('mensagem', out.mensagem)
      logRec.set('terminado_em', sqlDat(Date.now()))
      $app.save(logRec)
    } catch (errL2) {}
    return e.json(500, out)
  }
})
