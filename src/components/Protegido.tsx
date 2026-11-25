import type { ReactNode } from 'react'
import pb from '@/lib/pocketbase/client'
import Login from '@/pages/Login'

/** Só renderiza o conteúdo com sessão válida. Sem login, mostra a tela de entrada. */
export default function Protegido({ children }: { children: ReactNode }) {
  const logado = pb.authStore.isValid && !!pb.authStore.record
  if (!logado) return <Login />
  return <>{children}</>
}
