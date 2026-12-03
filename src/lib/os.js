import { supabase, q, rpc } from './supabase'

/* ------------------------------------------------------------------ */
/* Carga de todos os dados de uma OS (detalhe e comprovante)          */
/* ------------------------------------------------------------------ */
export async function carregarOS(id) {
  const [painel, os, servicos, pecas, historico, pagamentos] = await Promise.all([
    q(supabase.from('vw_os_painel').select('*').eq('id_os', id).maybeSingle()),
    q(supabase.from('ordem_servico').select('acessorios, diagnostico').eq('id_os', id).maybeSingle()),
    q(supabase.from('os_servico').select('id_servico, quantidade, valor_cobrado, servico(descricao)').eq('id_os', id)),
    q(supabase.from('os_peca').select('id_peca, quantidade, valor_unitario, peca(nome)').eq('id_os', id)),
    q(supabase.from('historico_status').select('id_historico, status, data_hora, observacao, funcionario(nome)').eq('id_os', id).order('data_hora').order('id_historico')),
    q(supabase.from('pagamento').select('*').eq('id_os', id).order('data_pagamento')),
  ])
  if (!painel) return null
  const [telefones, transicoes] = await Promise.all([
    q(supabase.from('cliente_telefone').select('telefone').eq('id_cliente', painel.id_cliente)),
    rpc('transicoes_validas', { p_status: painel.status }),
  ])
  return { ...painel, ...os, servicos, pecas, historico, pagamentos, telefones: telefones.map((t) => t.telefone), transicoes: transicoes || [] }
}

