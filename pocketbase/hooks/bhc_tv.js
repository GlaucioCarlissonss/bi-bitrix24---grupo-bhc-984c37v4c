// MODO TV — gestao a vista, rota sem login com chave so-leitura.
//
// POR QUE ESTA ROTA EXISTE: a TV da diretoria fica ligada numa parede, sem
// ninguem para digitar senha a cada queda de rede ou F5. Ela recebe uma chave
// so-leitura no proprio endereco (/tv?k=...) e esta rota devolve APENAS AGREGADO.
//
// O QUE ESTA ROTA NUNCA DEVOLVE: titulo de tarefa, descricao, id de tarefa.
// Titulo de tarefa no Bitrix do cliente carrega nome de paciente — dado pessoal
// de saude (LGPD). Se um dia alguem precisar do titulo na TV, isso vira uma
// decisao explicita de negocio, nao um efeito colateral de codigo.
//
// TAMBEM ESTA AQUI A GRAVACAO DA SELECAO DE BLOCOS: bhc_config tem updateRule
// null, que na pratica significa "so superusuario" — nem a conta admin do
// painel consegue gravar pela API REST (testado: 403). Sem esta rota nao haveria
// como a tela /tv/config salvar nada.
//
// ARMADILHAS JA PAGAS QUE ESTAO RESPEITADAS AQUI:
//   - no JSVM nada existe fora do callback do routerAdd (tudo inline);
//   - countRecords NAO aceita o 3o argumento (usa findRecordsByFilter().length);
//   - a query e lida por e.queryParam e, se essa forma nao existir nesta versao,
//     cai para parse manual do endereco;
//   - paginacao explicita: um limite fixo mentiria quando a fila crescer.
//
// "MAIS DE 90 DIAS" = IDADE DA TAREFA, NAO PRAZO VENCIDO (corrigido 2026-11-25).
// Antes este numero vinha da faixa gravada pela ingestao, e a ingestao joga
// toda tarefa SEM PRAZO em 'sem_prazo' antes de olhar a idade — uma tarefa
// criada ha 200 dias e sem prazo sumia do "mais de 90 dias". Agora a idade sai
// de criada_em e as faixas de idade somam exatamente o total em aberto.
// Consequencia aceita de proposito: 'sem prazo' deixa de ser uma faixa de
// idade (nao e idade, e ausencia de prazo) e passa a ser contada a parte, no
// KPI e no risco. Duas linhas com o mesmo rotulo e numeros diferentes seriam
// pior que esta mudanca.

