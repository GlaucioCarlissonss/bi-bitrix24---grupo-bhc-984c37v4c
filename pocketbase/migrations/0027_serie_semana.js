// MIGRAÇÃO — COLEÇÃO DA SÉRIE SEMANAL (26/11/2026, DONA)
//
// O card de backlog da TV precisa de 3 meses de histórico. O dado está nas
// próprias tarefas (`criada_em` / `fechada_em`), não na tabela de snapshots
// (que nasceu em 24/11 e tem 3 dias).
//
// POR QUE UMA COLEÇÃO E NÃO CONSULTA NA HORA:
//   - LEITURA por SQL cru neste runtime dá panic do Go, não capturável por
//     try/catch (medido de novo hoje: GET /backend/v1/bhc-serie = 500 em 5 ms,
//     sem log de hook). ESCRITA por SQL cru funciona e é usada na ingestão.
//   - Então: um job (rota /backend/v1/bhc-serie-refresh) agrega por SQL,
//     APAGA e REGRAVA as linhas aqui; a TV e a tela leem esta coleção pela API
//     normal do PocketBase, que é paginada e segura.
//
// Leitura liberada para qualquer um (são números agregados, sem título e sem
// nome de paciente — LGPD ok). Escrita: ninguém pela API; só a rota de refresh.
migrate(
  (app) => {
    const serie = new Collection({
      name: 'bhc_serie_semana',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        // 0 = todos os projetos somados; senão o GROUP_ID do Bitrix
        { name: 'grupo', type: 'number', onlyInt: true },
        // rótulo que vai para a parede: 'dd/mm' do primeiro dia da semana
        { name: 'semana', type: 'text', required: true },
        // chave ordenável: 'AAAA-SS' (ano + semana do ano)
        { name: 'chave', type: 'text', required: true },
        { name: 'criadas', type: 'number', onlyInt: true },
        { name: 'fechadas', type: 'number', onlyInt: true },
        { name: 'media_criadas', type: 'number' },
        { name: 'media_fechadas', type: 'number' },
        { name: 'total_projeto', type: 'number', onlyInt: true },
        { name: 'gerado_em', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX `idx_bhc_serie_grupo_chave` ON `bhc_serie_semana` (`grupo`, `chave`)',
      ],
    })
    app.save(serie)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('bhc_serie_semana'))
    } catch (e) {}
  },
)
