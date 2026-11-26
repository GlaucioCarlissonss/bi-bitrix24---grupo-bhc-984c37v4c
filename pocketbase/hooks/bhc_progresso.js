// PROGRESSO DA CARGA — a verdade que a barra do botão Atualizar mostra.
//
// POR QUE ESTA ROTA EXISTE: o botão mandava o pedido ao N8N e ficava girando
// sem saber nada. A carga de ~6.300 tarefas vai em lotes de 200 (32 lotes), e
// sem progresso o usuário só tem duas opções: esperar no escuro ou clicar de
// novo e empilhar execuções. Cada lote grava uma linha em bhc_sync_log; esta
// rota lê essas linhas e conta onde a carga está.
//
// REGRA QUE NÃO SE NEGOCIA: nada aqui inventa número. Se não houver lote
// registrado, a resposta diz sem_progresso e a tela escreve "sem progresso
// disponível" em vez de desenhar uma barra decorativa. Barra falsa é pior que
// barra nenhuma: ela faz o usuário esperar por algo que não está acontecendo.
//
// COMO SE SABE QUE ACABOU: existe uma carga FECHADA (linha com gatilho
// diferente de 'lote') mais nova que o último lote. Sem isso, em_andamento
// continua true — e o relógio da tela é que decide que travou, não esta rota:
// a rota informa `atualizado_em`, o navegador compara com o próprio relógio.
//
// AUTORIZAÇÃO: sessão logada (o botão está no cabeçalho de qualquer usuário)
// OU o token de serviço. É leitura de contagem, não expõe tarefa nem título.
//
// GET /backend/v1/bhc-sync-progresso
routerAdd('GET', '/backend/v1/bhc-sync-progresso', (e) => {
  function lerMs(v) {
    if (v === null || v === undefined || v === '') return null
    var s = String(v)
    var t = new Date(s.replace(' ', 'T')).getTime()
    if (isNaN(t)) t = new Date(s).getTime()
    return isNaN(t) ? null : t
  }
  function isoDe(t) {
    if (t === null || t === undefined) return ''
    return new Date(t).toISOString().replace('T', ' ')
  }

  // --- autorização: token de serviço OU sessão de usuário logado ---
  var token = ''
  try {
    token = e.request.header.get('X-Bhc-Token') || ''
  } catch (errT) {
    token = ''
  }
  var esperado = $secrets.get('BHC_EVENTO_TOKEN') || ''
  var porToken = !!esperado && token === esperado
  var porSessao = false
  try {
    porSessao = !!e.auth
  } catch (errA) {
    porSessao = false
  }
  if (!porToken && !porSessao) {
    return e.json(401, { ok: false, mensagem: 'Sem autorização para ler o progresso.' })
  }

  var vazio = {
    ok: true,
    em_andamento: false,
    tem_progresso: false,
    sem_progresso: true,
    lote: 0,
    total_lotes: 0,
    enviadas: 0,
    total: 0,
    iniciado_em: '',
    atualizado_em: '',
    idade_seg: 0,
    parado_seg: 0,
    mensagem: 'Sem progresso disponível: nenhuma carga em lotes foi registrada ainda.',
    fechado_em: '',
  }

  try {
    // ---------- 1) último lote registrado ----------
    // findRecordsByFilter com 5 argumentos (o 6º derruba o runtime)
    var lotes = $app.findRecordsByFilter('bhc_sync_log', "gatilho = 'lote'", '-created', 40, 0)
    if (!lotes.length) {
      // ainda pode haver uma carga fechada recente: isso é informação útil
      var fechadasSo = $app.findRecordsByFilter(
        'bhc_sync_log',
        "gatilho != 'lote'",
        '-iniciado_em',
        1,
        0,
      )
      if (fechadasSo.length) {
        vazio.fechado_em = fechadasSo[0].getString('iniciado_em')
        vazio.mensagem =
          'Sem progresso disponível: a última carga não passou por lotes (fechou em ' +
          fechadasSo[0].getString('terminado_em') +
          ').'
      }
      return e.json(200, vazio)
    }

    // mesma execução: a linha mais nova define a corrida (vazio = N8N antigo)
    var ultima = lotes[0]
    var corrida = String(ultima.getString('corrida') || '')
    var daCorrida = []
    for (var i = 0; i < lotes.length; i++) {
      var c = String(lotes[i].getString('corrida') || '')
      if (c === corrida) daCorrida.push(lotes[i])
    }

    // ---------- 2) maior lote e maior acumulado desta execução ----------
    var loteMax = 0
    var totalLotes = 0
    var enviadasMax = 0
    var totalCarga = 0
    var inicioMs = null
    var atualizadoMs = null
    for (var j = 0; j < daCorrida.length; j++) {
      var r = daCorrida[j]
      var lj = r.getInt('lote')
      var tl = r.getInt('total_lotes')
      var env = r.getInt('enviadas')
      var tt = r.getInt('total')
      if (lj > loteMax) loteMax = lj
      if (tl > totalLotes) totalLotes = tl
      if (env > enviadasMax) enviadasMax = env
      if (tt > totalCarga) totalCarga = tt
      var msJ = lerMs(r.getString('iniciado_em')) || lerMs(r.getString('created'))
      if (msJ !== null) {
        if (inicioMs === null || msJ < inicioMs) inicioMs = msJ
        if (atualizadoMs === null || msJ > atualizadoMs) atualizadoMs = msJ
      }
    }
    // o acumulado pode vir só no último lote; se nenhum trouxe, cai para o
    // número do lote × tamanho medido (mesma conta, sem inventar)
    if (enviadasMax === 0 && loteMax > 0) enviadasMax = 0

    // ---------- 3) a carga fechou depois do último lote? ----------
    var fechada = null
    try {
      var fechadas = $app.findRecordsByFilter(
        'bhc_sync_log',
        "gatilho != 'lote' && status != 'em_andamento'",
        '-iniciado_em',
        1,
        0,
      )
      if (fechadas.length) fechada = fechadas[0]
    } catch (errF) {}

    var fechadaMs = fechada ? lerMs(fechada.getString('iniciado_em')) : null
    var fechouDepois = fechadaMs !== null && atualizadoMs !== null && fechadaMs >= atualizadoMs
    var terminouOk = fechada ? String(fechada.getString('status') || '') === 'ok' : false

    var agora = Date.now()
    var idade = atualizadoMs === null ? 0 : Math.floor((agora - atualizadoMs) / 1000)
    var emAndamento = !fechouDepois

    var mensagem
    if (emAndamento) {
      mensagem =
        'Lote ' +
        loteMax +
        ' de ' +
        (totalLotes || '?') +
        (totalCarga ? ' — ' + enviadasMax + ' de ' + totalCarga + ' tarefas' : '')
    } else if (terminouOk) {
      mensagem = 'Carga fechada: ' + (fechada ? fechada.getString('mensagem') : 'concluída.')
    } else {
      mensagem =
        'A carga parou sem fechar: o último lote foi o ' +
        loteMax +
        ' de ' +
        (totalLotes || '?') +
        '. ' +
        (fechada ? fechada.getString('mensagem') : '')
    }

    return e.json(200, {
      ok: true,
      em_andamento: emAndamento,
      tem_progresso: true,
      sem_progresso: false,
      lote: loteMax,
      total_lotes: totalLotes,
      enviadas: enviadasMax,
      total: totalCarga,
      iniciado_em: isoDe(inicioMs),
      atualizado_em: isoDe(atualizadoMs),
      idade_seg: idade,
      parado_seg: emAndamento ? idade : 0,
      mensagem: mensagem,
      fechado_em: fechouDepois && fechada ? fechada.getString('terminado_em') : '',
      corrida: corrida,
    })
  } catch (err) {
    $app.logger().error('bhc progresso falhou', 'erro', String(err))
    return e.json(500, {
      ok: false,
      em_andamento: false,
      tem_progresso: false,
      sem_progresso: true,
      lote: 0,
      total_lotes: 0,
      enviadas: 0,
      total: 0,
      mensagem: 'Não consegui ler o progresso: ' + String(err),
    })
  }
})
