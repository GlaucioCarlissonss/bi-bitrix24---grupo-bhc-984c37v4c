// PAINEIS DE TV — cada painel tem seus projetos e a SUA chave de leitura.
//
// POR QUE UMA COLECAO NOVA E NAO UM CAMPO EM bhc_config: ate 25/11/2026 existia
// UMA chave no servidor (BHC_TV_TOKEN) e UMA lista de projetos, que vinha de
// bhc_projetos inteira. Quando a empresa quis uma TV na diretoria e outra na
// operacao, com recortes diferentes, isso passou a ser impossivel: trocar a
// chave derrubava todas as paredes de uma vez. Agora a chave e por painel, e
// revogar um nao toca nos outros.
//
// A chave NAO e a mesma do servidor: sai aleatoria por painel, gravada aqui.
// Como as regras de escrita da colecao sao nulas (nem a conta admin grava por
// PATCH), quem grava e a rota /backend/v1/bhc-paineis, que valida e registra.
// A LEITURA tambem e so de administrador: o token e a chave da parede, e um
// gestor logado nao tem por que ver o link de todas as TVs.
//
// O PAINEL DA PAREDE NASCE AQUI com a chave que ja esta colada na televisao
// (BHC_TV_TOKEN) e os dois projetos que ela mostra hoje (331 e 367): publicar
// esta migracao NAO pode apagar a tela da parede. Painel novo nasce com esses
// dois; os demais sao escolhidos por checkbox na tela /paineis.
//
// CACHE DA TV: bhc_tv_cache guarda a resposta agregada de cada painel por 30 s.
// Nao e otimizacao gratuita: a base passou de 983 para ~13.450 tarefas e a TV
// pergunta a cada 30 s; sem cache, dez televisores viram dez agregacoes da base
// inteira no mesmo segundo. A tabela e escrita so por SQL cru dentro da rota
// (nenhuma rule de escrita), e a chave (painel_id, slide) e unica.
migrate(
  (app) => {
    // ---------- paineis ----------
    const paineis = new Collection({
      name: 'bhc_paineis',
      type: 'base',
      listRule: '@request.auth.admin = true',
      viewRule: '@request.auth.admin = true',
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'slug', type: 'text' },
        // JSON em texto: [331,367]. Selecao por checkbox, ordem livre.
        { name: 'grupos', type: 'text' },
        { name: 'token', type: 'text' },
        { name: 'tv_segundos_slide', type: 'number', onlyInt: true },
        { name: 'tv_blocos', type: 'text' },
        { name: 'ativo', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX `idx_bhc_paineis_token` ON `bhc_paineis` (`token`)',
        'CREATE UNIQUE INDEX `idx_bhc_paineis_slug` ON `bhc_paineis` (`slug`)',
      ],
    })
    app.save(paineis)

    // ---------- cache por painel e slide ----------
    const cache = new Collection({
      name: 'bhc_tv_cache',
      type: 'base',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'painel_id', type: 'text', required: true },
        { name: 'slide', type: 'text', required: true },
        { name: 'corpo', type: 'text' },
        { name: 'gerado_em', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX `idx_bhc_tv_cache_chave` ON `bhc_tv_cache` (`painel_id`, `slide`)',
      ],
    })
    app.save(cache)

    // ---------- indice da agregacao ----------
    // A TV agrega por projeto e por "aberta": sem o indice composto, cada slide
    // faz varredura completa da tabela.
    try {
      const tar = app.findCollectionByNameOrId('bhc_tarefas')
      const nome = 'idx_bhc_tarefas_grupo_aberta'
      let tem = false
      for (let i = 0; i < tar.indexes.length; i++) {
        if (tar.indexes[i].indexOf(nome) >= 0) tem = true
      }
      if (!tem) {
        tar.indexes.push(
          'CREATE INDEX `' + nome + '` ON `bhc_tarefas` (`projeto_group_id`, `aberta`)',
        )
        app.save(tar)
      }
    } catch (e) {
      app.logger().warn('0017: indice da agregacao', 'erro', String(e))
    }

    // ---------- painel da parede ----------
    // A chave antiga continua valendo: e ela que esta escrita no endereco da
    // televisao ligada hoje. Se o segredo ainda nao existir (producao), gera
    // uma chave nova — e a tela mostra o endereco atualizado para copiar.
    try {
      let token = ''
      try {
        token = String($secrets.get('BHC_TV_TOKEN') || '').trim()
      } catch (es) {
        token = ''
      }
      if (!token) token = $security.randomString(40)

      let segundos = 20
      let blocos = '{"numeros":true,"aging":true,"carga":true,"serie":true,"risco":true}'
      try {
        const cf = app.findRecordsByFilter('bhc_config', '', '', 1, 0)
        if (cf.length) {
          const sg = cf[0].getInt('tv_segundos_slide')
          if (sg >= 10) segundos = sg
          const bl = cf[0].getString('tv_blocos')
          if (bl) blocos = bl
        }
      } catch (ec) {}

      const existe = app.findRecordsByFilter('bhc_paineis', '', '', 1, 0)
      if (!existe.length) {
        const p = new Record(paineis)
        p.set('nome', 'Painel da parede')
        p.set('slug', 'parede')
        p.set('grupos', '[331,367]')
        p.set('token', token)
        p.set('tv_segundos_slide', segundos)
        p.set('tv_blocos', blocos)
        p.set('ativo', true)
        app.save(p)
      }
    } catch (ep) {
      app.logger().warn('0017: painel inicial', 'erro', String(ep))
    }
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('bhc_tv_cache'))
    } catch (e1) {}
    try {
      app.delete(app.findCollectionByNameOrId('bhc_paineis'))
    } catch (e2) {}
    try {
      const tar = app.findCollectionByNameOrId('bhc_tarefas')
      tar.indexes = tar.indexes.filter(function (i) {
        return i.indexOf('idx_bhc_tarefas_grupo_aberta') < 0
      })
      app.save(tar)
    } catch (e3) {}
  },
)
