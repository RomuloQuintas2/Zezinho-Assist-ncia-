import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { supabase, q, rpc } from '../lib/supabase'
import { useToast } from '../lib/contexto'
import { mascaraCpf, soDigitos, telefone } from '../lib/formato'
import { Botao, Campo, Entrada, Modal, Selecao, AreaTexto } from './ui'

const CLIENTE_VAZIO = { nome: '', cpf: '', email: '', logradouro: '', numero: '', bairro: '', cidade: 'Garanhuns', uf: 'PE' }

/**
 * RF05/RF06: cadastro e edição de cliente com vários telefones.
 * Salva pela função salvar_cliente(), que grava cliente + cliente_telefone
 * na mesma transação e barra CPF repetido.
 */
export function ModalCliente({ aberto, cliente, onFechar, onSalvo }) {
  const toast = useToast()
  const [f, setF] = useState(CLIENTE_VAZIO)
  const [tels, setTels] = useState([''])
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!aberto) return
    setF(cliente ? { ...CLIENTE_VAZIO, ...cliente, cpf: mascaraCpf(cliente.cpf) } : CLIENTE_VAZIO)
    const lista = cliente?.cliente_telefone?.map((t) => telefone(t.telefone)) || []
    setTels(lista.length ? lista : [''])
  }, [aberto, cliente])

  const set = (c) => (e) => setF({ ...f, [c]: e.target.value })

  async function salvar(e) {
    e.preventDefault()
    if (soDigitos(f.cpf).length !== 11) return toast.erro('O CPF precisa ter 11 números.')
    setSalvando(true)
    try {
      const id = await rpc('salvar_cliente', {
        p_id_cliente: cliente?.id_cliente ?? null,
        p_nome: f.nome, p_cpf: f.cpf, p_email: f.email, p_logradouro: f.logradouro, p_numero: f.numero,
        p_bairro: f.bairro, p_cidade: f.cidade, p_uf: f.uf,
        p_telefones: tels.map(soDigitos).filter(Boolean),
      })
      toast.sucesso(cliente ? 'Cliente atualizado.' : 'Cliente cadastrado.')
      onSalvo?.(id)
      onFechar()
    } catch (err) { toast.erro(err) } finally { setSalvando(false) }
  }

  return (
    <Modal aberto={aberto} onFechar={onFechar} titulo={cliente ? 'Editar cliente' : 'Novo cliente'} largo
      rodape={<>
        <Botao variante="secundario" onClick={onFechar}>Cancelar</Botao>
        <Botao type="submit" form="form-cliente" carregando={salvando}>Salvar cliente</Botao>
      </>}>
      <form id="form-cliente" onSubmit={salvar} className="grid gap-4 sm:grid-cols-6">
        <Campo rotulo="Nome completo *" className="sm:col-span-4">{(id) => <Entrada id={id} required value={f.nome} onChange={set('nome')} />}</Campo>
        <Campo rotulo="CPF *" className="sm:col-span-2" dica="Não pode repetir">{(id) => <Entrada id={id} required inputMode="numeric" value={f.cpf} onChange={(e) => setF({ ...f, cpf: mascaraCpf(e.target.value) })} placeholder="000.000.000-00" />}</Campo>
        <Campo rotulo="E-mail" className="sm:col-span-6">{(id) => <Entrada id={id} type="email" value={f.email || ''} onChange={set('email')} />}</Campo>

        <fieldset className="grid gap-4 rounded-2xl border border-borda p-4 sm:col-span-6 sm:grid-cols-6">
          <legend className="px-1 text-sm font-bold">Endereço <span className="font-normal text-texto-2">(atributo composto, uma coluna para cada parte)</span></legend>
          <Campo rotulo="Logradouro" className="sm:col-span-4">{(id) => <Entrada id={id} value={f.logradouro || ''} onChange={set('logradouro')} />}</Campo>
          <Campo rotulo="Número" className="sm:col-span-2">{(id) => <Entrada id={id} value={f.numero || ''} onChange={set('numero')} />}</Campo>
          <Campo rotulo="Bairro" className="sm:col-span-3">{(id) => <Entrada id={id} value={f.bairro || ''} onChange={set('bairro')} />}</Campo>
          <Campo rotulo="Cidade" className="sm:col-span-2">{(id) => <Entrada id={id} value={f.cidade || ''} onChange={set('cidade')} />}</Campo>
          <Campo rotulo="UF" className="sm:col-span-1">{(id) => <Entrada id={id} maxLength={2} value={f.uf || ''} onChange={(e) => setF({ ...f, uf: e.target.value.toUpperCase() })} />}</Campo>
        </fieldset>

        <fieldset className="rounded-2xl border border-borda p-4 sm:col-span-6">
          <legend className="px-1 text-sm font-bold">Telefones <span className="font-normal text-texto-2">(atributo multivalorado, tabela cliente_telefone)</span></legend>
          <div className="space-y-2">
            {tels.map((t, i) => (
              <div key={i} className="flex gap-2">
                <Entrada aria-label={`Telefone ${i + 1}`} inputMode="tel" value={t} placeholder="(87) 99999-0000"
                  onChange={(e) => setTels(tels.map((x, j) => (j === i ? e.target.value : x)))} />
                <Botao type="button" variante="fantasma" aria-label="Remover telefone" icone={Trash2}
                  onClick={() => setTels(tels.length > 1 ? tels.filter((_, j) => j !== i) : [''])} />
              </div>
            ))}
          </div>
          <Botao type="button" variante="fantasma" tamanho="sm" icone={Plus} className="mt-2" onClick={() => setTels([...tels, ''])}>Adicionar telefone</Botao>
        </fieldset>
      </form>
    </Modal>
  )
}

