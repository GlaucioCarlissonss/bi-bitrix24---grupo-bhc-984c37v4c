// Nucleo compartilhado do BI BHC.
//
// REGRA QUE NASCEU DE UM DEFEITO MEDIDO (24/11/2026):
// o retrato do dia (bhc_snapshots) NUNCA e calculado sobre o lote que acabou de
// chegar. Um evento do Bitrix traz UMA tarefa; agregar o lote fazia o painel
// gravar "1 aberta, 0 fechada" como se fosse o dia inteiro, e como o snapshot e
// sobrescrito por (data, projeto) o numero bom do dia era perdido.
// Agora o snapshot e sempre recalculado a partir da tabela bhc_tarefas inteira.
// Assim qualquer origem (carga completa, evento de uma tarefa, correcao manual)
// produz o mesmo numero, e numero igual e a unica coisa que da confianca.

function msDe(v) {
  if (v === null || v === undefined || v === '') return null
  var s = String(v)
  // PocketBase devolve "2026-11-24 12:00:00.000Z": Date do JS nao aceita o espaco
  var t = new Date(s.replace(' ', 'T')).getTime()
  if (isNaN(t)) t = new Date(s).getTime()
  return isNaN(t) ? null : t
}

function diaLocal(ms) {
  // America/Sao_Paulo = UTC-3 fixo (sem horario de verao desde 2019)
  return Math.floor((ms - 3 * 3600 * 1000) / 86400000)
}

function sqlDat(ms) {
  if (ms === null || ms === undefined) return ''
  return new Date(ms).toISOString().replace('T', ' ')
}

function mediana(nums) {
  if (!nums.length) return null
  var a = nums.slice(0).sort(function (x, y) {
    return x - y
  })
  var m = Math.floor(a.length / 2)
  return a.length % 2 === 1 ? a[m] : (a[m - 1] + a[m]) / 2
}

function pct(parte, total) {
  return total ? Math.round((parte / total) * 1000) / 10 : 0
}

// Le a tabela inteira e devolve cada tarefa ja normalizada.
function lerTarefas(app) {
  var regs = []
  var pagina = 0
  var passo = 500
  for (;;) {
    var lote = app.findRecordsByFilter('bhc_tarefas', '', 'id', passo, pagina * passo)
    if (!lote.length) break
    for (var i = 0; i < lote.length; i++) regs.push(lote[i])
    if (lote.length < passo) break
    pagina++
    if (pagina > 40) break
  }
  var hoje = diaLocal(Date.now())
  var saida = []
  for (var j = 0; j < regs.length; j++) {
    var r = regs[j]
    var removida = r.getBool('removida') === true
    var st = r.getInt('status')
    var pz = msDe(r.getString('prazo'))
    var cr = msDe(r.getString('criada_em'))
    var fe = msDe(r.getString('fechada_em'))
    var at = msDe(r.getString('atividade_em'))
    var uc = msDe(r.getString('ultimo_comentario_em'))
    var aberta = st !== 5 && !removida
    var aging = cr !== null ? hoje - diaLocal(cr) : 0
    var faixa = ''
    if (aberta) {
      if (pz === null) faixa = 'sem_prazo'
      else if (aging <= 30) faixa = '0-30'
      else if (aging <= 90) faixa = '31-90'
      else faixa = '>90'
    }
    var ref = uc !== null ? uc : at
    saida.push({
      gid: r.getInt('projeto_group_id'),
      status: st,
      prazo: pz,
      criada: cr,
      fechada: fe,
      respId: r.getInt('responsavel_id'),
      respNome: r.getString('responsavel_nome'),
      temDescricao: r.getBool('tem_descricao'),
      aberta: aberta,
      removida: removida,
      reaberta: fe !== null && aberta,
      aderente: fe !== null && pz !== null && fe <= pz,
      aging: aging,
      faixa: faixa,
      parada: aberta && ref !== null ? Math.floor((Date.now() - ref) / 86400000) : 0,
    })
  }
  return saida
}

