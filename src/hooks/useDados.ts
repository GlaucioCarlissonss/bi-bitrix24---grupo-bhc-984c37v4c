/* Carrega a foto do banco uma vez por tela e guarda o momento da leitura.
   Também sabe pedir uma sincronização nova ao N8N — e só relê depois que ela
   terminou, para não mostrar número velho como se fosse novo. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { carregarDados, Dados, estadoDoCanal, sincronizarPeloN8n, Canal } from '@/lib/bi'

export function useDados() {
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [lidoEm, setLidoEm] = useState<Date | null>(null)
  const [sincronizando, setSincronizando] = useState(false)
  const [ultimaSync, setUltimaSync] = useState<string | null>(null)
  const [canal, setCanal] = useState<Canal | null>(null)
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
  }
}
