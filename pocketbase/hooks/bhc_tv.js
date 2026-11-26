// MODO TV 82588 — BRIEF B (DONA, 26/11/2026): gantt e kanban listam TUDO
// (rolagem na tela), e o card de gestao (60 dias + 13 semanas + media movel)
// entra em todo recorte. Leitura sempre por findRecordsByFilter paginado:
// SQL cru de LEITURA da panic do Go que o try/catch nao pega.
routerAdd('GET', '/backend/v1/bhc-tv', (e) => {
  var TETO_GANTT = 600 // itens com prazo no gantt (331 tem 128)
  var TETO_GANTT_SEM_PRAZO = 300 // linhas de 'sem prazo' (331 tem 23)
  var TETO_COLUNA = 800 // itens por coluna de kanban (maior coluna hoje: 302)
  var TETO_LISTA = 400
  var TETO_CARGA_GRAFICO = 8
  var CACHE_MS = 30000
  var MASCARA_MAX = 28

  var TEMPLATES = {
    resumo: { nome: 'Resumo do projeto', titulos: false },
    gantt: { nome: 'Gantt por prazo', titulos: true },
    kanban_prazo: { nome: 'Kanban por prazo', titulos: true },
    kanban_basico: { nome: 'Kanban por status', titulos: true },
    grafico: { nome: 'Status e carga', titulos: false },
    lista_escada: { nome: 'Lista dos mais antigos', titulos: true },
  }
  var ORDEM_TEMPLATES = ['resumo', 'gantt', 'kanban_prazo', 'kanban_basico', 'grafico', 'lista_escada']

  var PALAVRAS_SEGURAS = {}
  ;('acompanhar enviar verificar revisar conferir atualizar alimentar marcar levantar levantamento validar validacao relatorio relatorios agenda diaria rotina calendario fechamento analise envio apresentacao auditoria auditorias treinamento treinamentos planilha controle cadastro documento documentos documentacao qualidade gestao implantacao fatura faturamento contrato contratos equipamento equipamentos solicitacao solicitar remocao manutencao reuniao reunioes visita visitas censo producao prorrogacao prorrogacoes prontuario prontuarios leito estoque compras ponto quadro pessoal vagas indicadores kits rota entrega pendencia pendencias dispensacao unidade mensal quinzenal semanal diario obrigatorio obrigatorios assistencial assistenciais gerente regional nacional cooperativas elegibilidade eficiencia locacao notas nota pedido pedidos orcamento resultado resultados metas meta sistema usuario usuarios acesso acessos senha senhas backup rede servidor impressora computador note telefonia linha linhas chamado chamados abertura encerramento resposta retorno conferencia correcao ajuste ajustes live etapa etapas fase fases preparacao visualizacao interno interna internos internas lancamento avaliacao integracao evolucao evolucoes fonoaudiologia definir estruturada estruturadas mapeamento processo processos interacao interacoes demais filial filiais spincare runiao rio completa completo protocolo rentabilidade financeira recolhimento incidentes eventos adversos tabelas suporte bitrix modelo importancia revisao implantar ticket tickets medportal iw emad geap amil ops kpi rh bi ti bitrix24 spin painel pos instrucao instrucoes trabalho gerencial fca criar email mail realizar aprovacao execucao analisar implementar reclamacao definicao melhorar melhoria adequacao captacao hands medicamentos medicos informativo ouvidoria migracao escala plantao janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro go mapear internas unidades equipe produtos profissional profissionais cliente clientes hospital hospitais cooperativa operadora operadoras prestador prestadores trimestral anual modulo modulos tela telas campanha campanhas projeto projetos tarefa tarefas demanda demandas chamada chamadas vencimento renovacao assinatura certificado certificados token tokens permissao permissoes restore servidores impressoras desktop monitor monitores camera cameras telefone telefones ramal ramais chip chips plano planos boleto boletos fiscal imposto impostos pagamento pagamentos contabil contabilidade custo custos despesa despesas receita receitas caixa conciliacao bancaria extrato contas banco bancos cartao cartoes credito debito pix transferencia deposito saque saldo pcte kpis mhc aracaju natal manaus recife salvador fortaleza goiania campina maceio domiciliar enfermagem fisioterapia farmacia farmaceutica prescricao regimento politica padronizar planejamento prevencao infeccao saude sus nps cnu unimed care servicos comercial corporativo tecnico fluxograma fluxo formulario proposta requisitos registro portaria planejar revisitar liberar liberacao ajustar manter atuar fortalecer procedimento pessoa pessoas multiprofissional residencial previa parcialmente testes limpeza assistencia renovacoes listagem cadastral saneamento homologacao crachas artes coleta coletas envios rotinas diarias').split(' ').forEach(function (w) {
    if (w) PALAVRAS_SEGURAS[w] = 1
  })

  var CONECTORES = { a:1,o:1,as:1,os:1,de:1,da:1,do:1,das:1,dos:1,e:1,em:1,no:1,na:1,nos:1,nas:1,com:1,para:1,por:1,ao:1,aos:1,ou:1,que:1,se:1,sem:1,sob:1,entre:1,ate:1 }

  function lerParam(nome) {
    var v = ''
    try { v = e.queryParam(nome) || '' } catch (x1) { v = '' }
    if (!v) {
      try {
        var u = String(e.request.url)
        var p = u.indexOf('?')
        if (p >= 0) {
          var partes = u.slice(p + 1).split('&')
          for (var i = 0; i < partes.length; i++) {
            var kv = partes[i].split('=')
            if (kv[0] === nome) { v = decodeURIComponent(kv[1] || ''); break }
          }
        }
      } catch (x2) {}
    }
    return String(v || '').trim()
  }

  var chave = lerParam('k')
  if (!chave) {
    try { chave = String(e.request.header.get('X-Tv-Token') || '').trim() } catch (x3) {}
  }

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
  function diaLocal(ms) { return Math.floor((ms - 3 * 3600 * 1000) / 86400000) }
  function rotuloDiaMs(ms) {
    if (ms === null) return ''
    var d = new Date(ms - 3 * 3600 * 1000)
    return ('0' + d.getUTCDate()).slice(-2) + '/' + ('0' + (d.getUTCMonth() + 1)).slice(-2)
  }
  function rotuloDia(v) {
    var t = msDe(v)
    if (t === null) return ''
    return rotuloDiaMs(t)
  }
  function pc(a, b) { return b ? Math.round((a / b) * 1000) / 10 : null }
  function n(v) {
    var x = parseInt(String(v === null || v === undefined ? 0 : v), 10)
    return isNaN(x) ? 0 : x
  }
  function listaGrupos(bruto) {
    var out = []
    if (bruto === null || bruto === undefined || bruto === '') return out
    var arr = null
    try { arr = JSON.parse(String(bruto)) } catch (x) { arr = null }
    if (!arr || !arr.length) arr = String(bruto).split(',')
    for (var i = 0; i < arr.length; i++) {
      var s = String(arr[i]).replace(/[^0-9]/g, '')
      if (s === '') continue
      var v = parseInt(s, 10)
      if (!isNaN(v) && v >= 0 && out.indexOf(v) < 0) out.push(v)
    }
    return out
  }
  function lerTemplates(bruto, grupos) {
    var mapa = {}
    var obj = null
    if (bruto) { try { obj = JSON.parse(String(bruto)) } catch (x) { obj = null } }
    for (var ig = 0; ig < grupos.length; ig++) {
      var g = grupos[ig]
      var lista = []
      if (obj && obj[String(g)] && obj[String(g)].length) {
        var bruta = obj[String(g)]
        for (var i = 0; i < bruta.length; i++) {
          var t = String(bruta[i] || '').trim()
          if (TEMPLATES[t] && lista.indexOf(t) < 0) lista.push(t)
        }
      }
      if (!lista.length) lista = ['resumo']
      mapa[String(g)] = lista
    }
    return mapa
  }
  function ler(colecao, filtro, campos) {
    var saida = []
    var pagina = 0
    for (;;) {
      var lote = $app.findRecordsByFilter(colecao, filtro, 'id', 500, pagina * 500)
      for (var i = 0; i < lote.length; i++) {
        var r = lote[i]
        var o = {}
        for (var c = 0; c < campos.length; c++) {
          var f = campos[c]
          if (f === 'aberta' || f === 'removida' || f === 'aderente_prazo') o[f] = r.getBool(f)
          else if (f === 'projeto_group_id' || f === 'responsavel_id' || f === 'aging_dias' || f === 'status' || f === 'id_bitrix') o[f] = r.getInt(f)
          else o[f] = r.getString(f)
        }
        saida.push(o)
      }
      if (lote.length < 500) break
      pagina++
      if (pagina > 60) break
    }
    return saida
  }

  function semAcento(s) {
    var t = String(s || '').toLowerCase()
    var mapa = { á:'a',à:'a',â:'a',ã:'a',ä:'a',é:'e',è:'e',ê:'e',ë:'e',í:'i',ì:'i',î:'i',ï:'i',ó:'o',ò:'o',ô:'o',õ:'o',ö:'o',ú:'u',ù:'u',û:'u',ü:'u',ç:'c',ñ:'n' }
    var out = ''
    for (var i = 0; i < t.length; i++) { var c = t.charAt(i); out += mapa[c] || c }
    return out
  }
  function uteis(s) {
    var t = String(s || '')
    var c = 0
    for (var i = 0; i < t.length; i++) { if (/[0-9A-Za-z\u00c0-\u024f]/.test(t.charAt(i))) c++ }
    return c
  }
  function mascararTitulo(idBitrix, titulo, privada) {
    var t = String(titulo || '').replace(/\s+/g, ' ').trim()
    if (privada) return uteis(t) < 3 ? '' : t
    if (!t) return ''
    var corte = -1
    var marcadores = [/\bpac\b/i,/\bpac\./i,/\bpacs\b/i,/\bpaciente/i,/\bpacientes/i,/\bsr\./i,/\bsra\./i,/\bcfp\b/i,/\bcpf\b/i,/\brg\b/i]
    for (var im = 0; im < marcadores.length; im++) {
      var pos = t.search(marcadores[im])
      if (pos >= 0 && (corte < 0 || pos < corte)) corte = pos
    }
    if (corte >= 0) t = t.slice(0, corte)
    var bruto = t.split(/[\s,;:]+/)
    var saida = []
    for (var i = 0; i < bruto.length; i++) {
      var p = bruto[i]
      if (!p) continue
      var limpo = p.replace(/^[(\[{'"\-–—]+/, '').replace(/[)\]}'".,!?:;]+$/, '')
      if (!limpo) continue
      if (/^[A-Za-z]?\d+([.\-/]\d+)*$/.test(limpo)) { saida.push(limpo); continue }
      if (/^[a-zà-ÿ]/.test(limpo)) {
        if (CONECTORES[semAcento(limpo).toLowerCase()] && saida.length === 0) continue
        saida.push(limpo); continue
      }
      var chavePal = semAcento(limpo).toLowerCase()
      if (PALAVRAS_SEGURAS[chavePal]) {
        if (CONECTORES[chavePal] && saida.length === 0) continue
        saida.push(limpo)
      }
    }
    var texto = saida.join(' ').replace(/\s+/g, ' ').trim()
    for (;;) {
      var m = texto.match(/^([a-zà-ÿ]+)\s+/)
      if (!m) break
      if (!CONECTORES[semAcento(m[1]).toLowerCase()]) break
      texto = texto.slice(m[0].length)
    }
    if (texto.length > MASCARA_MAX) {
      texto = texto.slice(0, MASCARA_MAX)
      var ultimo = texto.lastIndexOf(' ')
      if (ultimo > 12) texto = texto.slice(0, ultimo)
      texto = texto.replace(/[\s,;:.\-]+$/, '') + '…'
    }
    if (uteis(texto) < 3) return ''
    return texto
  }
  function rotuloCurto(idBitrix, titulo, privada) { return mascararTitulo(idBitrix, titulo, privada) }

  var agora = Date.now()
  var hojeDia = diaLocal(agora)

  var painel = null
  try {
    var achados = $app.findRecordsByFilter('bhc_paineis', '', '-created', 500, 0)
    for (var ia = 0; ia < achados.length; ia++) {
      if (String(achados[ia].getString('token') || '') === chave) { painel = achados[ia]; break }
    }
  } catch (errP) { $app.logger().error('bhc tv: leitura de painel falhou', 'erro', String(errP)) }
  if (!painel) {
    var temAlgum = false
    try { temAlgum = $app.findRecordsByFilter('bhc_paineis', '', '', 1, 0).length > 0 } catch (errT) {}
    if (!temAlgum) {
      return e.json(503, { ok: false, motivo: 'sem_chave', mensagem: 'O modo TV ainda não tem painel configurado no servidor.' })
    }
    return e.json(401, { ok: false, motivo: 'chave', mensagem: 'O endereço desta TV não pertence a nenhum painel.' })
  }
  if (painel.getBool('ativo') === false) {
    return e.json(401, { ok: false, motivo: 'inativo', mensagem: 'Este painel foi desativado.' })
  }

  var painelId = painel.id
  var painelNome = painel.getString('nome') || 'Painel'
  var painelTitulo = String(painel.getString('tv_titulo') || '').trim() || painelNome
  var grupos = listaGrupos(painel.getString('grupos'))
  var telaPrivada = painel.getBool('tela_privada') === true
  var mapaTemplates = lerTemplates(painel.getString('templates'), grupos)

  var blocos = { numeros: true, aging: true, carga: true, serie: true, risco: true }
  var segundos = 60
  try {
    var cf = $app.findRecordsByFilter('bhc_config', '', '', 1, 0)
    if (cf.length) {
      var bl = cf[0].getString('tv_blocos')
      if (bl) {
        var obj = JSON.parse(bl)
        var ks0 = ['numeros', 'aging', 'carga', 'serie', 'risco']
        for (var ik0 = 0; ik0 < ks0.length; ik0++) { if (obj[ks0[ik0]] === false) blocos[ks0[ik0]] = false }
      }
      var sg0 = cf[0].getInt('tv_segundos_slide')
      if (!isNaN(sg0) && sg0 >= 5) segundos = Math.min(sg0, 600)
    }
  } catch (errB) {}
  var brutoBlocos = painel.getString('tv_blocos')
  if (brutoBlocos) {
    try {
      var objP = JSON.parse(brutoBlocos)
      var ksP = ['numeros', 'aging', 'carga', 'serie', 'risco']
      for (var ikP = 0; ikP < ksP.length; ikP++) blocos[ksP[ikP]] = objP[ksP[ikP]] !== false
    } catch (errBP) { $app.logger().warn('bhc tv: blocos do painel ilegíveis', 'erro', String(errBP)) }
  }
  var sgP = painel.getInt('tv_segundos_slide')
  if (!isNaN(sgP) && sgP >= 5) segundos = Math.min(sgP, 600)

  var nomesProj = {}
  try {
    var todosProj = $app.findRecordsByFilter('bhc_projetos', '', 'group_id', 500, 0)
    for (var ip = 0; ip < todosProj.length; ip++) {
      var g = todosProj[ip].getInt('group_id')
      nomesProj[String(g)] = todosProj[ip].getString('nome') || 'Projeto ' + g
    }
  } catch (errN) { $app.logger().warn('bhc tv: nomes de projeto falharam', 'erro', String(errN)) }
  function nomeDo(g) {
    if (g === 0) return 'Sem projeto'
    return nomesProj[String(g)] || 'Projeto ' + g
  }

  var coletadoMs = null
  try {
    var logs = $app.findRecordsByFilter('bhc_sync_log', '', '-terminado_em', 1, 0)
    if (logs.length) {
      coletadoMs = msDe(logs[0].getString('terminado_em'))
      if (coletadoMs === null) coletadoMs = msDe(logs[0].getString('iniciado_em'))
    }
  } catch (errL) {}

  var slides = [{ chave: 'geral', tipo: 'geral', template: 'resumo', nome: 'Visão geral', gid: null }]
  for (var ig = 0; ig < grupos.length; ig++) {
    var gsl = grupos[ig]
    var ts = mapaTemplates[String(gsl)]
    for (var it = 0; it < ts.length; it++) {
      slides.push({ chave: String(gsl) + '.' + ts[it], tipo: 'projeto', template: ts[it], template_nome: TEMPLATES[ts[it]].nome, nome: nomeDo(gsl), gid: gsl })
    }
  }
  var meta = {
    ok: true,
    painel: { id: painelId, nome: painelNome, titulo: painelTitulo, slug: painel.getString('slug') || '' },
    segundos_slide: segundos,
    blocos: blocos,
    tela_privada: telaPrivada,
    templates: mapaTemplates,
    templates_validos: ORDEM_TEMPLATES,
    template_nomes: {
      resumo: TEMPLATES.resumo.nome,
      gantt: TEMPLATES.gantt.nome,
      kanban_prazo: TEMPLATES.kanban_prazo.nome,
      kanban_basico: TEMPLATES.kanban_basico.nome,
      grafico: TEMPLATES.grafico.nome,
      lista_escada: TEMPLATES.lista_escada.nome,
    },
    // BRIEF B (26/11/2026, DONA): a resposta declarava gantt:22 e coluna:8 —
    // números que NÃO são os tetos (600/800) e que faziam a tela acreditar que
    // só existia isso. Os cortes de 22 e 8 são de layout do cliente; aqui o
    // servidor diz o TETO REAL de itens que pode entregar.
    limites: { gantt: TETO_GANTT, coluna: TETO_COLUNA, lista: TETO_LISTA },
    gerado_em: isoDe(agora),
    coletado_em: isoDe(coletadoMs),
  }
  var pedido = lerParam('slide')
  if (!pedido) {
    meta.slides = slides
    meta.vazio = false
    return e.json(200, meta)
  }

  var alvoSlide = null
  for (var isl = 0; isl < slides.length; isl++) { if (slides[isl].chave === pedido) alvoSlide = slides[isl] }
  var pedidoGid = null
  var pedidoTemplate = 'resumo'
  if (pedido !== 'geral') {
    if (/^\d+$/.test(pedido)) { pedidoGid = parseInt(pedido, 10); pedidoTemplate = 'resumo' }
    else if (/^\d+\.[a-z_]+$/.test(pedido)) {
      var partes = pedido.split('.')
      pedidoGid = parseInt(partes[0], 10)
      pedidoTemplate = partes[1]
      if (!TEMPLATES[pedidoTemplate]) {
        return e.json(400, { ok: false, motivo: 'slide', mensagem: 'Template desconhecido: ' + pedidoTemplate + '.' })
      }
    } else {
      return e.json(400, { ok: false, motivo: 'slide', mensagem: 'slide inválido.' })
    }
    if (grupos.indexOf(pedidoGid) < 0) {
      return e.json(404, { ok: false, motivo: 'fora_do_painel', mensagem: 'Este projeto não pertence a este painel.' })
    }
    if (!alvoSlide) {
      return e.json(404, { ok: false, motivo: 'fora_do_painel', mensagem: 'O template ' + (TEMPLATES[pedidoTemplate] ? TEMPLATES[pedidoTemplate].nome : pedidoTemplate) + ' não está marcado para este projeto no painel.' })
    }
  }

  var assinatura = grupos.join(',') + '|v76|' + pedidoDeAssinatura(mapaTemplates, grupos) + '|' + (telaPrivada ? '1' : '0')
  function pedidoDeAssinatura(mapa, gs) {
    var out = []
    for (var i = 0; i < gs.length; i++) out.push(String(gs[i]) + ':' + mapa[String(gs[i])].join('+'))
    return out.join(';')
  }
  var cacheSlide = '__painel__'
  var conjunto = null
  try {
    var achCache = $app.findRecordsByFilter('bhc_tv_cache', 'painel_id = "' + String(painelId).replace(/"/g, '') + '" && slide = "' + cacheSlide + '"', '-gerado_em', 1, 0)
    if (achCache.length) {
      var corpoCache = achCache[0].getString('corpo')
      var geradoMs = msDe(achCache[0].getString('gerado_em'))
      if (corpoCache && geradoMs !== null && agora - geradoMs < CACHE_MS) {
        var objCache = JSON.parse(corpoCache)
        if (objCache && objCache.assinatura === assinatura) conjunto = objCache
      }
    }
  } catch (errC) { $app.logger().warn('bhc tv: cache ilegível', 'erro', String(errC)) }

  if (!conjunto) {
    var abertasRs = []
    try {
      abertasRs = ler('bhc_tarefas', 'aberta = true && removida != true', ['id_bitrix','projeto_group_id','titulo','status','status_rotulo','prazo','criada_em','aging_dias','responsavel_id','responsavel_nome'])
    } catch (errAb) {
      $app.logger().error('bhc tv: leitura de abertas falhou', 'erro', String(errAb))
      return e.json(500, { ok: false, motivo: 'leitura', mensagem: 'Não consegui ler os números agora.' })
    }

    var fechadas7 = {}
    var fechadasDetalhe = {}
    try {
      var corte7 = isoDe(agora - 7 * 86400000).replace(' ', 'T') + 'Z'
      var fechRs = ler('bhc_tarefas', 'aberta = false && fechada_em >= "' + corte7 + '"', ['projeto_group_id','status','id_bitrix','titulo','fechada_em','responsavel_nome'])
      for (var if7 = 0; if7 < fechRs.length; if7++) {
        var gf = String(n(fechRs[if7].projeto_group_id))
        fechadas7[gf] = (fechadas7[gf] || 0) + 1
        if (!fechadasDetalhe[gf]) fechadasDetalhe[gf] = []
        fechadasDetalhe[gf].push({ idb: n(fechRs[if7].id_bitrix), tit: String(fechRs[if7].titulo || ''), fe: msDe(fechRs[if7].fechada_em), rnome: String(fechRs[if7].responsavel_nome || '') })
      }
      var chavesF = Object.keys(fechadasDetalhe)
      for (var cf = 0; cf < chavesF.length; cf++) {
        fechadasDetalhe[chavesF[cf]].sort(function (a, b) {
          var fa = a.fe === null ? 0 : a.fe
          var fb = b.fe === null ? 0 : b.fe
          if (fa !== fb) return fb - fa
          return b.idb - a.idb
        })
      }
      var prontaF = {}
      for (var cf2 = 0; cf2 < chavesF.length; cf2++) {
        var arrF = fechadasDetalhe[chavesF[cf2]]
        var outF = []
        for (var ff = 0; ff < arrF.length; ff++) {
          var titF = mascararTitulo(arrF[ff].idb, arrF[ff].tit, telaPrivada)
          outF.push({ idb: arrF[ff].idb, titulo: titF, rnome: arrF[ff].rnome, fechada: arrF[ff].fe === null ? '' : rotuloDiaMs(arrF[ff].fe) })
        }
        prontaF[chavesF[cf2]] = outF
      }
      fechadasDetalhe = prontaF
    } catch (errF7) { $app.logger().warn('bhc tv: fechadas 7d falharam', 'erro', String(errF7)) }

    function zerado() {
      return { abertas: 0, vencidas: 0, sem_prazo: 0, em_dia: 0, a30: 0, a90: 0, a900: 0, sem_idade: 0, pessoas: {} }
    }
    var porGrupo = {}
    for (var iz = 0; iz < grupos.length; iz++) { porGrupo[String(grupos[iz])] = { acc: zerado(), tarefas: [] } }
    var geral = zerado()
    var totalBase = 0

    for (var ia2 = 0; ia2 < abertasRs.length; ia2++) {
      var t = abertasRs[ia2]
      totalBase++
      var gidT = n(t.projeto_group_id)
      if (!porGrupo[String(gidT)]) continue
      var pz = msDe(t.prazo)
      var cr = msDe(t.criada_em)
      var idade = null
      if (cr !== null) idade = hojeDia - diaLocal(cr)
      else if (n(t.aging_dias) > 0) idade = n(t.aging_dias)
      var tarefa = { idb: n(t.id_bitrix), tit: String(t.titulo || ''), pz: pz, cr: cr, rid: n(t.responsavel_id), rnome: String(t.responsavel_nome || ''), st: n(t.status), sr: String(t.status_rotulo || ''), idade: idade }
      porGrupo[String(gidT)].tarefas.push(tarefa)
      var alvos = [porGrupo[String(gidT)].acc, geral]
      for (var ia3 = 0; ia3 < alvos.length; ia3++) {
        var A = alvos[ia3]
        A.abertas++
        if (pz === null) A.sem_prazo++
        else if (pz < agora) A.vencidas++
        else A.em_dia++
        if (idade === null) A.sem_idade++
        else if (idade > 90) A.a900++
        else if (idade > 30) A.a90++
        else A.a30++
        var rid = String(tarefa.rid)
        if (!A.pessoas[rid]) A.pessoas[rid] = { nome: '', abertas: 0, vencidas: 0 }
        A.pessoas[rid].abertas++
        if (pz !== null && pz < agora) A.pessoas[rid].vencidas++
        if (tarefa.rnome && !A.pessoas[rid].nome) A.pessoas[rid].nome = tarefa.rnome
      }
    }

    function contar(filtro) {
      var total = 0
      for (var pg = 0; pg < 12; pg++) {
        var lote = $app.findRecordsByFilter('bhc_tarefas', filtro, 'id', 500, pg * 500)
        total += lote.length
        if (lote.length < 500) break
      }
      return total
    }
    function aderenciaDe(gidFiltro) {
      var base = 0
      var ok = 0
      try {
        var filtroGrupos = ''
        if (gidFiltro === null) {
          if (!grupos.length) return { base: 0, ok: 0 }
          filtroGrupos = ' && ('
          for (var ig3 = 0; ig3 < grupos.length; ig3++) {
            if (ig3 > 0) filtroGrupos += ' || '
            filtroGrupos += 'projeto_group_id = ' + grupos[ig3]
          }
          filtroGrupos += ')'
        } else { filtroGrupos = ' && projeto_group_id = ' + gidFiltro }
        base = contar('aberta = false && prazo != ""' + filtroGrupos)
        ok = contar('aberta = false && prazo != "" && aderente_prazo = true' + filtroGrupos)
      } catch (errAd) { $app.logger().warn('bhc tv: aderencia falhou', 'erro', String(errAd)) }
      return { base: base, ok: ok }
    }

    var seriePorGrupo = {}
    try {
      var snaps = $app.findRecordsByFilter('bhc_snapshots', 'projeto_group_id != 999999', '-data', 400, 0)
      for (var is = 0; is < snaps.length; is++) {
        var gS = snaps[is].getInt('projeto_group_id')
        var chaveS = gS === -1 ? '0' : String(gS)
        if (!seriePorGrupo[chaveS]) seriePorGrupo[chaveS] = []
        var arr = seriePorGrupo[chaveS]
        if (arr.length < 14) arr.push({ data: rotuloDia(snaps[is].getString('data')), abertas: snaps[is].getInt('abertas') })
      }
    } catch (errSn) { $app.logger().warn('bhc tv: série falhou', 'erro', String(errSn)) }

/*@M@*/
