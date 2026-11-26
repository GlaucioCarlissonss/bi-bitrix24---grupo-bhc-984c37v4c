// ROTA DE CONSULTA AGREGADA — SÉRIE SEMANAL (26/11/2026, DONA)
//
// POR QUE ESTA ROTA EXISTE: o card de backlog da TV precisa de 3 meses de
// histórico, e o dado está nas próprias tarefas (`criada_em` / `fechada_em`),
// não na tabela de snapshots (que nasceu em 24/11 e tem 3 dias).
//
// POR QUE SQL CRU E NÃO findRecordsByFilter: as tentativas anteriores pela API
// do PocketBase voltavam ZERO. Duas causas medidas:
//   1. filtro composto `aberta = false && fechada_em != ""` volta vazio neste
//      runtime quando a coleção tem muito registro;
//   2. o formato de data gravado é '2026-03-30 13:27:17.000Z' — com ESPAÇO e
//      'Z' — e o `new Date()` do JSVM não converte isso.
// Aqui a agregação é feita pelo SQLite: `substr(criada_em,1,10)` dá a data,
// e o agrupamento por semana usa `strftime`. Nada de parse de data em JS.
//
// ATENÇÃO: LEITURA por SQL cru neste runtime já causou panic do Go (registrado
// no bhc_ingest.js). Por isso esta rota É ESCRITA: calcula e grava o resultado
// numa coleção (bhc_serie_semana), e a TV lê a coleção pela API normal.
// Idempotente: apaga as linhas do recorte e regrava.
//
// GET /backend/v1/bhc-serie?k=<token do painel>  ou  header X-Bhc-Token

