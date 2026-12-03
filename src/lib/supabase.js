import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !chave) {
  // Mensagem clara para quem clonar o projeto e esquecer o .env
  console.error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env (veja .env.example).')
}

// Só a chave pública (anon). Sem login: auth não guarda sessão.
export const supabase = createClient(url, chave, {
  auth: { persistSession: false, autoRefreshToken: false },
})

/** Traduz erros do PostgreSQL/PostgREST para mensagens amigáveis. */
export function mensagemErro(erro) {
  if (!erro) return 'Erro desconhecido.'
  const msg = erro.message || String(erro)
  switch (erro.code) {
    case '23505': return 'Já existe um registro com esse valor (campo único repetido).'
    case '23503': return 'Esse registro está ligado a outros e não pode ser alterado assim.'
    case '23514': return 'Valor inválido: uma regra (CHECK) do banco recusou o dado.'
    case '42501': return 'Operação não permitida para o app (permissão negada pelo banco).'
    case 'PGRST116': return 'Registro não encontrado.'
    default: break
  }
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Sem conexão com o banco. Verifique a internet.'
  const limpa = msg.replace(/^SALDO_DEVEDOR:\s*/, '')
  return limpa.charAt(0).toUpperCase() + limpa.slice(1)
}

/** Executa uma consulta do supabase-js e lança erro amigável. */
export async function q(promessa) {
  const { data, error } = await promessa
  if (error) {
    const e = new Error(mensagemErro(error))
    e.codigo = error.code
    e.original = error.message
    throw e
  }
  return data
}

/** Chama uma função RPC (PL/pgSQL) e lança erro amigável. */
export function rpc(nome, params) {
  return q(supabase.rpc(nome, params))
}
