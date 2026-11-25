/* Carrega a foto do banco uma vez por tela e guarda o momento da leitura. */
import { useCallback, useEffect, useState } from 'react'
import { carregarDados, Dados } from '@/lib/bi'

export function useDados() {
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [lidoEm, setLidoEm] = useState<Date | null>(null)

  const recarregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const d = await carregarDados()
      setDados(d)
      setLidoEm(new Date())
    } catch (err: any) {
      setErro(err?.message || 'Não foi possível ler os dados do painel.')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  return { dados, erro, carregando, lidoEm, recarregar }
}
