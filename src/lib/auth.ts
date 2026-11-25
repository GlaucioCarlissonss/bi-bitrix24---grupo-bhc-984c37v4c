/* Sessão do painel. O conteúdo traz título de tarefa que pode conter nome de paciente,
   então nenhuma tela abre sem sessão — e o cadastro é fechado: só o administrador cria acesso. */
import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'

export type Usuario = { id: string; email: string; nome: string; admin: boolean }

export function usuarioAtual(): Usuario | null {
  if (!pb.authStore.isValid) return null
  const r: any = pb.authStore.record
  if (!r) return null
  return { id: r.id, email: r.email || '', nome: r.name || '', admin: !!r.admin }
}

export function useSessao() {
  const [usuario, setUsuario] = useState<Usuario | null>(() => usuarioAtual())
  useEffect(() => {
    const cancelar = pb.authStore.onChange(() => setUsuario(usuarioAtual()))
    if (pb.authStore.isValid) {
      pb.collection('users')
        .authRefresh()
        .catch(() => pb.authStore.clear())
    }
    return () => cancelar()
  }, [])
  return usuario
}

export async function entrar(email: string, senha: string) {
  await pb.collection('users').authWithPassword(email.trim(), senha)
}

/* Primeiro acesso: só funciona enquanto a instância não tem nenhuma conta.
   Serve para o dono do painel criar o próprio acesso sem senha em código. */
export async function primeiroAcesso(email: string, senha: string) {
  const r = await pb.send('/backend/v1/bhc-primeiro-acesso', {
    method: 'POST',
    body: { email: email.trim(), senha },
  })
  if (!r?.ok) throw new Error(r?.mensagem || 'Não foi possível criar o primeiro acesso.')
  await pb.collection('users').authWithPassword(email.trim(), senha)
}

export async function criarConta(email: string, senha: string, admin: boolean) {
  const r = await pb.send('/backend/v1/bhc-acesso', {
    method: 'POST',
    body: { email: email.trim(), senha, admin },
  })
  if (!r?.ok) throw new Error(r?.mensagem || 'Não foi possível criar a conta.')
  return r
}

export async function contas() {
  const r = await pb.send('/backend/v1/bhc-acessos', { method: 'GET' })
  return (r?.contas || []) as { id: string; email: string; nome: string; admin: boolean }[]
}

export function sair() {
  pb.authStore.clear()
}

export function mensagemDeErro(err: any): string {
  const r = err?.response || {}
  const dados = r.data || {}
  if (dados.email?.message) return 'E-mail inválido ou já usado por outra conta.'
  if (dados.password?.message) return 'A senha precisa ter pelo menos 8 caracteres.'
  if (r.status === 400) return 'E-mail ou senha não conferem.'
  if (r.status === 403) return 'Somente o administrador pode fazer isso.'
  if (r.status === 0 || err?.status === 0) return 'Sem conexão com o servidor do painel.'
  return r.mensagem || r.message || err?.message || 'Não foi possível agora. Tente de novo.'
}