/** RF07: cadastro e edição de aparelho de um cliente (INSERT/UPDATE direto em aparelho, liberado pelo RLS). */
export function ModalAparelho({ aberto, idCliente, aparelho, onFechar, onSalvo }) {
  const toast = useToast()
  const [modelos, setModelos] = useState([])
  const [f, setF] = useState({ id_modelo: '', numero_serie: '', cor: '', observacoes: '' })
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!aberto) return
    setF(aparelho ? { id_modelo: aparelho.id_modelo, numero_serie: aparelho.numero_serie || '', cor: aparelho.cor || '', observacoes: aparelho.observacoes || '' }
      : { id_modelo: '', numero_serie: '', cor: '', observacoes: '' })
    q(supabase.from('modelo').select('id_modelo, nome, marca(nome), categoria(nome)').order('nome'))
      .then((l) => setModelos(l.sort((a, b) => (a.categoria.nome + a.marca.nome + a.nome).localeCompare(b.categoria.nome + b.marca.nome + b.nome))))
      .catch(toast.erro)
  }, [aberto, aparelho, toast])

  const porCategoria = modelos.reduce((acc, m) => { (acc[m.categoria.nome] ||= []).push(m); return acc }, {})
  const set = (c) => (e) => setF({ ...f, [c]: e.target.value })

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    const dados = {
      id_modelo: Number(f.id_modelo), numero_serie: f.numero_serie.trim() || null,
      cor: f.cor.trim() || null, observacoes: f.observacoes.trim() || null,
    }
    try {
      let salvo
      if (aparelho) {
        salvo = await q(supabase.from('aparelho').update(dados).eq('id_aparelho', aparelho.id_aparelho).select().single())
      } else {
        salvo = await q(supabase.from('aparelho').insert({ ...dados, id_cliente: idCliente }).select().single())
      }
      toast.sucesso(aparelho ? 'Aparelho atualizado.' : 'Aparelho cadastrado.')
      onSalvo?.(salvo)
      onFechar()
    } catch (err) { toast.erro(err) } finally { setSalvando(false) }
  }

  return (
    <Modal aberto={aberto} onFechar={onFechar} titulo={aparelho ? 'Editar aparelho' : 'Novo aparelho'}
      rodape={<>
        <Botao variante="secundario" onClick={onFechar}>Cancelar</Botao>
        <Botao type="submit" form="form-aparelho" carregando={salvando}>Salvar aparelho</Botao>
      </>}>
      <form id="form-aparelho" onSubmit={salvar} className="grid gap-4">
        <Campo rotulo="Modelo *" dica="Não achou? Cadastre em Estoque e catálogo > Aparelhos.">{(id) => (
          <Selecao id={id} required value={f.id_modelo} onChange={set('id_modelo')}>
            <option value="">Escolha o modelo</option>
            {Object.entries(porCategoria).map(([cat, ms]) => (
              <optgroup key={cat} label={cat}>
                {ms.map((m) => <option key={m.id_modelo} value={m.id_modelo}>{m.marca.nome} {m.nome}</option>)}
              </optgroup>
            ))}
          </Selecao>)}
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Nº de série / IMEI">{(id) => <Entrada id={id} value={f.numero_serie} onChange={set('numero_serie')} maxLength={40} />}</Campo>
          <Campo rotulo="Cor">{(id) => <Entrada id={id} value={f.cor} onChange={set('cor')} maxLength={30} />}</Campo>
        </div>
        <Campo rotulo="Observações" dica="Estado em que o aparelho chegou">{(id) => <AreaTexto id={id} value={f.observacoes} onChange={set('observacoes')} maxLength={255} />}</Campo>
      </form>
    </Modal>
  )
}
