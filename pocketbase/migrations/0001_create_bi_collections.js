migrate(
  (app) => {
    // ---------- projetos monitorados ----------
    const projetos = new Collection({
      name: 'bhc_projetos',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'group_id', type: 'number', required: true, onlyInt: true },
        { name: 'nome', type: 'text', required: true },
        { name: 'ativo', type: 'bool' },
        { name: 'tarefas_total', type: 'number', onlyInt: true },
        { name: 'abertas', type: 'number', onlyInt: true },
        { name: 'ultima_sync', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX `idx_bhc_projetos_group` ON `bhc_projetos` (`group_id`)'],
    })
    app.save(projetos)

    // ---------- tarefas (retrato atual do Bitrix) ----------
    const tarefas = new Collection({
      name: 'bhc_tarefas',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'id_bitrix', type: 'number', required: true, onlyInt: true },
        { name: 'projeto_group_id', type: 'number', onlyInt: true },
        { name: 'projeto_nome', type: 'text' },
        { name: 'titulo', type: 'text' },
        { name: 'status', type: 'number', onlyInt: true },
        { name: 'status_rotulo', type: 'text' },
        { name: 'prazo', type: 'date' },
        { name: 'criada_em', type: 'date' },
        { name: 'fechada_em', type: 'date' },
        { name: 'atividade_em', type: 'date' },
        { name: 'responsavel_id', type: 'number', onlyInt: true },
        { name: 'responsavel_nome', type: 'text' },
        { name: 'tem_descricao', type: 'bool' },
        { name: 'comentarios_total', type: 'number', onlyInt: true },
        { name: 'ultimo_comentario_em', type: 'date' },
        { name: 'comentarios_verificados_em', type: 'date' },
        { name: 'aging_dias', type: 'number', onlyInt: true },
        {
          name: 'faixa_aging',
          type: 'select',
          values: ['0-30', '31-90', '>90', 'sem_prazo'],
          maxSelect: 1,
        },
        { name: 'aberta', type: 'bool' },
        { name: 'ja_fechou', type: 'bool' },
        { name: 'reaberta', type: 'bool' },
        { name: 'aderente_prazo', type: 'bool' },
        { name: 'dias_parada', type: 'number', onlyInt: true },
        { name: 'snapshot_em', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX `idx_bhc_tarefas_bitrix` ON `bhc_tarefas` (`id_bitrix`)',
        'CREATE INDEX `idx_bhc_tarefas_projeto` ON `bhc_tarefas` (`projeto_group_id`)',
        'CREATE INDEX `idx_bhc_tarefas_resp` ON `bhc_tarefas` (`responsavel_id`)',
        'CREATE INDEX `idx_bhc_tarefas_aberta` ON `bhc_tarefas` (`aberta`)',
      ],
    })
    app.save(tarefas)

    // ---------- série histórica diária ----------
    const snapshots = new Collection({
      name: 'bhc_snapshots',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'data', type: 'date', required: true },
        { name: 'projeto_group_id', type: 'number', onlyInt: true },
        { name: 'projeto_nome', type: 'text' },
        { name: 'abertas', type: 'number', onlyInt: true },
        { name: 'wip', type: 'number', onlyInt: true },
        { name: 'criadas_semana', type: 'number', onlyInt: true },
        { name: 'fechadas_semana', type: 'number', onlyInt: true },
        { name: 'throughput', type: 'number', onlyInt: true },
        { name: 'backlog_delta', type: 'number', onlyInt: true },
        { name: 'lead_time_mediano', type: 'number' },
        { name: 'aderencia_pct', type: 'number' },
        { name: 'aging_0_30', type: 'number', onlyInt: true },
        { name: 'aging_31_90', type: 'number', onlyInt: true },
        { name: 'aging_90_mais', type: 'number', onlyInt: true },
        { name: 'sem_prazo', type: 'number', onlyInt: true },
        { name: 'sem_descricao_pct', type: 'number' },
        { name: 'concentracao_pct', type: 'number' },
        { name: 'maior_responsavel', type: 'text' },
        { name: 'paradas_30d', type: 'number', onlyInt: true },
        { name: 'reabertas', type: 'number', onlyInt: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX `idx_bhc_snap_unico` ON `bhc_snapshots` (`data`, `projeto_group_id`)',
      ],
    })
    app.save(snapshots)

    // ---------- carga por responsável (retrato atual) ----------
    const responsaveis = new Collection({
      name: 'bhc_responsaveis',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'bitrix_id', type: 'number', required: true, onlyInt: true },
        { name: 'nome', type: 'text' },
        { name: 'projeto_group_id', type: 'number', onlyInt: true },
        { name: 'abertas', type: 'number', onlyInt: true },
        { name: 'vencidas', type: 'number', onlyInt: true },
        { name: 'fechadas_30d', type: 'number', onlyInt: true },
        { name: 'total', type: 'number', onlyInt: true },
        { name: 'idade_mediana_abertas', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX `idx_bhc_resp_unico` ON `bhc_responsaveis` (`bitrix_id`, `projeto_group_id`)',
      ],
    })
    app.save(responsaveis)

    // ---------- log de sincronização ----------
    const log = new Collection({
      name: 'bhc_sync_log',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'iniciado_em', type: 'date' },
        { name: 'terminado_em', type: 'date' },
        { name: 'status', type: 'select', values: ['ok', 'parcial', 'erro'], maxSelect: 1 },
        { name: 'mensagem', type: 'text' },
        { name: 'tarefas_lidas', type: 'number', onlyInt: true },
        { name: 'projetos', type: 'number', onlyInt: true },
        { name: 'duracao_seg', type: 'number', onlyInt: true },
        { name: 'gatilho', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX `idx_bhc_log_inicio` ON `bhc_sync_log` (`iniciado_em`)'],
    })
    app.save(log)
  },
  (app) => {
    const nomes = [
      'bhc_sync_log',
      'bhc_responsaveis',
      'bhc_snapshots',
      'bhc_tarefas',
      'bhc_projetos',
    ]
    for (let i = 0; i < nomes.length; i++) {
      try {
        app.delete(app.findCollectionByNameOrId(nomes[i]))
      } catch (err) {}
    }
  },
)
