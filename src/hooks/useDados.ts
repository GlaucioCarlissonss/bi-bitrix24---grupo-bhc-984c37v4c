/* Carrega a foto do banco uma vez por tela e guarda o momento da leitura.
   Também sabe pedir uma sincronização nova ao N8N — e só relê depois que ela
   terminou, para não mostrar número velho como se fosse novo.

   AO VIVO — por que a inscrição é em bhc_sync_log e não em bhc_tarefas:
   a ingestão grava as tarefas com SQL cru (INSERT ... ON CONFLICT), e escrita
   por SQL cru NÃO emite evento de realtime do PocketBase. Já o registro da
   coleta em bhc_sync_log é gravado por $app.save, que emite. Então o log é o
   sinal confiável de "chegou dado novo". A inscrição em bhc_tarefas fica
   ligada também: se a coleta passar a gravar por API no futuro, ela pega. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { carregarDados, Dados, estadoDoCanal, sincronizarPeloN8n, Canal } from '@/lib/bi'
import { useRealtime } from '@/hooks/use-realtime'

export function useDados() {
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [lidoEm, setLidoEm] = useState<Date | null>(null)
  const [sincronizando, setSincronizando] = useState(false)
  const [ultimaSync, setUltimaSync] = useState<string | null>(null)
  const [canal, setCanal] = useState<Canal | null>(null)
  const [aoVivo, setAoVivo] = useState(false)
  /* Incrementa a cada evento de realtime. Serve de gatilho para a leitura
     agrupada: durante uma ingestão chegam muitos eventos e não faz sentido
     reler a base a cada um. */
  const [sinalAoVivo, setSinalAoVivo] = useState(0)
  const vivo = useRef(true)

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
    }
  }, [])

  const recarregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const d = await carregarDados()
      if (!vivo.current) return
      setDados(d)
      setLidoEm(new Date())
    } catch (err: any) {
      if (!vivo.current) return
      setErro(err?.message || 'Não foi possível ler os dados do painel.')
    } finally {
      if (vivo.current) setCarregando(false)
    }
  }, [])

  /* Leitura silenciosa: usada pela atualização ao vivo, para não trocar a tela
     por um esqueleto a cada evento. Se falhar, mantém o dado anterior — mas
     registra o erro, para a tela não fingir que está ao vivo. */
  const relerSilencioso = useCallback(async () => {
    try {
      const d = await carregarDados()
      if (!vivo.current) return
      setDados(d)
      setLidoEm(new Date())
      setErro(null)
    } catch (err: any) {
      if (!vivo.current) return
      setErro(err?.message || 'Não foi possível ler os dados do painel.')
    }
  }, [])

  const contarEvento = useCallback(() => setSinalAoVivo((n) => n + 1), [])
  const marcarConectado = useCallback((ok: boolean) => {
    if (vivo.current) setAoVivo(ok)
  }, [])

  useRealtime('bhc_sync_log', contarEvento, true, marcarConectado)
  useRealtime('bhc_tarefas', contarEvento, true)

  /* Agrupa os eventos: espera 700 ms de silêncio antes de reler, para uma
     ingestão de centenas de linhas virar uma leitura só. */
  useEffect(() => {
    if (!sinalAoVivo) return
    const t = window.setTimeout(() => {
      relerSilencioso()
    }, 700)
    return () => window.clearTimeout(t)
  }, [sinalAoVivo, relerSilencioso])

  /* Sincronizar = pedir ao N8N que leia o Bitrix agora.
     Não chama o assistente e não usa credencial no navegador. */
  const sincronizar = useCallback(async () => {
    setSincronizando(true)
    setErro(null)
    setUltimaSync(null)
    try {
      const r = await sincronizarPeloN8n()
      if (!vivo.current) return
      setUltimaSync(r.mensagem || 'Sincronização concluída.')
      // 202 = o N8N aceitou e ainda está rodando: espera o efeito aparecer
      if (r.tarefas === 0) {
        await new Promise((res) => setTimeout(res, 6000))
      }
      await recarregar()
    } catch (err: any) {
      if (vivo.current) setErro(err?.message || 'A sincronização não completou.')
    } finally {
      if (vivo.current) setSincronizando(false)
    }
  }, [recarregar])

  const conferirCanal = useCallback(async () => {
    const c = await estadoDoCanal()
    if (vivo.current) setCanal(c)
    return c
  }, [])

  useEffect(() => {
    recarregar()
    conferirCanal()
  }, [recarregar, conferirCanal])

  return {
    dados,
    erro,
    carregando,
    lidoEm,
    recarregar,
    sincronizar,
    sincronizando,
    ultimaSync,
    canal,
    conferirCanal,
    aoVivo,
  }
}