// Recalcula e grava o retrato do dia de cada projeto + o consolidado (gid 0).
// Retorna quantos snapshots gravou.
function recomputarSnapshots(app, nomesProjeto) {
  var agora = Date.now()
  var todas = lerTarefas(app)

  var gids = {}
  for (var i = 0; i < todas.length; i++) gids[String(todas[i].gid)] = true
  var lista = Object.keys(gids)

  // hora 12:00 local do dia — chave estavel, imune a fuso
  var diaSem = sqlDat(diaLocal(agora) * 86400000 + 3 * 3600 * 1000 + 12 * 3600 * 1000)

  var sqlSnap =
    'INSERT INTO bhc_snapshots (id, data, projeto_group_id, projeto_nome, abertas, wip, criadas_semana, fechadas_semana, throughput, backlog_delta, lead_time_mediano, aderencia_pct, aging_0_30, aging_31_90, aging_90_mais, sem_prazo, sem_descricao_pct, concentracao_pct, maior_responsavel, paradas_30d, reabertas, created, updated) ' +
    'VALUES ({:id}, {:data}, {:gid}, {:nome}, {:abertas}, {:wip}, {:cs}, {:fs}, {:th}, {:bd}, {:lead}, {:ader}, {:a30}, {:a90}, {:a900}, {:sp}, {:sd}, {:co}, {:maior}, {:par}, {:reab}, {:agora}, {:agora}) ' +
    'ON CONFLICT(data, projeto_group_id) DO UPDATE SET abertas = excluded.abertas, wip = excluded.wip, criadas_semana = excluded.criadas_semana, fechadas_semana = excluded.fechadas_semana, throughput = excluded.throughput, backlog_delta = excluded.backlog_delta, lead_time_mediano = excluded.lead_time_mediano, aderencia_pct = excluded.aderencia_pct, aging_0_30 = excluded.aging_0_30, aging_31_90 = excluded.aging_31_90, aging_90_mais = excluded.aging_90_mais, sem_prazo = excluded.sem_prazo, sem_descricao_pct = excluded.sem_descricao_pct, concentracao_pct = excluded.concentracao_pct, maior_responsavel = excluded.maior_responsavel, paradas_30d = excluded.paradas_30d, reabertas = excluded.reabertas, updated = excluded.updated'

  function gravar(gid, nome) {
    var abertas = 0,
      wip = 0,
      a30 = 0,
      a90 = 0,
      a900 = 0,
      sp = 0,
      semDesc = 0
    var cs = 0,
      fs = 0,
      paradas = 0,
      reab = 0
    var leads = []
    var ader = 0,
      cPrazo = 0
    var porResp = {}
    for (var w = 0; w < todas.length; w++) {
      var s = todas[w]
      if (gid !== 0 && s.gid !== gid) continue
      if (s.removida) continue
      if (s.aberta) {
        abertas++
        if (s.status === 2 || s.status === 3 || s.status === 4) wip++
        if (s.reaberta) reab++
        if (s.faixa === 'sem_prazo') sp++
        else if (s.faixa === '0-30') a30++
        else if (s.faixa === '31-90') a90++
        else a900++
        if (!s.temDescricao) semDesc++
        if (s.parada > 30) paradas++
        porResp[String(s.respId)] = (porResp[String(s.respId)] || 0) + 1
      } else if (s.fechada !== null) {
        if (s.criada !== null && s.fechada >= s.criada)
          leads.push((s.fechada - s.criada) / 86400000)
        if (s.prazo !== null) {
          cPrazo++
          if (s.aderente) ader++
        }
      }
      if (s.criada !== null && agora - s.criada <= 7 * 86400000) cs++
      if (s.fechada !== null && agora - s.fechada <= 7 * 86400000) fs++
    }
    var ks = Object.keys(porResp)
    var mQtd = 0
    var mId = null
    for (var kk = 0; kk < ks.length; kk++) {
      if (porResp[ks[kk]] > mQtd) {
        mQtd = porResp[ks[kk]]
        mId = ks[kk]
      }
    }
    var mNome = ''
    if (mId !== null) {
      for (var n = 0; n < todas.length; n++) {
        if (String(todas[n].respId) === String(mId) && todas[n].respNome) {
          mNome = todas[n].respNome
          break
        }
      }
      if (!mNome) mNome = 'Usuário ' + mId
    }
    var lead = mediana(leads)
    app
      .db()
      .newQuery(sqlSnap)
      .bind({
        id: $security.randomString(15),
        data: diaSem,
        gid: gid,
        nome: nome,
        abertas: abertas,
        wip: wip,
        cs: cs,
        fs: fs,
        th: fs,
        bd: cs - fs,
        lead: lead === null ? 0 : Math.round(lead * 10) / 10,
        ader: pct(ader, cPrazo),
        a30: a30,
        a90: a90,
        a900: a900,
        sp: sp,
        sd: pct(semDesc, abertas),
        co: pct(mQtd, abertas),
        maior: mNome,
        par: paradas,
        reab: reab,
        agora: sqlDat(agora),
      })
      .execute()
  }

  for (var g = 0; g < lista.length; g++) {
    gravar(parseInt(lista[g], 10), nomesProjeto[lista[g]] || '')
  }
  gravar(0, 'Consolidado')
  return lista.length + 1
}

module.exports = {
  msDe: msDe,
  diaLocal: diaLocal,
  sqlDat: sqlDat,
  mediana: mediana,
  pct: pct,
  lerTarefas: lerTarefas,
  recomputarSnapshots: recomputarSnapshots,
}
