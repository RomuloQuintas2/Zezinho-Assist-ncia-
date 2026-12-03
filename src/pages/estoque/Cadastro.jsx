import { useState } from 'react'
import { Plus, Pencil, Trash2, Search } from 'lucide-react'
import { supabase, q, rpc } from '../../lib/supabase'
import { useDados, useToast } from '../../lib/contexto'
import { Botao, Cartao, Campo, Entrada, Selecao, Tabela, Modal, Carregando, ErroCarga, TituloSecao } from '../../components/ui'

/**
 * Cadastro genérico (CRUD) de uma tabela simples.
 * INSERT/UPDATE vão direto para a tabela (o RLS libera só as tabelas de cadastro).
 * DELETE passa pela função excluir_registro(), que devolve mensagem amigável quando a FK impede.
 *
 * campos: [{ nome, rotulo, tipo: 'text'|'number'|'select', opcoes: [{valor, rotulo}], obrigatorio, so_criar, dica, ... }]
 */
export default function Cadastro({ titulo, tabela, chave, select = '*', ordem, campos, colunas, extra, filtro, acoesLinha, compacto }) {
  const toast = useToast()
  const [edicao, setEdicao] = useState(null) // null | {} (novo) | registro
  const [excluir, setExcluir] = useState(null)
  const [f, setF] = useState({})
  const [salvando, setSalvando] = useState(false)
  const [busca, setBusca] = useState('')
  const r = useDados(() => q(supabase.from(tabela).select(select).order(ordem || chave)), [tabela])

  function abrir(reg) {
    const ini = {}
    campos.forEach((c) => { ini[c.nome] = reg?.[c.nome] ?? c.padrao ?? '' })
    setF(ini)
    setEdicao(reg || {})
  }

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    const novo = !edicao[chave]
    const dados = {}
    campos.forEach((c) => {
      if (!novo && c.so_criar) return
      let v = f[c.nome]
      if (typeof v === 'string') v = v.trim()
      if (c.limpar) v = c.limpar(v)
      if (v === '') v = null
      if (v != null && (c.tipo === 'number' || c.tipo === 'select') && c.numerico !== false) v = Number(v)
      dados[c.nome] = v
    })
    try {
      if (novo) await q(supabase.from(tabela).insert(dados))
      else await q(supabase.from(tabela).update(dados).eq(chave, edicao[chave]))
      toast.sucesso(novo ? 'Cadastrado.' : 'Alterações salvas.')
      setEdicao(null)
      r.recarregar()
    } catch (err) { toast.erro(err) } finally { setSalvando(false) }
  }

  async function confirmarExclusao() {
    setSalvando(true)
    try {
      await rpc('excluir_registro', { p_tabela: tabela, p_id: excluir[chave] })
      toast.sucesso('Excluído.')
      r.recarregar()
    } catch (err) { toast.erro(err) } finally { setSalvando(false); setExcluir(null) }
  }

  const termo = busca.trim().toLowerCase()
  const linhas = (r.dados || []).filter((l) => (!filtro || filtro(l)) && (!termo || JSON.stringify(l).toLowerCase().includes(termo)))

  const colunasAcoes = [...colunas, {
    titulo: ' ', direita: true, classe: 'w-px whitespace-nowrap', render: (l) => (
      <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
        {acoesLinha?.(l, r.recarregar)}
        <Botao variante="fantasma" tamanho="sm" icone={Pencil} aria-label="Editar" onClick={() => abrir(l)} />
        <Botao variante="fantasma" tamanho="sm" icone={Trash2} aria-label="Excluir" onClick={() => setExcluir(l)} />
      </span>
    ),
  }]

  return (
    <Cartao className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <TituloSecao>{titulo}</TituloSecao>
        {!compacto && (
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-3 size-4 text-texto-2" />
            <Entrada aria-label={`Buscar em ${titulo}`} value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-9" placeholder="Buscar" />
          </div>
        )}
        <Botao tamanho="sm" icone={Plus} className={compacto ? 'ml-auto' : ''} onClick={() => abrir(null)}>Novo</Botao>
      </div>
      {extra}
      {r.carregando && !r.dados ? <Carregando /> : r.erro ? <div className="p-4"><ErroCarga erro={r.erro} tentar={r.recarregar} /></div> : (
        <Tabela linhas={linhas} chave={(l) => l[chave]} colunas={colunasAcoes}
          vazio={<p className="px-4 pb-5 text-sm text-texto-2">Nada cadastrado{termo && ' com esse filtro'}.</p>}
          />
      )}

      <Modal aberto={!!edicao} onFechar={() => setEdicao(null)} titulo={edicao?.[chave] ? `Editar ${titulo.toLowerCase()}` : `Novo cadastro: ${titulo.toLowerCase()}`}
        rodape={<><Botao variante="secundario" onClick={() => setEdicao(null)}>Cancelar</Botao><Botao type="submit" form={`form-${tabela}`} carregando={salvando}>Salvar</Botao></>}>
        <form id={`form-${tabela}`} onSubmit={salvar} className="grid gap-4 sm:grid-cols-2">
          {campos.filter((c) => !(edicao?.[chave] && c.so_criar)).map((c) => (
            <Campo key={c.nome} rotulo={`${c.rotulo}${c.obrigatorio ? ' *' : ''}`} dica={c.dica} className={c.largo ? 'sm:col-span-2' : ''}>{(id) => (
              c.tipo === 'select' ? (
                <Selecao id={id} required={c.obrigatorio} value={f[c.nome] ?? ''} onChange={(e) => setF({ ...f, [c.nome]: e.target.value })}>
                  <option value="">{c.obrigatorio ? 'Escolha' : 'Nenhum'}</option>
                  {(typeof c.opcoes === 'function' ? c.opcoes() : c.opcoes || []).map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
                </Selecao>
              ) : (
                <Entrada id={id} type={c.tipo || 'text'} required={c.obrigatorio} min={c.min} step={c.step} maxLength={c.max}
                  value={f[c.nome] ?? ''} onChange={(e) => setF({ ...f, [c.nome]: c.mascara ? c.mascara(e.target.value) : e.target.value })} placeholder={c.placeholder} />
              ))}
            </Campo>
          ))}
        </form>
      </Modal>

      <Modal aberto={!!excluir} onFechar={() => setExcluir(null)} titulo="Confirmar exclusão"
        rodape={<><Botao variante="secundario" onClick={() => setExcluir(null)}>Voltar</Botao><Botao variante="perigo" carregando={salvando} onClick={confirmarExclusao}>Excluir</Botao></>}>
        <p className="text-sm">Excluir este registro? Se ele estiver em uso por outra tabela (FK), o banco impede e nada é apagado.</p>
      </Modal>
    </Cartao>
  )
}