routerAdd('GET', '/backend/v1/bhc-tv', (e) => {
  var esperado = ($secrets.get('BHC_TV_TOKEN') || '').trim()

  function chaveRecebida() {
    var k = ''
    try {
      k = e.queryParam('k') || ''
    } catch (x1) {
      k = ''
    }
    if (!k) {
      try {
        var u = String(e.request.url)
        var p = u.indexOf('?')
        if (p >= 0) {
          var partes = u.slice(p + 1).split('&')
          for (var i = 0; i < partes.length; i++) {
            var kv = partes[i].split('=')
            if (kv[0] === 'k') {
              k = decodeURIComponent(kv[1] || '')
              break
            }
          }
        }
      } catch (x2) {}
    }
    if (!k) {
      try {
        k = e.request.header.get('X-Tv-Token') || ''
      } catch (x3) {}
    }
    return String(k || '').trim()
  }

  if (!esperado) {
    return e.json(503, {
      ok: false,
      motivo: 'sem_chave',
      mensagem: 'O modo TV ainda nao tem chave configurada no servidor.',
    })
  }
  if (chaveRecebida() !== esperado) {
    return e.json(401, {
      ok: false,
      motivo: 'chave',
      mensagem: 'O endereco desta TV nao tem chave valida.',
    })
  }

  // ---------- utilidades ----------
  function msDe(v) {
    if (v === null || v === undefined || v === '') return null
    var s = String(v)
    var t = new Date(s.replace(' ', 'T')).getTime()
    if (isNaN(t)) t = new Date(s).getTime()
    return isNaN(t) ? null : t
  }
  function isoDe(t) {
    if (t === null || t === undefined) return null
    return new Date(t).toISOString().replace('T', ' ')
  }
  // dia local (fuso de Sao Paulo) sem depender do fuso do servidor
  function diaLocal(ms) {
    return Math.floor((ms - 3 * 3600 * 1000) / 86400000)
  }
  function rotuloDia(v) {
    var t = msDe(v)
    if (t === null) return ''
    var d = new Date(t - 3 * 3600 * 1000)
    var dia = d.getUTCDate()
    var mes = d.getUTCMonth() + 1
    return ('0' + dia).slice(-2) + '/' + ('0' + mes).slice(-2)
  }
  function pc(a, b) {
    return b ? Math.round((a / b) * 1000) / 10 : null
  }

  var agora = Date.now()
  var hojeDia = diaLocal(agora)

  // ---------- leitura paginada ----------
  var todas = []
  try {
    var pagina = 0
    while (pagina < 20) {
      var lote = $app.findRecordsByFilter(
        'bhc_tarefas',
        'removida != true',
        '',
        1000,
        pagina * 1000,
        {},
      )
      for (var i = 0; i < lote.length; i++) todas.push(lote[i])
      if (lote.length < 1000) break
      pagina++
    }
  } catch (errLeitura) {
    $app.logger().error('bhc tv leitura falhou', 'erro', String(errLeitura))
    return e.json(500, {
      ok: false,
      motivo: 'leitura',
      mensagem: 'Nao consegui ler os numeros agora.',
    })
  }

  // ---------- agregacao ----------
  var abertas = 0
  var vencidas = 0
  var semPrazo = 0
  var emDia = 0
  var a30 = 0
  var a90 = 0
  var a900 = 0
  var semIdade = 0
  var porPessoa = {}
  var fechComPrazo = 0
  var fechAderente = 0
  var coletadoMs = null

  for (var t = 0; t < todas.length; t++) {
    var reg = todas[t]
    var ss = msDe(reg.getString('snapshot_em'))
    if (ss !== null && (coletadoMs === null || ss > coletadoMs)) coletadoMs = ss

    if (!reg.getBool('aberta')) {
      var pzF = msDe(reg.getString('prazo'))
      if (pzF !== null) {
        fechComPrazo++
        if (reg.getBool('aderente_prazo')) fechAderente++
      }
      continue
    }

    abertas++
    var pz = msDe(reg.getString('prazo'))
    if (pz === null) semPrazo++
    else if (pz < agora) vencidas++
    else emDia++

    // IDADE: criada_em e a fonte. aging_dias cobre registro antigo sem criada_em.
    var cr = msDe(reg.getString('criada_em'))
    var idade = null
    if (cr !== null) idade = hojeDia - diaLocal(cr)
    else {
      var ag = reg.getInt('aging_dias')
      if (!isNaN(ag) && ag > 0) idade = ag
    }
    if (idade === null) {
      semIdade++
    } else if (idade > 90) {
      a900++
    } else if (idade > 30) {
      a90++
    } else {
      a30++
    }

    var rid = String(reg.getInt('responsavel_id'))
    var nome = reg.getString('responsavel_nome') || 'Sem responsavel'
    if (!porPessoa[rid]) porPessoa[rid] = { nome: nome, abertas: 0, vencidas: 0 }
    porPessoa[rid].abertas++
    if (pz !== null && pz < agora) porPessoa[rid].vencidas++
  }

  var carga = []
  var chaves = Object.keys(porPessoa)
  for (var c = 0; c < chaves.length; c++) {
    carga.push({
      nome: porPessoa[chaves[c]].nome,
      abertas: porPessoa[chaves[c]].abertas,
      vencidas: porPessoa[chaves[c]].vencidas,
    })
  }
  carga.sort(function (a, b) {
    return b.abertas - a.abertas
  })
  var topo = carga.slice(0, 6)
  var concentracao = abertas > 0 && carga.length ? pc(carga[0].abertas, abertas) : null

  // ---------- serie do backlog (consolidado, uma por dia) ----------
  var serie = []
  try {
    var snaps = $app.findRecordsByFilter(
      'bhc_snapshots',
      'projeto_group_id = 0',
      '-data',
      14,
      0,
      {},
    )
    for (var s = snaps.length - 1; s >= 0; s--) {
      serie.push({
        data: rotuloDia(snaps[s].getString('data')),
        abertas: snaps[s].getInt('abertas'),
      })
    }
  } catch (errS) {}

  // ---------- de quando e o dado ----------
  if (coletadoMs === null) {
    try {
      var logs = $app.findRecordsByFilter('bhc_sync_log', '', '-terminado_em', 1, 0, {})
      if (logs.length) {
        var tl = msDe(logs[0].getString('terminado_em'))
        if (tl === null) tl = msDe(logs[0].getString('iniciado_em'))
        coletadoMs = tl
      }
    } catch (errL) {}
  }
  if (coletadoMs === null) {
    try {
      var prj = $app.findRecordsByFilter('bhc_projetos', '', '-ultima_sync', 1, 0, {})
      if (prj.length) coletadoMs = msDe(prj[0].getString('ultima_sync'))
    } catch (errP) {}
  }

  // ---------- alerta de risco: o que explica os numeros ----------
  var risco = []
  if (vencidas > 0) risco.push({ texto: vencidas + ' fora do prazo', tom: 'vermelho' })
  if (a900 > 0) risco.push({ texto: a900 + ' abertas ha mais de 90 dias', tom: 'vermelho' })
  if (semPrazo > 0) risco.push({ texto: semPrazo + ' sem prazo definido', tom: 'ambar' })
  if (concentracao !== null && concentracao >= 40 && carga.length) {
    risco.push({ texto: carga[0].nome + ' com ' + concentracao + '% da fila', tom: 'ambar' })
  }
  if (serie.length >= 2) {
    var delta = serie[serie.length - 1].abertas - serie[0].abertas
    if (delta > 0) {
      risco.push({
        texto: 'backlog cresceu ' + delta + ' em ' + serie.length + ' coletas',
        tom: 'vermelho',
      })
    } else if (delta < 0) {
      risco.push({
        texto: 'backlog caiu ' + Math.abs(delta) + ' em ' + serie.length + ' coletas',
        tom: 'verde',
      })
    }
  }

  // ---------- blocos ligados (padrao: todos) ----------
  var blocos = { numeros: true, aging: true, carga: true, serie: true, risco: true }
  try {
    var cf = $app.findRecordsByFilter('bhc_config', '', '', 1, 0, {})
    if (cf.length) {
      var bruto = cf[0].getString('tv_blocos')
      if (bruto) {
        var obj = JSON.parse(bruto)
        var ks = ['numeros', 'aging', 'carga', 'serie', 'risco']
        for (var ik = 0; ik < ks.length; ik++) {
          if (obj[ks[ik]] === false) blocos[ks[ik]] = false
        }
      }
    }
  } catch (errB) {
    // config ilegivel nao pode derrubar a TV: volta para o padrao (todos ligados)
    $app.logger().warn('bhc tv: config de blocos ilegivel', 'erro', String(errB))
  }

  return e.json(200, {
    ok: true,
    gerado_em: isoDe(agora),
    coletado_em: isoDe(coletadoMs),
    blocos: blocos,
    numeros: {
      abertas: abertas,
      vencidas: vencidas,
      sem_prazo: semPrazo,
      acima90: a900,
      em_dia: emDia,
      aderencia: pc(fechAderente, fechComPrazo),
      base_aderencia: fechComPrazo,
    },
    // As faixas de idade somam o total em aberto (menos as sem criada_em, que
    // sao contadas a parte e nao inventadas como 0-30). Cor do aging e neutra
    // de proposito: vermelho/ambar/verde ficam reservados para atraso/sem
    // prazo/em dia, e nao podem significar duas coisas.
    aging: [
      { faixa: '0-30', rotulo: '0 a 30 dias', total: a30, tom: 'neutro' },
      { faixa: '31-90', rotulo: '31 a 90 dias', total: a90, tom: 'neutro' },
      { faixa: '>90', rotulo: 'mais de 90 dias', total: a900, tom: 'neutro' },
    ],
    aging_sem_idade: semIdade,
    carga: topo,
    carga_restante: carga.length - topo.length,
    concentracao_pct: concentracao,
    serie: serie,
    risco: risco.slice(0, 4),
    vazio: todas.length === 0,
    truncado: todas.length >= 20000,
  })
})

