// SÉRIE SEMANAL — AGREGA POR SQL E GRAVA (26/11/2026, DONA)
//
// O QUE FAZ: para cada projeto pedido, agrega as tarefas por semana do ano
// (criadas por `criada_em`, fechadas por `fechada_em`) e grava o resultado em
// bhc_serie_semana. A TV lê essa coleção pela API normal.
//
// POR QUE ASSIM: LEITURA por SQL cru neste runtime provoca panic do Go, que o
// try/catch do JS não pega — a rota voltava 500 em 5 ms sem log de hook
// (medido hoje com GET /backend/v1/bhc-serie). ESCRITA por SQL funciona: é o
// mesmo caminho que o bhc_ingest.js usa em produção.
//
// COMO CHAMAR: GET /backend/v1/bhc-serie-refresh?grupo=331  (ou sem grupo, que
// faz TODOS os projetos com tarefa). Header X-Bhc-Token.
//
// IDEMPOTENTE: apaga as linhas daquele grupo e regrava. Rodar 10x dá o mesmo.
//
// O FORMATO DE DATA é o motivo de o card estar curto: o PocketBase grava
// '2026-03-30 13:27:17.000Z' — com ESPAÇO no lugar do 'T'. `new Date()` do JSVM
// devolve Invalid Date para isso, e foi por isso que as tentativas anteriores
// voltaram zero. Aqui a data é tratada como TEXTO: `substr(criada_em,1,10)` dá
// 'AAAA-MM-DD', que o SQLite entende.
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

  var semanas = 13
  try {
    var q = parseInt(String(e.request.url.query().get('semanas') || ''), 10)
    if (!isNaN(q) && q > 0 && q <= 26) semanas = q
  } catch (errS) {}

  // ---------- quais grupos processar ----------
  var grupos = []
  if (gidPedido !== null) {
    grupos = [gidPedido]
  } else {
    try {
      var sqlG =
        'SELECT DISTINCT projeto_group_id AS gid FROM bhc_tarefas ' +
        'WHERE (removida IS NULL OR removida = 0)'
      var rsG = $app.db().newQuery(sqlG).all()
      for (var ig = 0; ig < rsG.length; ig++) {
        var gg = rsG[ig].getInt('gid')
        if (gg > 0) grupos.push(gg)
      }
    } catch (errGr) {
      grupos = [331, 367]
    }
  }

  var agora = new Date().toISOString().replace('T', ' ')
  var feito = []
  var erroGlobal = null

  for (var gi = 0; gi < grupos.length; gi++) {
    var gid = grupos[gi]
    var filtro = ' AND projeto_group_id = ' + gid

    // ---------- agrega as duas séries por semana do ano ----------
    var mapa = {}
    try {
      var sqlC =
        'SELECT substr(criada_em,1,4) AS ano, ' +
        "strftime('%W', substr(criada_em,1,10)) AS sem, " +
        'COUNT(*) AS qtd, MIN(substr(criada_em,1,10)) AS primeiro ' +
        'FROM bhc_tarefas ' +
        "WHERE (removida IS NULL OR removida = 0) AND criada_em IS NOT NULL AND criada_em != ''" +
        filtro +
        ' GROUP BY ano, sem ORDER BY ano, sem'
      var rsC = $app.db().newQuery(sqlC).all()
      for (var ic = 0; ic < rsC.length; ic++) {
        var r = rsC[ic]
        var ch = String(r.getString('ano')) + '-' + ('00' + String(r.getString('sem'))).slice(-2)
        if (!mapa[ch])
          mapa[ch] = {
            chave: ch,
            criadas: 0,
            fechadas: 0,
            primeiro: String(r.getString('primeiro')),
          }
        mapa[ch].criadas = r.getInt('qtd')
      }
    } catch (errC) {
      $app.logger().error('bhc serie: criadas ' + gid, 'erro', String(errC))
      erroGlobal = String(errC)
    }

    try {
      var sqlF =
        'SELECT substr(fechada_em,1,4) AS ano, ' +
        "strftime('%W', substr(fechada_em,1,10)) AS sem, " +
        'COUNT(*) AS qtd, MIN(substr(fechada_em,1,10)) AS primeiro ' +
        'FROM bhc_tarefas ' +
        "WHERE (removida IS NULL OR removida = 0) AND fechada_em IS NOT NULL AND fechada_em != ''" +
        filtro +
        ' GROUP BY ano, sem ORDER BY ano, sem'
      var rsF = $app.db().newQuery(sqlF).all()
      for (var if2 = 0; if2 < rsF.length; if2++) {
        var rf = rsF[if2]
        var chf = String(rf.getString('ano')) + '-' + ('00' + String(rf.getString('sem'))).slice(-2)
        if (!mapa[chf]) {
          mapa[chf] = {
            chave: chf,
            criadas: 0,
            fechadas: 0,
            primeiro: String(rf.getString('primeiro')),
          }
        }
        mapa[chf].fechadas = rf.getInt('qtd')
        if (!mapa[chf].primeiro) mapa[chf].primeiro = String(rf.getString('primeiro'))
      }
    } catch (errF) {
      $app.logger().error('bhc serie: fechadas ' + gid, 'erro', String(errF))
      erroGlobal = String(errF)
    }

    // ---------- total do projeto ----------
    var totalProj = 0
    try {
      var sqlT =
        'SELECT COUNT(*) AS n FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0)' + filtro
      var rt = $app.db().newQuery(sqlT).one()
      totalProj = rt.getInt('n')
    } catch (errT) {}

    // ---------- apaga o recorte deste grupo e regrava ----------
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
    var col = null
    try {
      col = $app.findCollectionByNameOrId('bhc_serie_semana')
    } catch (errCol) {
      col = null
    }
    for (var o = inicio; o < chaves.length; o++) {
      var it = mapa[chaves[o]]
      somaC += it.criadas
      somaF += it.fechadas
      var qtdW = o - inicio + 1
      var dPrim = String(it.primeiro || '')
      var rotulo = dPrim.length >= 10 ? dPrim.slice(8, 10) + '/' + dPrim.slice(5, 7) : it.chave
      if (!col) continue
      try {
        var reg = new Record(col)
        reg.set('grupo', gid)
        reg.set('chave', it.chave)
        reg.set('semana', rotulo)
        reg.set('criadas', it.criadas)
        reg.set('fechadas', it.fechadas)
        reg.set('media_criadas', Math.round((somaC / qtdW) * 10) / 10)
        reg.set('media_fechadas', Math.round((somaF / qtdW) * 10) / 10)
        reg.set('total_projeto', totalProj)
        reg.set('gerado_em', agora)
        $app.save(reg)
      } catch (errR) {
        $app.logger().warn('bhc serie: gravou? ' + it.chave, 'erro', String(errR))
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

  return e.json(200, {
    ok: erroGlobal === null,
    erro: erroGlobal,
    grupos: feito,
    gerado_em: agora,
  })
})
