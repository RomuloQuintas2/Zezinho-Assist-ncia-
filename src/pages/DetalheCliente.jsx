import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Trash2, Plus, Smartphone, Wrench, MessageCircle } from 'lucide-react'
import { supabase, q, rpc } from '../lib/supabase'
import { useDados, useToast } from '../lib/contexto'
import { cpf, telefone, moeda, data, linkWhatsapp } from '../lib/formato'
import {
  Botao, Cartao, Cabecalho, Info, TituloSecao, StatusBadge, Carregando, ErroCarga, Vazio, Modal, Tabela,
} from '../components/ui'
import { ModalCliente, ModalAparelho } from '../components/Formularios'

/** RF06/RF07/RF08: ficha do cliente com aparelhos e histórico de OS. */
export default function DetalheCliente() {
  const { id } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const [modal, setModal] = useState(null) // 'cliente' | 'aparelho' | {aparelho} | {excluir}
  const [excluindo, setExcluindo] = useState(false)

  const r = useDados(async () => {
    const [cliente, aparelhos, ordens] = await Promise.all([
      q(supabase.from('cliente').select('*, cliente_telefone(telefone)').eq('id_cliente', id).maybeSingle()),
      q(supabase.from('aparelho').select('*, modelo(nome, marca(nome), categoria(nome))').eq('id_cliente', id).order('id_aparelho')),
      q(supabase.from('vw_os_painel').select('id_os, data_entrada, status, aparelho, valor_total, saldo').eq('id_cliente', id).order('id_os', { ascending: false })),
    ])
    return { cliente, aparelhos, ordens }
  }, [id])

  if (r.carregando && !r.dados) return <Carregando />
  if (r.erro) return <ErroCarga erro={r.erro} tentar={r.recarregar} />
  const { cliente, aparelhos, ordens } = r.dados
  if (!cliente) return <Vazio titulo="Cliente não encontrado" />

  const tel = cliente.cliente_telefone[0]?.telefone
  const endereco = [cliente.logradouro && `${cliente.logradouro}, ${cliente.numero || 's/n'}`, cliente.bairro, cliente.cidade && `${cliente.cidade}/${cliente.uf || ''}`].filter(Boolean).join(' · ')

  async function excluir() {
    setExcluindo(true)
    try {
      if (modal.excluir === 'cliente') {
        await rpc('excluir_registro', { p_tabela: 'cliente', p_id: cliente.id_cliente })
        toast.sucesso('Cliente excluído.')
        nav('/clientes', { replace: true })
      } else {
        await rpc('excluir_registro', { p_tabela: 'aparelho', p_id: modal.excluir.id_aparelho })
        toast.sucesso('Aparelho excluído.')
        setModal(null); r.recarregar()
      }
    } catch (e) { toast.erro(e); setModal(null) } finally { setExcluindo(false) }
  }

  return (
    <>
      <Cabecalho titulo={cliente.nome} subtitulo={`Cliente desde ${data(cliente.data_cadastro)}`}
        voltar={<Link to="/clientes" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-texto-2 hover:text-marca"><ArrowLeft className="size-4" /> Clientes</Link>}
        acoes={<>
          {tel && <Botao href={linkWhatsapp(tel, `Olá, ${cliente.nome.split(' ')[0]}! Aqui é da Zezinho Assistência.`)} variante="secundario" icone={MessageCircle}>WhatsApp</Botao>}
          <Botao variante="secundario" icone={Pencil} onClick={() => setModal('cliente')}>Editar</Botao>
          <Botao variante="perigo" icone={Trash2} onClick={() => setModal({ excluir: 'cliente' })}>Excluir</Botao>
        </>} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao className="p-5">
          <TituloSecao>Dados</TituloSecao>
          <dl className="grid gap-3">
            <Info rotulo="CPF">{cpf(cliente.cpf)}</Info>
            <Info rotulo="E-mail">{cliente.email}</Info>
            <Info rotulo="Telefones">{cliente.cliente_telefone.map((t) => telefone(t.telefone)).join(', ')}</Info>
            <Info rotulo="Endereço">{endereco}</Info>
          </dl>
        </Cartao>

        <Cartao className="p-5 lg:col-span-2">
          <TituloSecao acao={<Botao tamanho="sm" icone={Plus} onClick={() => setModal('aparelho')}>Aparelho</Botao>}>Aparelhos ({aparelhos.length})</TituloSecao>
          {!aparelhos.length ? <p className="py-4 text-sm text-texto-2">Nenhum aparelho cadastrado.</p> : (
            <ul className="divide-y divide-borda">
              {aparelhos.map((a) => (
                <li key={a.id_aparelho} className="flex items-center gap-3 py-2.5">
                  <Smartphone className="size-5 shrink-0 text-marca" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{a.modelo.marca.nome} {a.modelo.nome}</p>
                    <p className="truncate text-xs text-texto-2">{a.modelo.categoria.nome}{a.cor && ` · ${a.cor}`}{a.numero_serie && ` · série ${a.numero_serie}`}{a.observacoes && ` · ${a.observacoes}`}</p>
                  </div>
                  <Botao variante="fantasma" tamanho="sm" icone={Pencil} aria-label="Editar aparelho" onClick={() => setModal({ aparelho: a })} />
                  <Botao variante="fantasma" tamanho="sm" icone={Trash2} aria-label="Excluir aparelho" onClick={() => setModal({ excluir: a })} />
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>

      <Cartao className="mt-4 overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-5">
          <TituloSecao>Histórico de OS ({ordens.length})</TituloSecao>
          <Botao para="/ordens/nova" tamanho="sm" variante="secundario" icone={Wrench}>Nova OS</Botao>
        </div>
        <Tabela linhas={ordens} chave={(o) => o.id_os} onLinha={(o) => nav(`/ordens/${o.id_os}`)}
          vazio={<p className="px-5 pb-5 text-sm text-texto-2">Nenhuma OS para este cliente.</p>}
          colunas={[
            { titulo: 'Nº', render: (o) => <b className="text-marca">#{o.id_os}</b> },
            { titulo: 'Entrada', render: (o) => data(o.data_entrada) },
            { titulo: 'Aparelho', classe: 'hidden sm:table-cell', campo: 'aparelho' },
            { titulo: 'Status', render: (o) => <StatusBadge status={o.status} /> },
            { titulo: 'Total', direita: true, render: (o) => moeda(o.valor_total) },
          ]} />
      </Cartao>

      <ModalCliente aberto={modal === 'cliente'} cliente={cliente} onFechar={() => setModal(null)} onSalvo={r.recarregar} />
      <ModalAparelho aberto={modal === 'aparelho' || !!modal?.aparelho} idCliente={cliente.id_cliente} aparelho={modal?.aparelho}
        onFechar={() => setModal(null)} onSalvo={r.recarregar} />
      <Modal aberto={!!modal?.excluir} onFechar={() => setModal(null)} titulo="Confirmar exclusão"
        rodape={<><Botao variante="secundario" onClick={() => setModal(null)}>Voltar</Botao><Botao variante="perigo" carregando={excluindo} onClick={excluir}>Excluir</Botao></>}>
        <p className="text-sm">
          {modal?.excluir === 'cliente' ? `Excluir ${cliente.nome}?` : 'Excluir este aparelho?'} Se houver OS ou aparelhos ligados, a chave estrangeira (FK) impede e nada é apagado.
        </p>
      </Modal>
    </>
  )
}
