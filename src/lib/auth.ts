/* Sessão do painel: o dado é interno, então tudo fica atrás de login.
   Quem acompanha cria o próprio acesso na tela de entrada (perfil só de leitura). */
import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'

export type Usuario = { id: string; email: string; name?: string }

export function usuarioAtual(): Usuario | null {
  if (!pb.authStore.isValid) return null
  const r: any = pb.authStore.record
  if (!r) return null
  return { id: r.id, email: r.email || '', name: r.name || '' }
}

export function useSessao() {
  const [usuario, setUsuario] = useState<Usuario | null>(() => usuarioAtual())
  useEffect(() => {
    const cancelar = pb.authStore.onChange(() => setUsuario(usuarioAtual()))
    // token vencido ou apagado no servidor: confere uma vez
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

export async function criarAcesso(email: string, senha: string) {
  await pb.collection('users').create({
    email: email.trim(),
    password: senha,
    passwordConfirm: senha,
    name: email.split('@')[0],
  })
  await pb.collection('users').authWithPassword(email.trim(), senha)
}

export function sair() {
  pb.authStore.clear()
}

export function mensagemDeErro(err: any): string {
  const r = err?.response || {}
  const dados = r.data || {}
  if (dados.email?.message) return 'E-mail inválido ou já cadastrado.'
  if (dados.password?.message) return 'A senha precisa ter pelo menos 8 caracteres.'
  if (r.code === 400) return 'Não foi possível concluir: confira os dados.'
  if (r.status === 400) return 'E-mail ou senha não conferem.'
  if (r.status === 0 || err?.status === 0) return 'Sem conexão com o servidor do painel.'
  return r.message || err?.message || 'Não foi possível agora. Tente de novo.'
}
