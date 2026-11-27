// SÉRIE SEMANAL — CALCULADA EM JS PURO, SEM SQL (26/11/2026, DONA)
//
// HISTÓRICO DO PROBLEMA (para não repetir):
//   1. `findRecordsByFilter` com filtro composto voltava ZERO neste runtime.
//   2. O formato gravado é '2026-03-30 13:27:17.000Z' — ESPAÇO no lugar do 'T'.
//      `new Date()` devolve Invalid Date, então qualquer parse em JS falhava.
//   3. SQL cru — mesmo ESCRITA, que funciona na ingestão — dá panic do Go nesta
//      rota (500 em 5 ms, sem log de hook). Duas tentativas, as duas em 500.
//
// SOLUÇÃO: nenhuma dessas três. Lê-se com `findRecordsByFilter` SIMPLES (uma
// condição só, que é o que funciona) e a data é tratada como TEXTO:
// 'AAAA-MM-DD' → ano, mês, dia extraídos por índice de string; a semana do ano
// é calculada por aritmética de dias com `Date.UTC`, que recebe números e não
// depende de parse de string.
//
// GET /backend/v1/bhc-serie-refresh?grupo=331   (header X-Bhc-Token)
// Idempotente: apaga as linhas do grupo e regrava.

routerAdd('GET', '/backend/v1/bhc-serie-refresh', (e) => {
  var esperado = ($secrets.get('BHC_EVENTO_TOKEN') || '').trim()
  var recebido = ''
  try {
    recebido = String(e.request.header.get('X-Bhc-Token') || '').trim()
  } catch (errH) {
    recebido = ''
  }
  if (!esperado || recebido !== esperado) {
    return e.json(401, { ok: false, mensagem: 'Token de serviço inválido.' })
  }

  var gidPedido = null
  try {
    var g = String(e.request.url.query().get('grupo') || '').trim()
    if (/^\d+$/.test(g)) gidPedido = parseInt(g, 10)
  } catch (errG) {}

  /* JANELA (27/11/2026, DONA): guarda 26 semanas, não 13.
     O motivo: cada grupo tem a SUA série de 13 semanas, e as 13 de um grupo
     podem começar em data diferente das do outro (o 367 tem tarefas antigas, o
     331 não). Na visão geral a TV junta pela CHAVE e corta nas 13 últimas — se
     cada grupo já chegou truncado em 13, a união vira 15 semanas e o corte joga
     fora dados que existem (medido: 253 → 233 criadas).
     Guardando 26, a união cobre o período inteiro dos dois e o corte da TV nas
     13 últimas passa a ser o único corte — que é onde ele deve estar. */
  var semanas = 26
  try {
    var q = parseInt(String(e.request.url.query().get('semanas') || ''), 10)
    if (!isNaN(q) && q > 0 && q <= 52) semanas = q
  } catch (errS) {}

  /* ---------- lê tudo com filtro SIMPLES e pagina ---------- */
  function lerTodas(filtro) {
    var out = []
    for (var pg = 0; pg < 60; pg++) {
      var lote = $app.findRecordsByFilter('bhc_tarefas', filtro, 'id', 500, pg * 500)
      if (!lote.length) break
      for (var i = 0; i < lote.length; i++) out.push(lote[i])
      if (lote.length < 500) break
    }
    return out
  }

  /* 'AAAA-MM-DD' de '2026-03-30 13:27:17.000Z' — só string, nunca Date */
  function diaTexto(v) {
    var s = String(v || '')
    if (s.length < 10) return null
    if (s.charAt(4) !== '-' || s.charAt(7) !== '-') return null
    return s.slice(0, 10)
  }

  /* semana ISO por aritmética de números: Date.UTC(ano,mes-1,dia) é seguro */
  function chaveSemana(dia) {
    if (!dia) return null
    var a = parseInt(dia.slice(0, 4), 10)
    var m = parseInt(dia.slice(5, 7), 10)
    var d = parseInt(dia.slice(8, 10), 10)
    if (isNaN(a) || isNaN(m) || isNaN(d)) return null
    var ms = Date.UTC(a, m - 1, d)
    var um = Date.UTC(a, 0, 1)
    var semana = Math.floor((ms - um) / 604800000)
    return a + '-' + ('00' + semana).slice(-2)
  }

  /* RÓTULO A PARTIR DA CHAVE ano-semana (27/11/2026)
     A chave é `AAAA-SS`, onde SS é a semana do ano contada de 1º de janeiro.
     Para virar data: 1º de janeiro do ano + SS semanas. É o único jeito de
     TODOS os grupos darem o mesmo rótulo para a mesma semana — a data do
     registro varia de grupo para grupo, a chave não. */
  function rotuloDaChave(chave) {
    var s = String(chave || '')
    if (s.length < 6 || s.charAt(4) !== '-') return ''
    var a = parseInt(s.slice(0, 4), 10)
    var ss = parseInt(s.slice(5, 7), 10)
    if (isNaN(a) || isNaN(ss)) return ''
    var ms = Date.UTC(a, 0, 1) + ss * 604800000
    var d = new Date(ms)
    return ('0' + d.getUTCDate()).slice(-2) + '/' + ('0' + (d.getUTCMonth() + 1)).slice(-2)
  }

  /* rótulo 'dd/mm' do primeiro dia da semana daquele dia (fallback) */
  function rotuloDe(dia) {
    if (!dia) return ''
    var a = parseInt(dia.slice(0, 4), 10)
    var m = parseInt(dia.slice(5, 7), 10)
    var d = parseInt(dia.slice(8, 10), 10)
    if (isNaN(a) || isNaN(m) || isNaN(d)) return ''
    var ms = Date.UTC(a, m - 1, d)
    var dow = new Date(ms).getUTCDay()
    var ini = ms - dow * 86400000
    var di = new Date(ini)
    return ('0' + di.getUTCDate()).slice(-2) + '/' + ('0' + (di.getUTCMonth() + 1)).slice(-2)
  }

  var grupos = []
  if (gidPedido !== null) {
    grupos = [gidPedido]
  } else {
    try {
      var todasProj = lerTodas('removida != true')
      var vistos = {}
      for (var tp = 0; tp < todasProj.length; tp++) {
        var gg = todasProj[tp].getInt('projeto_group_id')
        if (gg > 0 && !vistos[gg]) {
          vistos[gg] = 1
          grupos.push(gg)
        }
      }
    } catch (errGP) {
      grupos = [331, 367]
    }
  }

  var agora = new Date().toISOString().replace('T', ' ')
  var feito = []
  var col = null
  try {
    col = $app.findCollectionByNameOrId('bhc_serie_semana')
  } catch (errCol) {
    return e.json(503, {
      ok: false,
      mensagem: 'Coleção bhc_serie_semana não existe: aplique a migração 0027.',
    })
  }

  /* LEITURA ÚNICA (27/11/2026, DONA): a versão anterior relia a base INTEIRA
     dentro do laço de grupos — 2 varreduras × 61 grupos = 122 leituras de
     7.009 registros. Medido: 1,76 s para UM grupo, o que fazia a chamada sem
     `grupo` estourar o tempo e deixar metade dos projetos sem série.
     Agora lê-se uma vez e acumula num mapa por grupo. Custo total constante. */
  var abertas = []
  try {
    abertas = lerTodas('aberta = true && removida != true')
  } catch (errA) {
    abertas = []
  }
  var fechadas = []
  try {
    fechadas = lerTodas('aberta = false')
  } catch (errF) {
    fechadas = []
  }
  var todas = abertas.concat(fechadas)

  /* acumula por grupo numa passada só */
  var porGrupo = {}
  function bucketDe(g) {
    if (!porGrupo[g]) porGrupo[g] = { mapa: {}, total: 0 }
    return porGrupo[g]
  }
  for (var i = 0; i < todas.length; i++) {
    var r = todas[i]
    var gI = r.getInt('projeto_group_id')
    if (!(gI > 0)) continue
    /* só interessa grupo pedido, quando veio um */
    if (gidPedido !== null && gI !== gidPedido) continue
    var bk = bucketDe(gI)
    bk.total++
    var dc = diaTexto(r.getString('criada_em'))
    var kc = chaveSemana(dc)
    if (kc) {
      if (!bk.mapa[kc]) bk.mapa[kc] = { chave: kc, criadas: 0, fechadas: 0, dia: dc }
      bk.mapa[kc].criadas++
      if (dc < bk.mapa[kc].dia) bk.mapa[kc].dia = dc
    }
    var df = diaTexto(r.getString('fechada_em'))
    var kf = chaveSemana(df)
    if (kf) {
      if (!bk.mapa[kf]) bk.mapa[kf] = { chave: kf, criadas: 0, fechadas: 0, dia: df }
      bk.mapa[kf].fechadas++
      if (df < bk.mapa[kf].dia) bk.mapa[kf].dia = df
    }
  }
  /* a lista de grupos passa a ser a dos que têm dado — mais confiável que
     derivar de uma leitura extra só para descobrir os ids */
  if (gidPedido === null) {
    grupos = Object.keys(porGrupo).map(function (k) {
      return parseInt(k, 10)
    })
  }

  for (var gi = 0; gi < grupos.length; gi++) {
    var gid = grupos[gi]
    var bucket = porGrupo[String(gid)] || { mapa: {}, total: 0 }
    var mapa = bucket.mapa
    var totalProj = bucket.total

    try {
      $app
        .db()
        .newQuery('DELETE FROM bhc_serie_semana WHERE grupo = ' + gid)
        .execute()
    } catch (errD) {
      $app.logger().warn('bhc serie: delete falhou', 'erro', String(errD))
    }

    var chaves = Object.keys(mapa).sort()
    var inicio = Math.max(0, chaves.length - semanas)
    var somaC = 0
    var somaF = 0
    for (var o = inicio; o < chaves.length; o++) {
      var it = mapa[chaves[o]]
      somaC += it.criadas
      somaF += it.fechadas
      var qtdW = o - inicio + 1
      try {
        var reg = new Record(col)
        reg.set('grupo', gid)
        reg.set('chave', it.chave)
        /* rótulo 'dd/mm' + ano curto: sem o ano, duas semanas de meses
           diferentes caíam no mesmo '04/10' e a parede mostrava 13 barras com
           rótulos repetidos (medido: 04/10 e 25/10 apareciam duas vezes). */
        /* RÓTULO = INÍCIO DA SEMANA, NUNCA A DATA DO REGISTRO (27/11/2026).
           O defeito: `it.dia` é o MENOR dia que caiu naquela semana, então a
           mesma semana saía com dois rótulos — o grupo 331 (tarefas do dia 23)
           e o 367 (do dia 25) caíam ambos na semana 2026-34 e a parede
           desenhava "23/08" e "25/08" como se fossem duas semanas. Medido:
           "04/10" e "25/10" apareciam DUAS VEZES no eixo.
           Agora o rótulo é calculado da CHAVE (ano + semana do ano), que é a
           identidade real da semana: todos os grupos dão o mesmo rótulo. */
        var rot = rotuloDaChave(it.chave) || rotuloDe(it.dia) || it.chave
        var anoCurto = String(it.chave).slice(2, 4)
        reg.set('semana', rot + '/' + anoCurto)
        reg.set('criadas', it.criadas)
        reg.set('fechadas', it.fechadas)
        reg.set('media_criadas', Math.round((somaC / qtdW) * 10) / 10)
        reg.set('media_fechadas', Math.round((somaF / qtdW) * 10) / 10)
        reg.set('total_projeto', totalProj)
        reg.set('gerado_em', agora)
        $app.save(reg)
      } catch (errR) {
        $app.logger().warn('bhc serie: gravou ' + it.chave, 'erro', String(errR))
      }
    }

    feito.push({
      grupo: gid,
      semanas: Math.max(0, chaves.length - inicio),
      criadas: somaC,
      fechadas: somaF,
      total: totalProj,
    })
  }

  return e.json(200, { ok: true, grupos: feito, gerado_em: agora })
})