// =====================================================================
// SELECAO DE BLOCOS — leitura e gravacao, somente administrador
// =====================================================================
// A TV le os blocos pela propria rota de agregados. Este par de rotas existe
// para a TELA DE CONFIGURACAO (/tv/config), que exige sessao de administrador.
// A chave da TV NAO abre esta rota: ela e so-leitura por definicao, e escrita
// de configuracao com uma chave que fica colada na parede seria escalada.

routerAdd('GET', '/backend/v1/bhc-tv-config', (e) => {
  var porSessao = false
  try {
    porSessao = !!e.auth && e.auth.getBool('admin') === true
  } catch (x1) {
    porSessao = false
  }
  var porToken = false
  try {
    var esperado = ($secrets.get('BHC_EVENTO_TOKEN') || '').trim()
    var recebido = String(e.request.header.get('X-Bhc-Token') || '').trim()
    porToken = !!esperado && recebido === esperado
  } catch (x2) {}
  if (!porSessao && !porToken) {
    return e.json(401, { ok: false, mensagem: 'Somente administrador.' })
  }

  var blocos = { numeros: true, aging: true, carga: true, serie: true, risco: true }
  try {
    var achados = $app.findRecordsByFilter('bhc_config', '', '', 1, 0, {})
    if (achados.length) {
      var bruto = achados[0].getString('tv_blocos')
      if (bruto) {
        var obj = JSON.parse(bruto)
        var ks = ['numeros', 'aging', 'carga', 'serie', 'risco']
        for (var i = 0; i < ks.length; i++) {
          if (obj[ks[i]] === false) blocos[ks[i]] = false
        }
      }
    }
  } catch (err) {
    $app.logger().warn('bhc tv-config leitura', 'erro', String(err))
  }

  var chave = ($secrets.get('BHC_TV_TOKEN') || '').trim()
  return e.json(200, {
    ok: true,
    blocos: blocos,
    // a chave so vai para quem tem sessao de administrador: e com ela que a
    // tela monta o endereco completo da TV para copiar
    chave: porSessao ? chave : '',
    tem_chave: !!chave,
  })
})