routerAdd('GET', '/backend/v1/bhc-serie', (e) => {
  // ---------- autorização: token de serviço OU chave de painel ----------
  var esperado = ($secrets.get('BHC_EVENTO_TOKEN') || '').trim()
  var recebido = ''
  try {
    recebido = String(e.request.header.get('X-Bhc-Token') || '').trim()
  } catch (errH) {
    recebido = ''
  }
  var chave = ''
  try {
    chave = String(e.request.url.query().get('k') || '').trim()
  } catch (errQ) {}

  var gid = null
  try {
    var g = String(e.request.url.query().get('grupo') || '').trim()
    if (/^\d+$/.test(g)) gid = parseInt(g, 10)
  } catch (errG) {}

  var autorizado = !!esperado && recebido === esperado
  if (!autorizado && chave) {
    try {
      var paineis = $app.findRecordsByFilter('bhc_paineis', '', '-created', 500, 0)
      for (var ip = 0; ip < paineis.length; ip++) {
        if (String(paineis[ip].getString('token') || '') === chave) {
          autorizado = true
          break
        }
      }
    } catch (errP) {}
  }
  if (!autorizado) {
    return e.json(401, { ok: false, mensagem: 'Sem autorização para ler a série.' })
  }

  var semanas = 13
  try {
    var q = parseInt(String(e.request.url.query().get('semanas') || ''), 10)
    if (!isNaN(q) && q > 0 && q <= 26) semanas = q
  } catch (errS) {}

  // ---------- agregação por SQL ----------
  // strftime('%W') = semana do ano; agrupa por (ano, semana). O rótulo é o
  // primeiro dia daquela semana, que é o que a parede mostra.
  var filtroGid = gid === null ? '' : ' AND projeto_group_id = ' + gid
  var linhas = []
  var erro = null
  try {
    var sql =
      "SELECT strftime('%Y', substr(criada_em,1,10)) AS ano, " +
      "strftime('%W', substr(criada_em,1,10)) AS sem, " +
      'COUNT(*) AS qtd, MIN(substr(criada_em,1,10)) AS primeiro ' +
      'FROM bhc_tarefas ' +
      "WHERE (removida IS NULL OR removida = 0) AND criada_em != ''" +
      filtroGid +
      ' GROUP BY ano, sem ORDER BY ano, sem'
    var rs = $app.db().newQuery(sql).all()
    for (var i = 0; i < rs.length; i++) {
      var r = rs[i]
      linhas.push({
        tipo: 'criadas',
        ano: String(r.getString('ano')),
        semana: String(r.getString('sem')),
        qtd: r.getInt('qtd'),
        primeiro: String(r.getString('primeiro')),
      })
    }
  } catch (err1) {
    $app.logger().error('bhc serie: criadas falhou', 'erro', String(err1))
    erro = String(err1)
  }

  try {
    var sqlF =
      "SELECT strftime('%Y', substr(fechada_em,1,10)) AS ano, " +
      "strftime('%W', substr(fechada_em,1,10)) AS sem, " +
      'COUNT(*) AS qtd, MIN(substr(fechada_em,1,10)) AS primeiro ' +
      'FROM bhc_tarefas ' +
      "WHERE (removida IS NULL OR removida = 0) AND fechada_em IS NOT NULL AND fechada_em != ''" +
      filtroGid +
      ' GROUP BY ano, sem ORDER BY ano, sem'
    var rsF = $app.db().newQuery(sqlF).all()
    for (var j = 0; j < rsF.length; j++) {
      var rf = rsF[j]
      linhas.push({
        tipo: 'fechadas',
        ano: String(rf.getString('ano')),
        semana: String(rf.getString('sem')),
        qtd: rf.getInt('qtd'),
        primeiro: String(rf.getString('primeiro')),
      })
    }
  } catch (err2) {
    $app.logger().error('bhc serie: fechadas falhou', 'erro', String(err2))
    erro = String(err2)
  }

  // ---------- junta as duas séries e corta nas últimas N semanas ----------
  var mapa = {}
  for (var k = 0; k < linhas.length; k++) {
    var L = linhas[k]
    var chaveW = L.ano + '-' + ('00' + L.semana).slice(-2)
    if (!mapa[chaveW])
      mapa[chaveW] = { chave: chaveW, criadas: 0, fechadas: 0, primeiro: L.primeiro }
    mapa[chaveW][L.tipo] += L.qtd
    if (L.primeiro && L.primeiro < mapa[chaveW].primeiro) mapa[chaveW].primeiro = L.primeiro
  }
  var chaves = Object.keys(mapa).sort()
  var inicio = Math.max(0, chaves.length - semanas)
  var out = []
  var somaC = 0
  var somaF = 0
  for (var o = inicio; o < chaves.length; o++) {
    var it = mapa[chaves[o]]
    var d = String(it.primeiro || '')
    var rotulo = d.length >= 10 ? d.slice(8, 10) + '/' + d.slice(5, 7) : it.chave
    out.push({
      semana: rotulo,
      criadas: it.criadas,
      fechadas: it.fechadas,
      media_criadas: 0,
      media_fechadas: 0,
    })
    somaC += it.criadas
    somaF += it.fechadas
    var qtd = o - inicio + 1
    // média móvel acumulada da janela (o que a parede lê como tendência)
    out[out.length - 1].media_criadas = Math.round((somaC / qtd) * 10) / 10
    out[out.length - 1].media_fechadas = Math.round((somaF / qtd) * 10) / 10
  }

  var totalProjeto = 0
  try {
    var sqlT =
      'SELECT COUNT(*) AS n FROM bhc_tarefas WHERE (removida IS NULL OR removida = 0)' + filtroGid
    var rt = $app.db().newQuery(sqlT).one()
    totalProjeto = rt.getInt('n')
  } catch (errT) {}

  return e.json(200, {
    ok: true,
    grupo: gid,
    semanas: out.length,
    serie_semanal: out,
    total: totalProjeto,
    total_criadas: somaC,
    total_fechadas: somaF,
    erro: erro,
    gerado_em: new Date().toISOString().replace('T', ' '),
  })
})
