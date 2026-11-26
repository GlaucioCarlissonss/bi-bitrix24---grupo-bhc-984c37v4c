// MODO TV — gestão à vista, sem login, com chave POR PAINEL e AGORA COM
// TEMPLATES DE VISUAL POR PROJETO (tarefa da DONA, 26/11/2026).
//
// O QUE MUDOU NESTA VERSÃO
//   - cada projeto marcado no painel pode ter 1+ templates. Projeto com 2+
//     gera UM SLIDE POR TEMPLATE, na ordem em que foram marcados. Os templates:
//       resumo          o recorte de números/aging/carga/série/risco (o de antes)
//       gantt           criada_em -> prazo, barra vermelha se vencida (18 itens)
//       kanban_prazo    vencida / hoje / 7 dias / 30 dias / depois (8 por coluna)
//       kanban_basico   status do Bitrix (8 por coluna)
//       grafico         donut por status + barras por responsável
//       lista_escada    as 20 mais antigas, com dias de atraso e responsável
//     Id do slide = grupo + template ('331.gantt'). O painel antigo, sem campo
//     de templates, lê como ['resumo'] e a parede ligada continua IDÊNTICA.
//
// LGPD — A REGRA QUE DECIDE O DESENHO
//   gantt, kanban e lista mostram TÍTULO de tarefa, e neste portal o título
//   carrega nome de paciente (medido: "SOLICITAR REMOÇÃO DA PAC DAYANNA
//   COSTA"). Portanto, por PADRÃO, o servidor devolve o título MASCARADO:
//   "#<id> · <até 28 caracteres sem nome próprio>". O nome sai de dois jeitos:
//     a) tudo a partir de marcador de paciente (PAC, PACIENTE, SR., SRA., CPF)
//        é cortado fora — nada depois do marcador sai;
//     b) das palavras restantes só ficam as de INICIAL MINÚSCULA, os códigos
//        (D25.1, 1.2) e um vocabulário de processo verificado nesta base.
//        Nome próprio em português começa com maiúscula: cai fora.
//   Título inteiro SÓ se o painel tiver tela_privada = true, e a tela /paineis
//   avisa em vermelho "só sala fechada". O campo nunca nasce ligado: painel
//   existente, duplicado ou novo nasce com tela_privada = false.
//   O template 'grafico' e o 'resumo' não levam título nenhum — só número.
//
// VOLUME
//   AL tem 667 abertas e RJ 395 (medido hoje). Trazer 667 linhas para uma grade
//   de 18 não é "mais completo", é payload morto: cada template tem teto
//   (gantt 18, kanban 8 por coluna, lista 20) e o resto vira contador honesto
//   ("+649 nesta coluna"), nunca silêncio.
//
// CACHE E CUSTO
//   A agregação de TODOS os grupos do painel é lida uma vez e gravada em
//   bhc_tv_cache (slide '__painel__') por 30 s. Um pedido de slide só recorta o
//   que já está lá; dez televisores não viram dez varreduras da base.
//
// O QUE ESTA ROTA NUNCA DEVOLVE SEM tela_privada: título inteiro, descrição,
// nome de paciente. Nem no gantt, nem no kanban, nem na lista.
//
// ASSINATURA: /backend/v1/bhc-tv?k=<token>[&slide=geral|<gid>|<gid>.<template>]
//   sem slide        -> manifesto: os slides do painel, na ordem
//   slide=geral      -> visão geral (soma dos grupos marcados)
//   slide=<gid>      -> atalho antigo: resumo daquele projeto
//   slide=331.gantt  -> um template daquele projeto
//
// ARMADILHAS DO RUNTIME (custaram build caro, não reintroduzir):
//   1) LEITURA POR SQL CRU dá panic do Go que o try/catch do JS NÃO pega —
//      rota 500 sem log ou lista zerada sem erro. Aqui é sempre
//      $app.findRecordsByFilter paginado. Escrita por SQL cru funciona.
//   2) findRecordsByFilter com 5 argumentos. O 6º (objeto de params) derruba o
//      runtime.
//   3) hooks rodam em outro pool de VM: nada declarado fora do callback existe.
routerAdd('GET', '/backend/v1/bhc-tv', (e) => {
  // ================== constantes de produto ==================
  // 2026-11-26: a linha do gantt ficou ~30% mais baixa, então cabe mais item.
  // 22 com prazo + 4 sem prazo = 26 linhas no espaço que antes levava 18.
  var TETO_GANTT = 22 // itens com prazo no gantt
  var TETO_GANTT_SEM_PRAZO = 4 // linhas de 'sem prazo' (cinza tracejada)
  var TETO_COLUNA = 8 // itens por coluna de kanban
  var TETO_LISTA = 400 // lista mostra TODAS as abertas; teto e guarda de payload
  var TETO_CARGA_GRAFICO = 7 // barras por pessoa (tarefa da DONA: máx 7)
  var TETO_CARGA_RESUMO = 7 // linhas de "carga por pessoa" no resumo
  var CACHE_MS = 30000
  var MASCARA_MAX = 28

  // ================== NOME DE PESSOA (26/11/2026, tarefa da DONA) ==================
  // O responsável é obrigatório no Bitrix, mas o NOME chegava vazio em 86 das
  // 151 abertas do 331 — falha de junção na ingestão, já corrigida no
  // bhc_ingest.js. A TV não pode esperar a próxima carga para dizer a verdade,
  // então resolve o nome aqui por bhc_responsaveis.bitrix_id e, se não achar,
  // escreve "Responsável #<id>". Duas coisas que esta função NUNCA devolve:
  //   - vazio: linha sem nome na parede não se lê;
  //   - "Sem responsável": a frase some com a pessoa E juntava duas pessoas
  //     diferentes na mesma linha da tela.
  // "Usuário <id>" também é recusado: é o genérico que a ingestão antiga
  // gravava e que não é nome de ninguém.
  var _nomesPessoa = null
  function ehGenerico(v) {
    var s = String(v || '').trim()
    if (!s) return true
    if (s === 'Sem responsável' || s === 'Sem responsavel') return true
    if (/^Usuário\s+\d+$/.test(s)) return true
    if (/^Usuario\s+\d+$/.test(s)) return true
    if (/^Responsável\s+#\d+$/.test(s)) return true
    return false
  }
  function nomesDePessoa() {
    if (_nomesPessoa) return _nomesPessoa
    var mapa = {}
    try {
      var rs = $app.findRecordsByFilter('bhc_responsaveis', 'bitrix_id > 0', '', 500, 0)
      for (var i = 0; i < rs.length; i++) {
        var bid = rs[i].getInt('bitrix_id')
        var nm = String(rs[i].getString('nome') || '').trim()
        if (bid && !ehGenerico(nm)) mapa[String(bid)] = nm
      }
    } catch (errN) {
      $app.logger().warn('bhc tv: nomes de pessoa', 'erro', String(errN))
    }
    _nomesPessoa = mapa
    return mapa
  }
  function nomePessoa(rid, rnome) {
    if (!ehGenerico(rnome)) return String(rnome).trim()
    var m = nomesDePessoa()[String(rid)]
    if (m) return m
    return rid ? 'Responsável #' + rid : ''
  }

  // ordem canônica dos templates (é a ordem oferecida na tela)
  var TEMPLATES = {
    resumo: { nome: 'Resumo do projeto', titulos: false },
    gantt: { nome: 'Gantt por prazo', titulos: true },
    kanban_prazo: { nome: 'Kanban por prazo', titulos: true },
    kanban_basico: { nome: 'Kanban por status', titulos: true },
    grafico: { nome: 'Status e carga', titulos: false },
    lista_escada: { nome: 'Lista dos mais antigos', titulos: true },
  }
  var ORDEM_TEMPLATES = [
    'resumo',
    'gantt',
    'kanban_prazo',
    'kanban_basico',
    'grafico',
    'lista_escada',
  ]

  // Vocabulário de processo verificado nesta base: palavras que aparecem nos
  // títulos e NÃO são nome de pessoa. Fora desta lista, palavra com inicial
  // maiúscula é tratada como nome e cai fora da máscara. Manter curto: cada
  // palavra aqui é uma promessa de que não é nome próprio.
  var PALAVRAS_SEGURAS = {
    acompanhar: 1,
    enviar: 1,
    verificar: 1,
    revisar: 1,
    conferir: 1,
    atualizar: 1,
    alimentar: 1,
    marcar: 1,
    levantar: 1,
    levantamento: 1,
    validar: 1,
    validacao: 1,
    relatorio: 1,
    relatorios: 1,
    agenda: 1,
    diaria: 1,
    rotina: 1,
    calendario: 1,
    fechamento: 1,
    analise: 1,
    envio: 1,
    apresentacao: 1,
    auditoria: 1,
    auditorias: 1,
    treinamento: 1,
    treinamentos: 1,
    planilha: 1,
    controle: 1,
    cadastro: 1,
    documento: 1,
    documentos: 1,
    documentacao: 1,
    qualidade: 1,
    gestao: 1,
    implantacao: 1,
    fatura: 1,
    faturamento: 1,
    contrato: 1,
    contratos: 1,
    equipamento: 1,
    equipamentos: 1,
    solicitacao: 1,
    solicitar: 1,
    remocao: 1,
    manutencao: 1,
    reuniao: 1,
    reunioes: 1,
    visita: 1,
    visitas: 1,
    censo: 1,
    producao: 1,
    prorrogacao: 1,
    prorrogacoes: 1,
    prontuario: 1,
    prontuarios: 1,
    leito: 1,
    estoque: 1,
    compras: 1,
    ponto: 1,
    quadro: 1,
    pessoal: 1,
    vagas: 1,
    indicadores: 1,
    kits: 1,
    rota: 1,
    entrega: 1,
    pendencia: 1,
    pendencias: 1,
    dispensacao: 1,
    unidade: 1,
    mensal: 1,
    quinzenal: 1,
    semanal: 1,
    diario: 1,
    obrigatorio: 1,
    obrigatorios: 1,
    assistencial: 1,
    assistenciais: 1,
    gerente: 1,
    regional: 1,
    nacional: 1,
    cooperativas: 1,
    elegibilidade: 1,
    eficiencia: 1,
    locacao: 1,
    notas: 1,
    nota: 1,
    pedido: 1,
    pedidos: 1,
    orcamento: 1,
    resultado: 1,
    resultados: 1,
    metas: 1,
    meta: 1,
    sistema: 1,
    usuario: 1,
    usuarios: 1,
    acesso: 1,
    acessos: 1,
    senha: 1,
    senhas: 1,
    backup: 1,
    rede: 1,
    servidor: 1,
    impressora: 1,
    computador: 1,
    note: 1,
    telefonia: 1,
    linha: 1,
    linhas: 1,
    chamado: 1,
    chamados: 1,
    abertura: 1,
    encerramento: 1,
    resposta: 1,
    retorno: 1,
    conferencia: 1,
    correcao: 1,
    ajuste: 1,
    ajustes: 1,
    // acrescentado em 2026-11-26: palavras de processo e de fornecedor medidas
    // nos títulos desta base. Nenhuma é nome de pessoa — era por isso que a
    // máscara devolvia VAZIO em 29 de 151 tarefas do 331 ("Acompanhamento",
    // "Go Live HM-GO", "2ª Etapa"). Nome próprio continua caindo fora.
    live: 1,
    etapa: 1,
    etapas: 1,
    fase: 1,
    fases: 1,
    preparacao: 1,
    visualizacao: 1,
    interno: 1,
    interna: 1,
    internos: 1,
    internas: 1,
    lancamento: 1,
    avaliacao: 1,
    integracao: 1,
    evolucao: 1,
    evolucoes: 1,
    fonoaudiologia: 1,
    definir: 1,
    estruturada: 1,
    estruturadas: 1,
    mapeamento: 1,
    processo: 1,
    processos: 1,
    interacao: 1,
    interacoes: 1,
    demais: 1,
    filial: 1,
    filiais: 1,
    spincare: 1,
    runiao: 1,
    rio: 1,
    completa: 1,
    completo: 1,
    protocolo: 1,
    rentabilidade: 1,
    financeira: 1,
    recolhimento: 1,
    incidentes: 1,
    eventos: 1,
    adversos: 1,
    tabelas: 1,
    suporte: 1,
    bitrix: 1,
    modelo: 1,
    importancia: 1,
    revisao: 1,
    implantar: 1,
    ticket: 1,
    tickets: 1,
    medportal: 1,
    iw: 1,
    emad: 1,
    geap: 1,
    amil: 1,
    ops: 1,
    kpi: 1,
    rh: 1,
    bi: 1,
    ti: 1,
    bitrix: 1,
    bitrix24: 1,
    spin: 1,
    spincare: 1,
    suporte: 1,
    completa: 1,
    recolhimento: 1,
    financeira: 1,
    financeiro: 1,
    rentabilidade: 1,
    acompanhamento: 1,
    acomapnhar: 1,
    eventos: 1,
    painel: 1,
    pos: 1,
    incidentes: 1,
    adversos: 1,
    instrucao: 1,
    instrucoes: 1,
    trabalho: 1,
    tabelas: 1,
    gerencial: 1,
    fca: 1,
    protocolo: 1,
    criar: 1,
    email: 1,
    mail: 1,
    realizar: 1,
    aprovacao: 1,
    execucao: 1,
    analisar: 1,
    implantar: 1,
    implementar: 1,
    reclamacao: 1,
    ticket: 1,
    definicao: 1,
    definir: 1,
    melhorar: 1,
    melhoria: 1,
    adequacao: 1,
    captacao: 1,
    hands: 1,
    medicamentos: 1,
    medicos: 1,
    informativo: 1,
    ouvidoria: 1,
    implantacao: 1,
    migracao: 1,
    escala: 1,
    plantao: 1,
    janeiro: 1,
    fevereiro: 1,
    marco: 1,
    abril: 1,
    maio: 1,
    junho: 1,
    julho: 1,
    agosto: 1,
    setembro: 1,
    outubro: 1,
    novembro: 1,
    dezembro: 1,
    go: 1,
    live: 1,
    etapa: 1,
    fase: 1,
    preparacao: 1,
    mapeamento: 1,
    mapear: 1,
    processos: 1,
    interno: 1,
    interna: 1,
    internas: 1,
    internos: 1,
    integracao: 1,
    demais: 1,
    unidade: 1,
    unidades: 1,
    equipe: 1,
    produtos: 1,
    profissional: 1,
    profissionais: 1,
    cliente: 1,
    clientes: 1,
    hospital: 1,
    hospitais: 1,
    cooperativa: 1,
    operadora: 1,
    operadoras: 1,
    prestador: 1,
    prestadores: 1,
    agenda: 1,
    mensal: 1,
    quinzenal: 1,
    semanal: 1,
    trimestral: 1,
    anual: 1,
    modulo: 1,
    modulos: 1,
    tela: 1,
    telas: 1,
    campanha: 1,
    campanhas: 1,
    projeto: 1,
    projetos: 1,
    tarefa: 1,
    tarefas: 1,
    demanda: 1,
    demandas: 1,
    chamada: 1,
    chamadas: 1,
    fechamento: 1,
    vencimento: 1,
    renovacao: 1,
    assinatura: 1,
    certificado: 1,
    certificados: 1,
    token: 1,
    tokens: 1,
    permissao: 1,
    permissoes: 1,
    restore: 1,
    servidores: 1,
    impressora: 1,
    impressoras: 1,
    desktop: 1,
    monitor: 1,
    monitores: 1,
    camera: 1,
    cameras: 1,
    telefone: 1,
    telefones: 1,
    ramal: 1,
    ramais: 1,
    chip: 1,
    chips: 1,
    plano: 1,
    planos: 1,
    boleto: 1,
    boletos: 1,
    fiscal: 1,
    imposto: 1,
    impostos: 1,
    pagamento: 1,
    pagamentos: 1,
    contabil: 1,
    contabilidade: 1,
    custo: 1,
    custos: 1,
    despesa: 1,
    despesas: 1,
    receita: 1,
    receitas: 1,
    caixa: 1,
    conciliacao: 1,
    bancaria: 1,
    extrato: 1,
    contas: 1,
    banco: 1,
    bancos: 1,
    cartao: 1,
    cartoes: 1,
    credito: 1,
    debito: 1,
    pix: 1,
    transferencia: 1,
    deposito: 1,
    saque: 1,
    saldo: 1,
    emad: 1,
    prorrogacao: 1,
    prorrogacoes: 1,
    pcte: 1,
    kpis: 1,
    assistencial: 1,
    elegibilidade: 1,
    eficiencia: 1,
    gerente: 1,
    regional: 1,
    nacional: 1,
    mhc: 1,
    faturamento: 1,
    aracaju: 1,
    natal: 1,
    manaus: 1,
    recife: 1,
    salvador: 1,
    fortaleza: 1,
    goiania: 1,
    campina: 1,
    maceio: 1,
    domiciliar: 1,
    enfermagem: 1,
    fisioterapia: 1,
    farmacia: 1,
    farmaceutica: 1,
    prescricao: 1,
    dispensacao: 1,
    regimento: 1,
    politica: 1,
    padronizar: 1,
    planejamento: 1,
    prevencao: 1,
    infeccao: 1,
    saude: 1,
    sus: 1,
    nps: 1,
    cnu: 1,
    unimed: 1,
    care: 1,
    servicos: 1,
    comercial: 1,
    corporativo: 1,
    tecnico: 1,
    fluxograma: 1,
    fluxo: 1,
    formulario: 1,
    proposta: 1,
    requisitos: 1,
    registro: 1,
    portaria: 1,
    planejar: 1,
    revisitar: 1,
    liberar: 1,
    liberacao: 1,
    ajustar: 1,
    ajuste: 1,
    manter: 1,
    atuar: 1,
    fortalecer: 1,
    avaliacao: 1,
    procedimento: 1,
    pessoa: 1,
    pessoas: 1,
    multiprofissional: 1,
    residencial: 1,
    previa: 1,
    parcialmente: 1,
    testes: 1,
    limpeza: 1,
    assistencia: 1,
    filiais: 1,
    renovacoes: 1,
    reunioes: 1,
    reuniao: 1,
    treinamentos: 1,
    listagem: 1,
    cadastro: 1,
    cadastral: 1,
    saneamento: 1,
    homologacao: 1,
    crachas: 1,
    artes: 1,
    coleta: 1,
    coletas: 1,
    envio: 1,
    envios: 1,
    rotinas: 1,
    diarias: 1,
  }
  // conectores que não podem abrir a máscara (ficaria "· com liberação")
  var CONECTORES = {
    a: 1,
    o: 1,
    as: 1,
    os: 1,
    de: 1,
    da: 1,
    do: 1,
    das: 1,
    dos: 1,
    e: 1,
    em: 1,
    no: 1,
    na: 1,
    nos: 1,
    nas: 1,
    com: 1,
    para: 1,
    por: 1,
    ao: 1,
    aos: 1,
    ou: 1,
    que: 1,
    se: 1,
    sem: 1,
    sob: 1,
    entre: 1,
    ate: 1,
  }

  // ================== entrada ==================
  function lerParam(nome) {
    var v = ''
    try {
      v = e.queryParam(nome) || ''
    } catch (x1) {
      v = ''
    }
    if (!v) {
      try {
        var u = String(e.request.url)
        var p = u.indexOf('?')
        if (p >= 0) {
          var partes = u.slice(p + 1).split('&')
          for (var i = 0; i < partes.length; i++) {
            var kv = partes[i].split('=')
            if (kv[0] === nome) {
              v = decodeURIComponent(kv[1] || '')
              break
            }
          }
        }
      } catch (x2) {}
    }
    return String(v || '').trim()
  }

  var chave = lerParam('k')
  if (!chave) {
    try {
      chave = String(e.request.header.get('X-Tv-Token') || '').trim()
    } catch (x3) {}
  }

  // ================== utilidades (inline: nada fora do callback existe) ==================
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
  function diaLocal(ms) {
    return Math.floor((ms - 3 * 3600 * 1000) / 86400000)
  }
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
  function pc(a, b) {
    return b ? Math.round((a / b) * 1000) / 10 : null
  }
  function n(v) {
    var x = parseInt(String(v === null || v === undefined ? 0 : v), 10)
    return isNaN(x) ? 0 : x
  }
  function listaGrupos(bruto) {
    var out = []
    if (bruto === null || bruto === undefined || bruto === '') return out
    var arr = null
    try {
      arr = JSON.parse(String(bruto))
    } catch (x) {
      arr = null
    }
    if (!arr || !arr.length) arr = String(bruto).split(',')
    for (var i = 0; i < arr.length; i++) {
      var s = String(arr[i]).replace(/[^0-9]/g, '')
      if (s === '') continue
      var v = parseInt(s, 10)
      if (!isNaN(v) && v >= 0 && out.indexOf(v) < 0) out.push(v)
    }
    return out
  }
  // templates gravados como {"331":["gantt","lista_escada"], ...}
  function lerTemplates(bruto, grupos) {
    var mapa = {}
    var obj = null
    if (bruto) {
      try {
        obj = JSON.parse(String(bruto))
      } catch (x) {
        obj = null
      }
    }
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
      // painel antigo (sem campo) e projeto sem escolha: resumo, como era antes
      if (!lista.length) lista = ['resumo']
      mapa[String(g)] = lista
    }
    return mapa
  }
  // leitura paginada por filtro: o único caminho de leitura que funciona aqui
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
          else if (
            f === 'projeto_group_id' ||
            f === 'responsavel_id' ||
            f === 'aging_dias' ||
            f === 'status' ||
            f === 'id_bitrix'
          )
            o[f] = r.getInt(f)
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

  // ================== MÁSCARA DE TÍTULO (LGPD) ==================
  // Devolve o texto que pode ir para a parede. tela_privada=true devolve o
  // título inteiro; em qualquer outro caso, NUNCA.
  // sem normalize(): este runtime não garante String.prototype.normalize, e
  // uma exceção aqui derrubaria a rota inteira. O mapa cobre o português.
  function semAcento(s) {
    var t = String(s || '').toLowerCase()
    var mapa = {
      á: 'a',
      à: 'a',
      â: 'a',
      ã: 'a',
      ä: 'a',
      é: 'e',
      è: 'e',
      ê: 'e',
      ë: 'e',
      í: 'i',
      ì: 'i',
      î: 'i',
      ï: 'i',
      ó: 'o',
      ò: 'o',
      ô: 'o',
      õ: 'o',
      ö: 'o',
      ú: 'u',
      ù: 'u',
      û: 'u',
      ü: 'u',
      ç: 'c',
      ñ: 'n',
    }
    var out = ''
    for (var i = 0; i < t.length; i++) {
      var c = t.charAt(i)
      out += mapa[c] || c
    }
    return out
  }
  function mascararTitulo(idBitrix, titulo, privada) {
    var cabeca = '#' + String(idBitrix || '')
    var t = String(titulo || '')
      .replace(/\s+/g, ' ')
      .trim()
    // título curto também não é descrição, nem em tela privada
    if (privada) return uteis(t) < 3 ? '' : t
    if (!t) return ''
    // (a) marcador de paciente: nada depois dele sai
    var corte = -1
    var marcadores = [
      /\bpac\b/i,
      /\bpac\./i,
      /\bpacs\b/i,
      /\bpaciente/i,
      /\bpacientes/i,
      /\bsr\./i,
      /\bsra\./i,
      /\bcfp\b/i,
      /\bcpf\b/i,
      /\brg\b/i,
    ]
    for (var im = 0; im < marcadores.length; im++) {
      var pos = t.search(marcadores[im])
      if (pos >= 0 && (corte < 0 || pos < corte)) corte = pos
    }
    if (corte >= 0) t = t.slice(0, corte)
    // (b) tokeniza e só deixa passar o que não pode ser nome próprio
    var bruto = t.split(/[\s,;:]+/)
    var saida = []
    for (var i = 0; i < bruto.length; i++) {
      var p = bruto[i]
      if (!p) continue
      var limpo = p.replace(/^[(\[{'"\-–—]+/, '').replace(/[)\]}'".,!?:;]+$/, '')
      if (!limpo) continue
      // código do tipo D25.1, D2.2, 1.2, D15 - é identificador de rotina, fica
      if (/^[A-Za-z]?\d+([.\-/]\d+)*$/.test(limpo)) {
        saida.push(limpo)
        continue
      }
      // palavra com inicial minúscula: não é nome próprio em português
      if (/^[a-zà-ÿ]/.test(limpo)) {
        if (CONECTORES[semAcento(limpo).toLowerCase()] && saida.length === 0) continue
        saida.push(limpo)
        continue
      }
      // palavra com inicial maiúscula: só passa se está no vocabulário de
      // processo; caso contrário é nome e cai fora
      var chavePal = semAcento(limpo).toLowerCase()
      if (PALAVRAS_SEGURAS[chavePal]) {
        if (CONECTORES[chavePal] && saida.length === 0) continue
        saida.push(limpo)
      }
    }
    var texto = saida.join(' ').replace(/\s+/g, ' ').trim()
    // tira conector sobrando no começo ("com liberação para…")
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
    // TÍTULO SEM SUBSTÂNCIA (2026-11-26): sobrou menos de 3 caracteres úteis —
    // "", "TI", "2ª" — não é descrição, é ruído. Devolve vazio e a parede
    // escreve "sem descrição" em itálico cinza, em vez de uma linha em branco
    // que parece painel quebrado. Medido: 29 de 151 no projeto 331.
    if (uteis(texto) < 3) return ''
    return texto
  }
  // letra/dígito que sobra: "…", "·" e "-" não são descrição
  function uteis(s) {
    var t = String(s || '')
    var c = 0
    for (var i = 0; i < t.length; i++) {
      if (/[0-9A-Za-z\u00c0-\u024f]/.test(t.charAt(i))) c++
    }
    return c
  }
  function rotuloCurto(idBitrix, titulo, privada) {
    // "…" no começo seria lixo visual; a parede mostra só o #id nesse caso
    return mascararTitulo(idBitrix, titulo, privada)
  }

  var agora = Date.now()
  var hojeDia = diaLocal(agora)

  // ================== 1) qual painel ==================
  var painel = null
  try {
    var achados = $app.findRecordsByFilter('bhc_paineis', '', '-created', 500, 0)
    for (var ia = 0; ia < achados.length; ia++) {
      if (String(achados[ia].getString('token') || '') === chave) {
        painel = achados[ia]
        break
      }
    }
  } catch (errP) {
    $app.logger().error('bhc tv: leitura de painel falhou', 'erro', String(errP))
  }
  if (!painel) {
    var temAlgum = false
    try {
      temAlgum = $app.findRecordsByFilter('bhc_paineis', '', '', 1, 0).length > 0
    } catch (errT) {}
    if (!temAlgum) {
      return e.json(503, {
        ok: false,
        motivo: 'sem_chave',
        mensagem: 'O modo TV ainda não tem painel configurado no servidor.',
      })
    }
    return e.json(401, {
      ok: false,
      motivo: 'chave',
      mensagem: 'O endereço desta TV não pertence a nenhum painel.',
    })
  }
  if (painel.getBool('ativo') === false) {
    return e.json(401, { ok: false, motivo: 'inativo', mensagem: 'Este painel foi desativado.' })
  }

  var painelId = painel.id
  var painelNome = painel.getString('nome') || 'Painel'
  var painelTitulo = String(painel.getString('tv_titulo') || '').trim() || painelNome
  var grupos = listaGrupos(painel.getString('grupos'))
  // PRIVACIDADE: só é verdadeira se gravada como true. Painel sem o campo,
  // painel antigo e painel novo caem todos no mascaramento.
  var telaPrivada = painel.getBool('tela_privada') === true
  var mapaTemplates = lerTemplates(painel.getString('templates'), grupos)

  // ================== 2) blocos e ritmo ==================
  var blocos = { numeros: true, aging: true, carga: true, serie: true, risco: true }
  var segundos = 60
  try {
    var cf = $app.findRecordsByFilter('bhc_config', '', '', 1, 0)
    if (cf.length) {
      var bl = cf[0].getString('tv_blocos')
      if (bl) {
        var obj = JSON.parse(bl)
        var ks0 = ['numeros', 'aging', 'carga', 'serie', 'risco']
        for (var ik0 = 0; ik0 < ks0.length; ik0++) {
          if (obj[ks0[ik0]] === false) blocos[ks0[ik0]] = false
        }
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
    } catch (errBP) {
      $app.logger().warn('bhc tv: blocos do painel ilegíveis', 'erro', String(errBP))
    }
  }
  var sgP = painel.getInt('tv_segundos_slide')
  if (!isNaN(sgP) && sgP >= 5) segundos = Math.min(sgP, 600)

  // ================== 3) nomes dos projetos ==================
  var nomesProj = {}
  try {
    var todosProj = $app.findRecordsByFilter('bhc_projetos', '', 'group_id', 500, 0)
    for (var ip = 0; ip < todosProj.length; ip++) {
      var g = todosProj[ip].getInt('group_id')
      nomesProj[String(g)] = todosProj[ip].getString('nome') || 'Projeto ' + g
    }
  } catch (errN) {
    $app.logger().warn('bhc tv: nomes de projeto falharam', 'erro', String(errN))
  }
  function nomeDo(g) {
    if (g === 0) return 'Sem projeto'
    return nomesProj[String(g)] || 'Projeto ' + g
  }

  // ================== 4) de quando é o dado ==================
  var coletadoMs = null
  try {
    var logs = $app.findRecordsByFilter('bhc_sync_log', '', '-terminado_em', 1, 0)
    if (logs.length) {
      coletadoMs = msDe(logs[0].getString('terminado_em'))
      if (coletadoMs === null) coletadoMs = msDe(logs[0].getString('iniciado_em'))
    }
  } catch (errL) {}

  // ================== 5) manifesto ==================
  // id do slide = grupo + template. Projeto com 2 templates = 2 slides, na
  // ordem cadastrada (é o que faz a leitura ser coerente: gantt e depois a
  // lista do MESMO projeto, um atrás do outro).
  var slides = [
    { chave: 'geral', tipo: 'geral', template: 'resumo', nome: 'Visão geral', gid: null },
  ]
  for (var ig = 0; ig < grupos.length; ig++) {
    var gsl = grupos[ig]
    var ts = mapaTemplates[String(gsl)]
    for (var it = 0; it < ts.length; it++) {
      slides.push({
        chave: String(gsl) + '.' + ts[it],
        tipo: 'projeto',
        template: ts[it],
        template_nome: TEMPLATES[ts[it]].nome,
        nome: nomeDo(gsl),
        gid: gsl,
      })
    }
  }
  var meta = {
    ok: true,
    painel: {
      id: painelId,
      nome: painelNome,
      titulo: painelTitulo,
      slug: painel.getString('slug') || '',
    },
    segundos_slide: segundos,
    blocos: blocos,
    // a tela precisa saber para avisar (e o manifesto é o único lugar que
    // todos os slides leem antes de existir dado)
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

  // ================== 6) qual slide foi pedido ==================
  var alvoSlide = null
  for (var isl = 0; isl < slides.length; isl++) {
    if (slides[isl].chave === pedido) alvoSlide = slides[isl]
  }
  var pedidoGid = null
  var pedidoTemplate = 'resumo'
  if (pedido !== 'geral') {
    // atalho antigo: slide=331 é o resumo do projeto 331
    if (/^\d+$/.test(pedido)) {
      pedidoGid = parseInt(pedido, 10)
      pedidoTemplate = 'resumo'
    } else if (/^\d+\.[a-z_]+$/.test(pedido)) {
      var partes = pedido.split('.')
      pedidoGid = parseInt(partes[0], 10)
      pedidoTemplate = partes[1]
      if (!TEMPLATES[pedidoTemplate]) {
        return e.json(400, {
          ok: false,
          motivo: 'slide',
          mensagem: 'Template desconhecido: ' + pedidoTemplate + '.',
        })
      }
    } else {
      return e.json(400, { ok: false, motivo: 'slide', mensagem: 'slide inválido.' })
    }
    if (grupos.indexOf(pedidoGid) < 0) {
      return e.json(404, {
        ok: false,
        motivo: 'fora_do_painel',
        mensagem: 'Este projeto não pertence a este painel.',
      })
    }
    if (!alvoSlide) {
      // o projeto está no painel, mas este template não foi marcado nele
      return e.json(404, {
        ok: false,
        motivo: 'fora_do_painel',
        mensagem:
          'O template ' +
          (TEMPLATES[pedidoTemplate] ? TEMPLATES[pedidoTemplate].nome : pedidoTemplate) +
          ' não está marcado para este projeto no painel.',
      })
    }
  }

  // ================== 7) agregação com cache de 30 s ==================
  // A assinatura inclui grupos, templates e a flag de privacidade: mudar
  // qualquer um deles invalida o cache (senão a parede mostraria o recorte
  // velho por até 30 s, e no caso da privacidade isso é vazamento, não atraso).
  var assinatura =
    grupos.join(',') +
    '|v76|' +
    pedidoDeAssinatura(mapaTemplates, grupos) +
    '|' +
    (telaPrivada ? '1' : '0')
  function pedidoDeAssinatura(mapa, gs) {
    var out = []
    for (var i = 0; i < gs.length; i++)
      out.push(String(gs[i]) + ':' + mapa[String(gs[i])].join('+'))
    return out.join(';')
  }
  var cacheSlide = '__painel__'
  var conjunto = null
  try {
    var achCache = $app.findRecordsByFilter(
      'bhc_tv_cache',
      'painel_id = "' + String(painelId).replace(/"/g, '') + '" && slide = "' + cacheSlide + '"',
      '-gerado_em',
      1,
      0,
    )
    if (achCache.length) {
      var corpoCache = achCache[0].getString('corpo')
      var geradoMs = msDe(achCache[0].getString('gerado_em'))
      if (corpoCache && geradoMs !== null && agora - geradoMs < CACHE_MS) {
        var objCache = JSON.parse(corpoCache)
        if (objCache && objCache.assinatura === assinatura) conjunto = objCache
      }
    }
  } catch (errC) {
    $app.logger().warn('bhc tv: cache ilegível', 'erro', String(errC))
  }

  if (!conjunto) {
    // ---- leitura única: só as ABERTAS (a fila é o que a parede mostra) ----
    var abertasRs = []
    try {
      abertasRs = ler('bhc_tarefas', 'aberta = true && removida != true', [
        'id_bitrix',
        'projeto_group_id',
        'titulo',
        'status',
        'status_rotulo',
        'prazo',
        'criada_em',
        'aging_dias',
        'responsavel_id',
        'responsavel_nome',
      ])
    } catch (errAb) {
      $app.logger().error('bhc tv: leitura de abertas falhou', 'erro', String(errAb))
      return e.json(500, {
        ok: false,
        motivo: 'leitura',
        mensagem: 'Não consegui ler os números agora.',
      })
    }

    // fechadas nos últimos 7 dias: alimenta a coluna "Concluída" do kanban de
    // status. É uma leitura barata (o portal fechou 127 em 7 dias, medido) e
    // evita a coluna eternamente zerada — o rótulo diz que são 7 dias.
    var fechadas7 = {}
    // O DETALHE das fechadas: a coluna Concluída mostrava SÓ o ID. A DONA
    // pediu descrição mascarada + data de fechamento, no formato das outras
    // colunas — a leitura já era feita, agora ela traz o que desenhar.
    var fechadasDetalhe = {}
    try {
      var corte7 = isoDe(agora - 7 * 86400000).replace(' ', 'T') + 'Z'
      var fechRs = ler('bhc_tarefas', 'aberta = false && fechada_em >= "' + corte7 + '"', [
        'projeto_group_id',
        'status',
        'id_bitrix',
        'titulo',
        'fechada_em',
        'responsavel_nome',
      ])
      for (var if7 = 0; if7 < fechRs.length; if7++) {
        var gf = String(n(fechRs[if7].projeto_group_id))
        fechadas7[gf] = (fechadas7[gf] || 0) + 1
        if (!fechadasDetalhe[gf]) fechadasDetalhe[gf] = []
        fechadasDetalhe[gf].push({
          idb: n(fechRs[if7].id_bitrix),
          tit: String(fechRs[if7].titulo || ''),
          fe: msDe(fechRs[if7].fechada_em),
          rnome: String(fechRs[if7].responsavel_nome || ''),
        })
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
          outF.push({
            idb: arrF[ff].idb,
            titulo: titF,
            rnome: arrF[ff].rnome,
            fechada: arrF[ff].fe === null ? '' : rotuloDiaMs(arrF[ff].fe),
          })
        }
        prontaF[chavesF[cf2]] = outF
      }
      fechadasDetalhe = prontaF
    } catch (errF7) {
      $app.logger().warn('bhc tv: fechadas 7d falharam', 'erro', String(errF7))
    }

    // ---- acumuladores do resumo (mesma conta de antes) ----
    function zerado() {
      return {
        abertas: 0,
        vencidas: 0,
        sem_prazo: 0,
        em_dia: 0,
        a30: 0,
        a90: 0,
        a900: 0,
        sem_idade: 0,
        pessoas: {},
      }
    }
    var porGrupo = {}
    for (var iz = 0; iz < grupos.length; iz++) {
      porGrupo[String(grupos[iz])] = { acc: zerado(), tarefas: [] }
    }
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

      // tarefa normalizada: é dela que os templates desenham
      var tarefa = {
        idb: n(t.id_bitrix),
        tit: String(t.titulo || ''),
        pz: pz,
        cr: cr,
        rid: n(t.responsavel_id),
        rnome: String(t.responsavel_nome || ''),
        st: n(t.status),
        sr: String(t.status_rotulo || ''),
        idade: idade,
      }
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

    // ---- aderência (contagem, por leitura paginada: countRecords não é confiável aqui) ----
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
        } else {
          filtroGrupos = ' && projeto_group_id = ' + gidFiltro
        }
        base = contar('aberta = false && prazo != ""' + filtroGrupos)
        ok = contar('aberta = false && prazo != "" && aderente_prazo = true' + filtroGrupos)
      } catch (errAd) {
        $app.logger().warn('bhc tv: aderencia falhou', 'erro', String(errAd))
      }
      return { base: base, ok: ok }
    }

    // ---- série do backlog por grupo ----
    var seriePorGrupo = {}
    try {
      var snaps = $app.findRecordsByFilter(
        'bhc_snapshots',
        'projeto_group_id != 999999',
        '-data',
        400,
        0,
      )
      for (var is = 0; is < snaps.length; is++) {
        var gS = snaps[is].getInt('projeto_group_id')
        var chaveS = gS === -1 ? '0' : String(gS)
        if (!seriePorGrupo[chaveS]) seriePorGrupo[chaveS] = []
        var arr = seriePorGrupo[chaveS]
        if (arr.length < 14)
          arr.push({
            data: rotuloDia(snaps[is].getString('data')),
            abertas: snaps[is].getInt('abertas'),
          })
      }
    } catch (errSn) {
      $app.logger().warn('bhc tv: série falhou', 'erro', String(errSn))
    }

    // ---- resumo de um acumulador (o slide que já existia) ----
    function recorteDe(A, gid) {
      // UMA LINHA POR PESSOA. A chave do acumulador é o responsavel_id, não o
      // registro: duas linhas do mesmo id são a mesma pessoa e somam. Antes,
      // nome vazio virava "Sem responsável" duas vezes e a parede mostrava
      // duas pessoas diferentes com o mesmo rótulo (medido: 4 e 2 no 331).
      var carga = []
      var chaves = Object.keys(A.pessoas)
      for (var ic = 0; ic < chaves.length; ic++) {
        carga.push({
          nome: nomePessoa(chaves[ic], A.pessoas[chaves[ic]].nome),
          abertas: A.pessoas[chaves[ic]].abertas,
          vencidas: A.pessoas[chaves[ic]].vencidas,
        })
      }
      carga.sort(function (a, b) {
        return b.abertas - a.abertas
      })
      // PERCENTUAL DA FILA (26/11/2026): "118" nao diz se e muito; "78%" diz.
      // O denominador e o TOTAL do recorte, nao o top 6 — senao a soma das
      // barras passaria de 100%.
      for (var ipc = 0; ipc < carga.length; ipc++) {
        carga[ipc].pct = A.abertas > 0 ? pc(carga[ipc].abertas, A.abertas) : null
      }
      var topo = carga.slice(0, TETO_CARGA_RESUMO)
      // A CONTA TEM QUE FECHAR (26/11/2026): com teto de 7 linhas, "a soma das
      // linhas = total" só vale se o resto aparecer em algum lugar. O "+N
      // pessoa(s)" leva junto quantas tarefas elas carregam, senão o número
      // grande do slide não bate com a soma do que está escrito nele.
      var restantePessoas = Math.max(0, carga.length - topo.length)
      var restanteTarefas = 0
      for (var irc = topo.length; irc < carga.length; irc++) restanteTarefas += carga[irc].abertas
      var concentracao = A.abertas > 0 && carga.length ? pc(carga[0].abertas, A.abertas) : null
      var ad = aderenciaDe(gid)
      var serie = []
      if (gid === null) {
        var mapaDia = {}
        for (var ig2 = 0; ig2 < grupos.length; ig2++) {
          var arrG = seriePorGrupo[String(grupos[ig2])] || []
          for (var iag = 0; iag < arrG.length; iag++) {
            var d = arrG[iag].data
            mapaDia[d] = (mapaDia[d] || 0) + arrG[iag].abertas
          }
        }
        var ordens = Object.keys(mapaDia)
        ordens.sort(function (a, b) {
          var pa = a.split('/')
          var pb = b.split('/')
          if (pa[1] !== pb[1]) return parseInt(pa[1], 10) - parseInt(pb[1], 10)
          return parseInt(pa[0], 10) - parseInt(pb[0], 10)
        })
        for (var io2 = 0; io2 < ordens.length && io2 < 14; io2++) {
          serie.push({ data: ordens[io2], abertas: mapaDia[ordens[io2]] })
        }
      } else {
        var arrS = (seriePorGrupo[String(gid)] || []).slice(0)
        arrS.reverse()
        serie = arrS
      }

      var risco = []
      if (A.vencidas > 0) risco.push({ texto: A.vencidas + ' fora do prazo', tom: 'vermelho' })
      if (A.a900 > 0) risco.push({ texto: A.a900 + ' abertas há mais de 90 dias', tom: 'vermelho' })
      if (A.sem_prazo > 0) risco.push({ texto: A.sem_prazo + ' sem prazo definido', tom: 'ambar' })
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

      return {
        numeros: {
          abertas: A.abertas,
          vencidas: A.vencidas,
          sem_prazo: A.sem_prazo,
          acima90: A.a900,
          em_dia: A.em_dia,
          aderencia: pc(ad.ok, ad.base),
          base_aderencia: ad.base,
        },
        aging: [
          { faixa: '0-30', rotulo: '0 a 30 dias', total: A.a30, tom: 'neutro' },
          { faixa: '31-90', rotulo: '31 a 90 dias', total: A.a90, tom: 'neutro' },
          { faixa: '>90', rotulo: 'mais de 90 dias', total: A.a900, tom: 'neutro' },
        ],
        aging_sem_idade: A.sem_idade,
        carga: topo,
        carga_restante: restantePessoas,
        carga_restante_tarefas: restanteTarefas,
        concentracao_pct: concentracao,
        serie: serie,
        serie_dias: serie.length,
        risco: risco.slice(0, 4),
        fechadas_30d: 0,
      }
    }

    // ================== TEMPLATES (só os marcados no painel) ==================
    // Cada construtor recebe as tarefas abertas do grupo e devolve o payload do
    // slide. Teto por template; o que passa do teto vira contador.
    function tituloDe(t, privada) {
      return mascararTitulo(t.idb, t.tit, privada)
    }
    function atrasoDias(t, agoraMs) {
      if (t.pz === null) return null
      return Math.floor((agoraMs - t.pz) / 86400000)
    }

    function montarGantt(tarefas, privada) {
      var comPrazo = []
      var semPrazo = []
      for (var i = 0; i < tarefas.length; i++) {
        if (tarefas[i].pz === null) semPrazo.push(tarefas[i])
        else comPrazo.push(tarefas[i])
      }
      // sem prazo também tem ordem: a mais antiga primeiro
      semPrazo.sort(function (a, b) {
        var ca = a.cr === null ? 9e15 : a.cr
        var cb = b.cr === null ? 9e15 : b.cr
        if (ca !== cb) return ca - cb
        return a.idb - b.idb
      })
      comPrazo.sort(function (a, b) {
        if (a.pz !== b.pz) return a.pz - b.pz
        return a.idb - b.idb
      })
      var itens = []
      var de = null
      var ate = null
      for (var j = 0; j < comPrazo.length && j < TETO_GANTT; j++) {
        var t = comPrazo[j]
        // sem data de criação a barra começa no prazo: barra de tamanho zero é
        // honesta (o dado que falta é a criação), inventar data não é
        var inicio = t.cr === null ? t.pz : t.cr
        if (t.cr !== null && t.cr > t.pz) inicio = t.pz
        if (de === null || inicio < de) de = inicio
        if (ate === null || t.pz > ate) ate = t.pz
        var titG = tituloDe(t, privada)
        itens.push({
          id: t.idb,
          titulo: titG,
          sem_descricao: titG === '',
          inicio_ms: inicio,
          fim_ms: t.pz,
          inicio: rotuloDiaMs(inicio),
          fim: rotuloDiaMs(t.pz),
          atraso_dias: atrasoDias(t, agora),
          vencida: t.pz < agora,
          // VERMELHO SÓ É PRAZO VENCIDO (2026-11-26). A cor sai do tom, que o
          // servidor decide: quem vence hoje é âmbar, quem ainda tem prazo é
          // azul. Antes a tarefa sem prazo herdava vermelho sem ter vencido.
          tom: t.pz < agora ? 'vencida' : diaLocal(t.pz) <= hojeDia ? 'hoje' : 'futuro',
          resp: t.rnome,
        })
      }
      // SEM PRAZO no fim, sem barra de eixo: cinza tracejada e o rótulo na
      // coluna do prazo. Antes estas tarefas não apareciam no gantt; esconder
      // 24 de 151 era mentir sobre o tamanho da fila.
      var semPrazoItens = []
      for (var k = 0; k < semPrazo.length && k < TETO_GANTT_SEM_PRAZO; k++) {
        var sp = semPrazo[k]
        var titS = tituloDe(sp, privada)
        semPrazoItens.push({
          id: sp.idb,
          titulo: titS,
          sem_descricao: titS === '',
          criada: sp.cr === null ? '' : rotuloDiaMs(sp.cr),
          idade: sp.idade,
          resp: sp.rnome,
        })
      }
      return {
        itens: itens,
        sem_prazo_itens: semPrazoItens,
        com_prazo: comPrazo.length,
        sem_prazo: semPrazo.length,
        restantes: Math.max(0, comPrazo.length - itens.length),
        restantes_sem_prazo: Math.max(0, semPrazo.length - semPrazoItens.length),
        janela_de: de,
        janela_ate: ate,
      }
    }

    function montarKanbanPrazo(tarefas, privada) {
      // ORDEM FIXA (2026-11-26): Vencida, Vence hoje, Até 7, Até 30, Depois de
      // 30, SEM PRAZO. A coluna SEM PRAZO existe porque 24 tarefas do 331 não
      // apareciam em coluna nenhuma: a soma das colunas tem que dar o total.
      var cols = [
        { chave: 'vencida', rotulo: 'Vencida', total: 0, itens: [], restantes: 0, tom: 'vermelho' },
        { chave: 'hoje', rotulo: 'Vence hoje', total: 0, itens: [], restantes: 0, tom: 'ambar' },
        { chave: '7d', rotulo: 'Até 7 dias', total: 0, itens: [], restantes: 0, tom: 'neutro' },
        { chave: '30d', rotulo: 'Até 30 dias', total: 0, itens: [], restantes: 0, tom: 'neutro' },
        {
          chave: 'depois',
          rotulo: 'Depois de 30 dias',
          total: 0,
          itens: [],
          restantes: 0,
          tom: 'neutro',
        },
        {
          chave: 'sem_prazo',
          rotulo: 'Sem prazo',
          total: 0,
          itens: [],
          restantes: 0,
          tom: 'cinza',
          nota: 'sem data no Bitrix',
        },
      ]
      var porChave = {
        vencida: cols[0],
        hoje: cols[1],
        '7d': cols[2],
        '30d': cols[3],
        depois: cols[4],
        sem_prazo: cols[5],
      }
      var semPrazo = 0
      for (var i = 0; i < tarefas.length; i++) {
        var t = tarefas[i]
        var ch = ''
        if (t.pz === null) {
          semPrazo++
          ch = 'sem_prazo'
        } else if (t.pz < agora) ch = 'vencida'
        else {
          var d = diaLocal(t.pz) - hojeDia
          if (d <= 0) ch = 'hoje'
          else if (d <= 7) ch = '7d'
          else if (d <= 30) ch = '30d'
          else ch = 'depois'
        }
        var col = porChave[ch]
        col.total++
        if (col.itens.length < TETO_COLUNA) {
          var titK = tituloDe(t, privada)
          col.itens.push({
            id: t.idb,
            titulo: titK,
            sem_descricao: titK === '',
            resp: t.rnome,
            criada: t.cr === null ? '' : rotuloDiaMs(t.cr),
            prazo: t.pz === null ? '' : rotuloDiaMs(t.pz),
            atraso_dias: atrasoDias(t, agora),
          })
        } else col.restantes++
      }
      // dentro da coluna: quem vence antes primeiro (vencida: a mais velha)
      for (var c = 0; c < cols.length; c++) {
        cols[c].itens.sort(function (a, b) {
          if (a.atraso_dias === null && b.atraso_dias === null) return 0
          if (a.atraso_dias === null) return 1
          if (b.atraso_dias === null) return -1
          return b.atraso_dias - a.atraso_dias
        })
      }
      return { colunas: cols, sem_prazo: semPrazo, total: tarefas.length }
    }

    function montarKanbanBasico(tarefas, privada, gid) {
      // REGRAS NOVAS (2026-11-26) — a coluna Nova existia e vivia zerada porque
      // o portal não usa o status 1. Agora NOVA = criada HOJE (fuso -03),
      // qualquer status do Bitrix. Cada tarefa cai em UMA coluna só.
      var defs = [
        { chave: 'nova', rotulo: 'Nova', tom: 'neutro', nota: 'criada hoje' },
        {
          chave: 'pendente',
          rotulo: 'Pendentes e atrasados',
          tom: 'vermelho',
          nota: 'status 2 com prazo vencido',
        },
        { chave: 'andamento', rotulo: 'Em andamento', tom: 'azul', nota: 'status 3, 4 ou 6' },
        {
          chave: 'no_prazo',
          rotulo: 'Pendentes no prazo ou sem prazo',
          tom: 'neutro',
          nota: 'status 2 com prazo futuro ou sem prazo',
        },
        {
          chave: 'concluida',
          rotulo: 'Concluída',
          tom: 'verde',
          nota: 'fechadas nos últimos 7 dias',
        },
      ]
      var cols = []
      for (var d = 0; d < defs.length; d++) {
        cols.push({
          chave: defs[d].chave,
          rotulo: defs[d].rotulo,
          tom: defs[d].tom,
          nota: defs[d].nota,
          total: 0,
          itens: [],
          restantes: 0,
        })
      }
      var cNova = cols[0]
      var cPend = cols[1]
      var cAnd = cols[2]
      var cPrazo = cols[3]
      var cConc = cols[4]
      var fora = 0
      for (var i = 0; i < tarefas.length; i++) {
        var t = tarefas[i]
        var col = null
        // 1) criada HOJE manda sobre o status
        if (t.cr !== null && diaLocal(t.cr) === hojeDia) col = cNova
        // 2) em andamento: status 3/4/6. O campo ultimo_comentario_em existe em
        //    bhc_tarefas mas está VAZIO em 100% da base (0 de 7.004 linhas: a
        //    coleta não traz comentário), então "teve interação no chat" ainda
        //    não é medível — fica pendência e a coluna usa o status.
        else if (t.st === 3 || t.st === 4 || t.st === 6) col = cAnd
        else if (t.st === 2) col = t.pz !== null && t.pz < agora ? cPend : cPrazo
        else {
          fora++
          continue
        }
        col.total++
        if (col.itens.length < TETO_COLUNA) {
          var titB = tituloDe(t, privada)
          col.itens.push({
            id: t.idb,
            titulo: titB,
            sem_descricao: titB === '',
            resp: t.rnome,
            criada: t.cr === null ? '' : rotuloDiaMs(t.cr),
            prazo: t.pz === null ? '' : rotuloDiaMs(t.pz),
            atraso_dias: atrasoDias(t, agora),
            fila_dias: t.idade,
          })
        } else col.restantes++
      }
      for (var c2 = 0; c2 < cols.length; c2++) {
        cols[c2].itens.sort(function (a, b) {
          var fa = a.fila_dias === null || a.fila_dias === undefined ? -1 : a.fila_dias
          var fb = b.fila_dias === null || b.fila_dias === undefined ? -1 : b.fila_dias
          if (fa !== fb) return fb - fa
          return a.id - b.id
        })
      }
      // CONCLUÍDA: sai do registro fechado, com descrição mascarada e data de
      // fechamento — antes a coluna mostrava só o ID.
      var fechados = fechadasDetalhe[String(gid)] || []
      for (var f = 0; f < fechados.length; f++) {
        cConc.total++
        if (cConc.itens.length < TETO_COLUNA) {
          cConc.itens.push({
            id: fechados[f].idb,
            titulo: fechados[f].titulo,
            sem_descricao: fechados[f].titulo === '',
            resp: fechados[f].rnome,
            fechado: fechados[f].fechada,
            atraso_dias: null,
            fila_dias: null,
          })
        } else cConc.restantes++
      }
      return { colunas: cols, outros_status: fora, total: tarefas.length }
    }

    function montarBarras(gid) {
      var fim = hojeDia
      var ini14 = fim - 13
      var hjB = new Date(fim * 86400000)
      var anoM = hjB.getUTCFullYear()
      var mesM = hjB.getUTCMonth()
      var iniMes = Math.floor(Date.UTC(anoM, mesM, 1) / 86400000)
      var nomesMes = [
        'janeiro',
        'fevereiro',
        'marco',
        'abril',
        'maio',
        'junho',
        'julho',
        'agosto',
        'setembro',
        'outubro',
        'novembro',
        'dezembro',
      ]
      var corte = Math.min(ini14, iniMes)
      var deIso = isoDe(corte * 86400000 - 86400000)
      var filtroG = ''
      if (gid === null) {
        var partesG = []
        for (var igB = 0; igB < grupos.length; igB++)
          partesG.push('projeto_group_id = ' + grupos[igB])
        filtroG = '(' + (partesG.length ? partesG.join(' || ') : 'projeto_group_id = -999999') + ')'
      } else {
        filtroG = 'projeto_group_id = ' + gid
      }
      var linhasB = []
      try {
        linhasB = ler(
          'bhc_tarefas',
          'removida != true && ' +
            filtroG +
            ' && (criada_em >= "' +
            deIso +
            '" || fechada_em >= "' +
            deIso +
            '")',
          ['criada_em', 'fechada_em'],
        )
      } catch (errB2) {
        $app.logger().warn('bhc tv: barras falharam', 'erro', String(errB2))
      }
      var criadasDia = {}
      var abertaDia = {}
      var fechaDia = {}
      for (var ibB = 0; ibB < linhasB.length; ibB++) {
        var crB = msDe(linhasB[ibB].criada_em)
        if (crB !== null) {
          var dCr = diaLocal(crB)
          criadasDia[String(dCr)] = (criadasDia[String(dCr)] || 0) + 1
          if (dCr >= iniMes) abertaDia[String(dCr)] = (abertaDia[String(dCr)] || 0) + 1
        }
        var feB = msDe(linhasB[ibB].fechada_em)
        if (feB !== null) {
          var dFe = diaLocal(feB)
          if (dFe >= iniMes) fechaDia[String(dFe)] = (fechaDia[String(dFe)] || 0) + 1
        }
      }
      var criadasB = []
      var somaCriadas = 0
      for (var id14 = ini14; id14 <= fim; id14++) {
        var vl14 = criadasDia[String(id14)] || 0
        somaCriadas += vl14
        criadasB.push({ dia: rotuloDiaMs(id14 * 86400000), total: vl14 })
      }
      var mesB = []
      var somaA = 0
      var somaF = 0
      for (var idM = iniMes; idM <= fim; idM++) {
        var taB = abertaDia[String(idM)] || 0
        var tfB = fechaDia[String(idM)] || 0
        somaA += taB
        somaF += tfB
        mesB.push({ dia: rotuloDiaMs(idM * 86400000), abertas: taB, fechadas: tfB })
      }
      return {
        criadas: criadasB,
        criadas_total: somaCriadas,
        mes: mesB,
        mes_rotulo: nomesMes[mesM] + ' de ' + anoM,
        mes_abertas: somaA,
        mes_fechadas: somaF,
        mes_dias: mesB.length,
        movimentadas: null,
        movimentadas_nota:
          'Movimentacao por dia: o Bitrix nao envia a data da ultima interacao — o campo esta vazio em todas as tarefas desta base. Sem esse dado o grafico seria uma linha reta no zero, que mente.',
      }
    }

    // ================== NOMES POR bitrix_id ==================
    // bhc_tarefas.responsavel_nome vem vazio em parte das linhas (medido
    // 26/11: 32 das 40 fechadas de novembro no 331). O nome por bitrix_id em
    // bhc_responsaveis resolve os DOIS lados com o MESMO nome, que e o que faz
    // "atribuido" e "resolvido" caírem na mesma linha da pessoa certa.
    // "Usuario 123" e placeholder do Bitrix, nao e nome: cai no balde
    // "Sem responsavel" em vez de virar gente na parede.
    var mapaNomes = null
    function nomesPorRid() {
      if (mapaNomes) return mapaNomes
      var m = {}
      try {
        var rs = ler('bhc_responsaveis', 'bitrix_id > 0', ['bitrix_id', 'nome'])
        for (var iN = 0; iN < rs.length; iN++) {
          var idN = String(n(rs[iN].bitrix_id))
          var nmN = String(rs[iN].nome || '').trim()
          if (!nmN) continue
          var atualN = m[idN] || ''
          var atualRuim = !atualN || /^(Usu[aá]rio)\s+\d+$/i.test(atualN)
          var novoBom = !/^(Usu[aá]rio)\s+\d+$/i.test(nmN)
          if (!atualN || (atualRuim && novoBom)) m[idN] = nmN
        }
      } catch (errNom) {
        $app.logger().warn('bhc tv: nomes por rid falharam', 'erro', String(errNom))
      }
      mapaNomes = m
      return m
    }
    function nomePessoa(rid, daTarefa) {
      var m = nomesPorRid()
      var nm = String(m[String(rid)] || daTarefa || '').trim()
      if (!nm || /^(Usu[aá]rio)\s+\d+$/i.test(nm)) return ''
      return nm
    }
    // "Dayvson Jose Rocha da Silva" -> "Dayvson Jose Rocha…": a partir de 3
    // palavras abrevia, mas o PRIMEIRO nome nunca sai — e por ele que a equipe
    // chama a pessoa na sala.
    function nomeCurto(nm) {
      var p = String(nm || '').split(/\s+/)
      var out = []
      for (var iC = 0; iC < p.length; iC++) if (p[iC]) out.push(p[iC])
      if (out.length <= 3) return out.join(' ')
      return out.slice(0, 3).join(' ') + '…'
    }

    // ================== TOTAL ATRIBUIDO x RESOLVIDO NO MES ==================
    // BRIEF C (tarefa da DONA, 26/11/2026). O card "Carga por pessoa" mostrava
    // so a fila. Fila sozinha nao diz se a pessoa ENTREGA: 120 abertas de quem
    // resolve 24 no mes e uma coisa, de quem resolve 0 e outra.
    //   atribuido = abertas hoje (a fila na mao)
    //   resolvido = fechadas no mes corrente (fechada_em, fuso -03)
    // Nenhum titulo de tarefa aqui: e contagem por pessoa (LGPD).
    function montarCargaMes(tarefas, gid) {
      var nomesMesC = [
        'janeiro',
        'fevereiro',
        'marco',
        'abril',
        'maio',
        'junho',
        'julho',
        'agosto',
        'setembro',
        'outubro',
        'novembro',
        'dezembro',
      ]
      var hjC = new Date(agora - 3 * 3600 * 1000)
      var anoC = hjC.getUTCFullYear()
      var mesC = hjC.getUTCMonth()
      // 00:00 do dia 1 no fuso -03 = 03:00 UTC
      var inicioMesMs = Date.UTC(anoC, mesC, 1) + 3 * 3600 * 1000
      var filtroGC = ''
      if (gid === null || gid === undefined) {
        var partesC = []
        for (var igC = 0; igC < grupos.length; igC++)
          partesC.push('projeto_group_id = ' + grupos[igC])
        filtroGC =
          '(' + (partesC.length ? partesC.join(' || ') : 'projeto_group_id = -999999') + ')'
      } else {
        filtroGC = 'projeto_group_id = ' + gid
      }

      var baldes = {}
      function balde(nome) {
        var ch = nome || 'Sem responsável'
        if (!baldes[ch]) baldes[ch] = { nome: ch, atribuido: 0, resolvido: 0 }
        return baldes[ch]
      }
      for (var iA = 0; iA < tarefas.length; iA++) {
        balde(nomePessoa(tarefas[iA].rid, tarefas[iA].rnome)).atribuido++
      }

      // Fechadas do mes: uma leitura paginada. Tarefa reaberta tem fechada_em
      // preenchido e aberta = true; ela NAO e resolvida (voltou para a fila),
      // entao o filtro exige aberta = false — senao o mesmo item contaria como
      // atribuido E resolvido.
      var fechadasMes = []
      var erroFechadas = null
      try {
        fechadasMes = ler(
          'bhc_tarefas',
          'aberta = false && removida != true && ' +
            filtroGC +
            ' && fechada_em >= "' +
            isoDe(inicioMesMs) +
            '"',
          ['responsavel_id', 'responsavel_nome'],
        )
      } catch (errFC) {
        erroFechadas = String(errFC)
        $app.logger().warn('bhc tv: fechadas do mes falharam', 'erro', erroFechadas)
      }
      for (var iF = 0; iF < fechadasMes.length; iF++) {
        balde(nomePessoa(fechadasMes[iF].responsavel_id, fechadasMes[iF].responsavel_nome))
          .resolvido++
      }

      var linhas = []
      var chavesB = Object.keys(baldes)
      for (var iB = 0; iB < chavesB.length; iB++) linhas.push(baldes[chavesB[iB]])
      for (var iB2 = 0; iB2 < linhas.length; iB2++)
        linhas[iB2].nome_curto = nomeCurto(linhas[iB2].nome)
      // ORDEM: ATRIBUIDO desc (pedido do Glaucio). Empate: quem mais resolve,
      // depois alfabetico — assim a parede nao troca de lugar sozinha.
      linhas.sort(function (a, b) {
        if (b.atribuido !== a.atribuido) return b.atribuido - a.atribuido
        if (b.resolvido !== a.resolvido) return b.resolvido - a.resolvido
        return a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : 0
      })

      var totalA = 0
      var totalR = 0
      for (var iT = 0; iT < linhas.length; iT++) {
        totalA += linhas[iT].atribuido
        totalR += linhas[iT].resolvido
      }
      var TETO_CARGA_MES = 7
      var topo = linhas.slice(0, TETO_CARGA_MES)
      var restantes = linhas.slice(TETO_CARGA_MES)
      var restoA = 0
      var restoR = 0
      for (var iR = 0; iR < restantes.length; iR++) {
        restoA += restantes[iR].atribuido
        restoR += restantes[iR].resolvido
      }
      return {
        pessoas: topo,
        pessoas_total: linhas.length,
        restantes: restantes.length,
        restantes_atribuido: restoA,
        restantes_resolvido: restoR,
        total_atribuido: totalA,
        total_resolvido: totalR,
        // Com gente fora da tela o total NAO e a soma das barras visiveis. A
        // tela precisa dizer isso com essas palavras, senao a parede mostra 151
        // embaixo de barras que somam 149.
        total_do_projeto: restantes.length > 0,
        mes_rotulo: nomesMesC[mesC] + ' de ' + anoC,
        erro: erroFechadas,
      }
    }

    function montarGrafico(tarefas, gid) {
      // sem título aqui de propósito: são contagens, e contagem não identifica
      // ninguém. É o único template que um painel sem tela_privada mostra sem
      // máscara nenhuma.
      var porStatus = {}
      var porResp = {}
      for (var i = 0; i < tarefas.length; i++) {
        var t = tarefas[i]
        var rot = t.sr || (t.st ? 'Status ' + t.st : 'Sem status')
        if (!porStatus[rot]) porStatus[rot] = 0
        porStatus[rot]++
        var chaveR = String(t.rid)
        if (!porResp[chaveR]) porResp[chaveR] = { nome: t.rnome || '', total: 0, vencidas: 0 }
        // O NOME VEM DE QUALQUER TAREFA, NAO DA PRIMEIRA (bug 26/11: a primeira
        // tarefa do responsavel costuma chegar sem responsavel_nome, e o card
        // inteiro virava "Sem responsavel" mesmo com 118 tarefas do Dayvson).
        if (t.rnome && !porResp[chaveR].nome) porResp[chaveR].nome = t.rnome
        porResp[chaveR].total++
        if (t.pz !== null && t.pz < agora) porResp[chaveR].vencidas++
      }
      var status = []
      var chavesS = Object.keys(porStatus)
      for (var s = 0; s < chavesS.length; s++)
        status.push({ rotulo: chavesS[s], total: porStatus[chavesS[s]] })
      status.sort(function (a, b) {
        return b.total - a.total
      })
      var resp = []
      var chavesR = Object.keys(porResp)
      for (var r = 0; r < chavesR.length; r++) {
        resp.push({
          nome: nomePessoa(chavesR[r], porResp[chavesR[r]].nome),
          total: porResp[chavesR[r]].total,
          vencidas: porResp[chavesR[r]].vencidas,
        })
      }
      resp.sort(function (a, b) {
        return b.total - a.total
      })
      for (var r4 = 0; r4 < resp.length; r4++)
        resp[r4].pct = tarefas.length > 0 ? pc(resp[r4].total, tarefas.length) : null
      // A CONTA FECHA: com teto de 7 barras, o resto vai no rodapé COM o número
      // de tarefas, senão a soma das barras não dá o total do card.
      var restantesT = 0
      for (var rr = TETO_CARGA_GRAFICO; rr < resp.length; rr++) restantesT += resp[rr].total
      return {
        status: status,
        responsaveis: resp.slice(0, TETO_CARGA_GRAFICO),
        responsaveis_restantes: Math.max(0, resp.length - TETO_CARGA_GRAFICO),
        responsaveis_restantes_tarefas: restantesT,
        total: tarefas.length,
        barras: montarBarras(gid),
        // BRIEF C: ATRIBUIDO x RESOLVIDO NO MES (substitui "Carga por pessoa")
        carga_mes: montarCargaMes(tarefas, gid),
      }
    }

    // LISTA EM FILAS (26/11): TODAS as abertas em ATRASADOS / PROXIMOS A VENCER
    // (7 dias) / NO PRAZO. As sem prazo nao tem lugar honesto em nenhuma das
    // tres, entao ganham a 4a coluna em vez de sumirem — "toda aberta aparece"
    // e o requisito mais forte da tarefa.
    function montarLista(tarefas, privada) {
      var atrasados = []
      var proximos = []
      var noPrazo = []
      var semPrazo = []
      for (var iL = 0; iL < tarefas.length; iL++) {
        var tL = tarefas[iL]
        if (tL.pz === null) semPrazo.push(tL)
        else if (tL.pz < agora) atrasados.push(tL)
        else if (diaLocal(tL.pz) - hojeDia <= 7) proximos.push(tL)
        else noPrazo.push(tL)
      }
      function porPrazoL(a, b) {
        if (a.pz === b.pz) return a.idb - b.idb
        return a.pz - b.pz
      }
      function porIdadeL(a, b) {
        var caL = a.cr === null ? 9e15 : a.cr
        var cbL = b.cr === null ? 9e15 : b.cr
        if (caL !== cbL) return caL - cbL
        return a.idb - b.idb
      }
      atrasados.sort(porPrazoL)
      proximos.sort(porPrazoL)
      noPrazo.sort(porPrazoL)
      semPrazo.sort(porIdadeL)
      function linhaL(t) {
        return {
          id: t.idb,
          titulo: tituloDe(t, privada),
          resp: t.rnome || 'Sem responsável',
          criada: t.cr === null ? '' : rotuloDiaMs(t.cr),
          fila_dias: t.idade,
          prazo: t.pz === null ? '' : rotuloDiaMs(t.pz),
          atraso_dias: atrasoDias(t, agora),
        }
      }
      function montaL(arr) {
        var outL = []
        for (var kL = 0; kL < arr.length && kL < TETO_LISTA; kL++) outL.push(linhaL(arr[kL]))
        return outL
      }
      var todas = atrasados.concat(proximos, noPrazo, semPrazo)
      return {
        colunas: [
          {
            chave: 'atrasados',
            rotulo: 'Atrasados',
            total: atrasados.length,
            itens: montaL(atrasados),
          },
          {
            chave: 'proximos',
            rotulo: 'Proximos a vencer',
            total: proximos.length,
            itens: montaL(proximos),
            nota: 'ate 7 dias',
          },
          {
            chave: 'no_prazo',
            rotulo: 'No prazo',
            total: noPrazo.length,
            itens: montaL(noPrazo),
          },
          {
            chave: 'sem_prazo',
            rotulo: 'Sem prazo',
            total: semPrazo.length,
            itens: montaL(semPrazo),
          },
        ],
        itens: montaL(todas),
        total: tarefas.length,
        restantes: Math.max(0, todas.length - TETO_LISTA),
      }
    }

    // ---- monta o recorte de cada grupo e o geral ----
    conjunto = {
      assinatura: assinatura,
      gerado_em: isoDe(agora),
      grupos: {},
      geral: null,
      fechadas7: fechadas7,
    }
    conjunto.geral = recorteDe(geral, null)
    for (var ig4 = 0; ig4 < grupos.length; ig4++) {
      var gx = grupos[ig4]
      var bloco = porGrupo[String(gx)]
      var rec = recorteDe(bloco.acc, gx)
      var marcados = mapaTemplates[String(gx)]
      for (var im2 = 0; im2 < marcados.length; im2++) {
        var tpl = marcados[im2]
        if (tpl === 'resumo') continue
        if (tpl === 'gantt') rec.gantt = montarGantt(bloco.tarefas, telaPrivada)
        else if (tpl === 'kanban_prazo')
          rec.kanban_prazo = montarKanbanPrazo(bloco.tarefas, telaPrivada)
        else if (tpl === 'kanban_basico')
          rec.kanban_basico = montarKanbanBasico(bloco.tarefas, telaPrivada, gx)
        else if (tpl === 'grafico') rec.grafico = montarGrafico(bloco.tarefas, gx)
        else if (tpl === 'lista_escada') rec.lista_escada = montarLista(bloco.tarefas, telaPrivada)
      }
      conjunto.grupos[String(gx)] = rec
    }

    // grava o cache (falhar aqui não invalida a resposta)
    try {
      var colCache = $app.findCollectionByNameOrId('bhc_tv_cache')
      var regCache = null
      try {
        var achR = $app.findRecordsByFilter(
          'bhc_tv_cache',
          'painel_id = "' +
            String(painelId).replace(/"/g, '') +
            '" && slide = "' +
            cacheSlide +
            '"',
          '',
          1,
          0,
        )
        if (achR.length) regCache = achR[0]
      } catch (errFR) {}
      if (!regCache) {
        regCache = new Record(colCache)
        regCache.set('painel_id', painelId)
        regCache.set('slide', cacheSlide)
      }
      regCache.set('corpo', JSON.stringify(conjunto))
      regCache.set('gerado_em', isoDe(agora))
      $app.save(regCache)
    } catch (errG) {
      $app.logger().warn('bhc tv: cache não gravado', 'erro', String(errG))
    }
  }

  // ================== 8) recorte do slide pedido ==================
  var recorte = null
  if (pedido === 'geral') recorte = conjunto.geral
  else recorte = conjunto.grupos[String(pedidoGid)]
  if (!recorte) {
    // grupo marcado que não entrou na agregação: responde zero honesto
    recorte = {
      numeros: {
        abertas: 0,
        vencidas: 0,
        sem_prazo: 0,
        acima90: 0,
        em_dia: 0,
        aderencia: null,
        base_aderencia: 0,
      },
      aging: [
        { faixa: '0-30', rotulo: '0 a 30 dias', total: 0, tom: 'neutro' },
        { faixa: '31-90', rotulo: '31 a 90 dias', total: 0, tom: 'neutro' },
        { faixa: '>90', rotulo: 'mais de 90 dias', total: 0, tom: 'neutro' },
      ],
      aging_sem_idade: 0,
      carga: [],
      carga_restante: 0,
      concentracao_pct: null,
      serie: [],
      risco: [],
      fechadas_30d: 0,
    }
  }
  // o template pedido pode não ter sido montado (cache de versão anterior):
  // responde 500 honesto em vez de um slide vazio sem explicação
  var payloadTemplate = null
  if (pedidoTemplate !== 'resumo') {
    payloadTemplate = recorte[pedidoTemplate] || null
    if (!payloadTemplate) {
      return e.json(503, {
        ok: false,
        motivo: 'cache',
        mensagem: 'Este slide ainda não foi montado. A TV tenta de novo em instantes.',
      })
    }
  }

  // "vazio" = não existe tarefa nenhuma na base. Recorte com 0 é outra coisa:
  // a coleta rodou e aquele recorte está limpo. Na dúvida (contagem falhou) a
  // resposta é NÃO vazio: dizer "banco vazio" com dado dentro é pior que
  // mostrar zero.
  // $app.countRecords NÃO é confiável neste runtime (devolve 0 ou lança, e o
  // catch esconde): a contagem é feita lendo 1 registro.
  var baseVazia = false
  try {
    baseVazia = $app.findRecordsByFilter('bhc_tarefas', 'removida != true', 'id', 1, 0).length === 0
  } catch (errV) {
    baseVazia = false
  }

  var projetos = []
  for (var ipr = 0; ipr < grupos.length; ipr++) {
    projetos.push({
      group_id: grupos[ipr],
      nome: nomeDo(grupos[ipr]),
      templates: mapaTemplates[String(grupos[ipr])],
    })
  }

  meta.slide = pedido
  meta.slide_nome = alvoSlide ? alvoSlide.nome : nomeDo(pedidoGid)
  meta.slide_tipo = pedido === 'geral' ? 'geral' : 'projeto'
  meta.slide_gid = pedido === 'geral' ? null : pedidoGid
  meta.template = pedido === 'geral' ? 'resumo' : pedidoTemplate
  meta.template_nome = TEMPLATES[meta.template] ? TEMPLATES[meta.template].nome : ''
  meta.grupos = grupos
  meta.projetos = projetos
  meta.numeros = recorte.numeros
  meta.aging = recorte.aging
  meta.aging_sem_idade = recorte.aging_sem_idade
  meta.carga = recorte.carga
  meta.carga_restante = recorte.carga_restante
  meta.carga_restante_tarefas = recorte.carga_restante_tarefas || 0
  meta.concentracao_pct = recorte.concentracao_pct
  meta.serie = recorte.serie
  meta.risco = recorte.risco
  meta.vazio = baseVazia
  meta.total_recorte = recorte.numeros.abertas
  meta.fechadas_30d = recorte.fechadas_30d
  meta.fechadas_7d =
    conjunto.fechadas7 && conjunto.fechadas7[String(pedidoGid)]
      ? conjunto.fechadas7[String(pedidoGid)]
      : 0
  if (payloadTemplate) {
    if (meta.template === 'gantt') meta.gantt = payloadTemplate
    else if (meta.template === 'kanban_prazo') meta.kanban = payloadTemplate
    else if (meta.template === 'kanban_basico') meta.kanban = payloadTemplate
    else if (meta.template === 'grafico') meta.grafico = payloadTemplate
    else if (meta.template === 'lista_escada') meta.lista = payloadTemplate
  }
  return e.json(200, meta)
})