routerAdd('POST', '/backend/v1/bhc-tv-config', (e) => {
  var porSessao = false
  try {
    porSessao = !!e.auth && e.auth.getBool('admin') === true
  } catch (x1) {
    porSessao = false
  }
  var porToken = false
  try {
    var esperado = ($secrets.get('BHC_EVENTO_TOKEN') || '').trim()
    var recebido = String(e.request.header.get('X-Bhc-Token') || '').trim()
    porToken = !!esperado && recebido === esperado
  } catch (x2) {}
  if (!porSessao && !porToken) {
    return e.json(401, { ok: false, mensagem: 'Somente administrador.' })
  }

  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (x3) {
    return e.json(400, { ok: false, mensagem: 'Corpo invalido: esperado JSON.' })
  }
  var entrada = corpo.blocos
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) {
    return e.json(400, { ok: false, mensagem: 'Informe blocos com os cinco nomes.' })
  }

  var ks = ['numeros', 'aging', 'carga', 'serie', 'risco']
  var limpo = {}
  var algum = false
  for (var i = 0; i < ks.length; i++) {
    var v = entrada[ks[i]]
    limpo[ks[i]] = v === true || v === 'true' || v === 1
    if (limpo[ks[i]]) algum = true
  }
  if (!algum) {
    // TV sem bloco nenhum e uma tela preta: isso nao e configuracao, e defeito
    return e.json(400, {
      ok: false,
      mensagem: 'A TV precisa de pelo menos um bloco ligado.',
    })
  }

  try {
    var col = $app.findCollectionByNameOrId('bhc_config')
    var achados = $app.findRecordsByFilter('bhc_config', '', '', 1, 0, {})
    var reg = achados.length ? achados[0] : new Record(col)
    if (!achados.length) reg.set('titulo', 'Grupo BHC')
    reg.set('tv_blocos', JSON.stringify(limpo))
    $app.save(reg)
    $app.logger().info('bhc tv-config gravada', 'blocos', JSON.stringify(limpo))
    return e.json(200, { ok: true, blocos: limpo })
  } catch (err) {
    $app.logger().error('bhc tv-config gravacao falhou', 'erro', String(err))
    return e.json(400, { ok: false, mensagem: 'Falha ao gravar: ' + String(err) })
  }
})
