import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Search, Users } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useDados } from '../lib/contexto'
import { cpf, telefone, soDigitos } from '../lib/formato'
import { Botao, Cartao, Cabecalho, Entrada, Tabela, Carregando, ErroCarga, Vazio } from '../components/ui'
import { ModalCliente } from '../components/Formularios'

/** RF06: lista e busca de clientes. */
export default function Clientes() {
  const nav = useNavigate()
  const [busca, setBusca] = useState('')
  const [novo, setNovo] = useState(false)
  const r = useDados(() => q(supabase.from('cliente')
    .select('id_cliente, nome, cpf, cidade, uf, cliente_telefone(telefone), aparelho(count)')
    .order('nome')))

  const termo = busca.trim().toLowerCase()
  const dig = soDigitos(busca)
  const lista = (r.dados || []).filter((c) => !termo || c.nome.toLowerCase().includes(termo) || (dig.length >= 3 && (c.cpf.includes(dig) || c.cliente_telefone.some((t) => t.telefone.includes(dig)))))

  return (
    <>
      <Cabecalho titulo="Clientes" subtitulo="Tabelas cliente e cliente_telefone (telefone é atributo multivalorado)"
        acoes={<Botao icone={Plus} onClick={() => setNovo(true)}>Novo cliente</Botao>} />
      <Cartao className="mb-4 p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-texto-2" />
          <Entrada aria-label="Buscar cliente" value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-9" placeholder="Buscar por nome, CPF ou telefone" />
        </div>
      </Cartao>
      {r.carregando && !r.dados ? <Carregando /> : r.erro ? <ErroCarga erro={r.erro} tentar={r.recarregar} /> : (
        <Cartao className="overflow-hidden">
          <Tabela linhas={lista} chave={(c) => c.id_cliente} onLinha={(c) => nav(`/clientes/${c.id_cliente}`)}
            vazio={<Vazio icone={Users} titulo="Nenhum cliente encontrado" />}
            colunas={[
              { titulo: 'Nome', render: (c) => <span className="font-semibold">{c.nome}</span> },
              { titulo: 'CPF', render: (c) => <span className="tabular whitespace-nowrap">{cpf(c.cpf)}</span> },
              { titulo: 'Telefones', classe: 'hidden sm:table-cell', render: (c) => c.cliente_telefone.map((t) => telefone(t.telefone)).join(', ') || '-' },
              { titulo: 'Cidade', classe: 'hidden md:table-cell', render: (c) => (c.cidade ? `${c.cidade}/${c.uf || ''}` : '-') },
              { titulo: 'Aparelhos', direita: true, render: (c) => c.aparelho[0]?.count ?? 0 },
            ]} />
        </Cartao>
      )}
      <ModalCliente aberto={novo} onFechar={() => setNovo(false)} onSalvo={(id) => nav(`/clientes/${id}`)} />
    </>
  )
}
