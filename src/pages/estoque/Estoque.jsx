import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Package, Wrench, Truck, Smartphone, PackagePlus, AlertTriangle } from 'lucide-react'
import { supabase, q, rpc } from '../../lib/supabase'
import { useDados, useToast } from '../../lib/contexto'
import { moeda, cnpj, telefone, soDigitos } from '../../lib/formato'
import { Botao, Cabecalho, Abas, Campo, Entrada, Modal, Etiqueta, cx } from '../../components/ui'
import Cadastro from './Cadastro'

const ABAS = [
  { id: 'pecas', rotulo: 'Peças', icone: Package },
  { id: 'servicos', rotulo: 'Serviços', icone: Wrench },
  { id: 'fornecedores', rotulo: 'Fornecedores', icone: Truck },
  { id: 'aparelhos', rotulo: 'Aparelhos', icone: Smartphone },
]

const op = (lista, id, nome = 'nome') => (lista || []).map((x) => ({ valor: x[id], rotulo: x[nome] }))

/** RF09 e RF22 a RF27: catálogo, estoque e fornecedores. */
export default function Estoque() {
  const [params, setParams] = useSearchParams()
  const aba = params.get('aba') || 'pecas'
  const apoio = useDados(async () => {
    const [categorias, marcas, fornecedores] = await Promise.all([
      q(supabase.from('categoria').select('id_categoria, nome').order('nome')),
      q(supabase.from('marca').select('id_marca, nome').order('nome')),
      q(supabase.from('fornecedor').select('id_fornecedor, nome').order('nome')),
    ])
    return { categorias, marcas, fornecedores }
  }, [aba])
  const a = apoio.dados || {}

  return (
    <>
      <Cabecalho titulo="Estoque e catálogo" subtitulo="Peças, serviços, fornecedores e os modelos de aparelho atendidos" />
      <Abas abas={ABAS} atual={aba} onChange={(id) => setParams({ aba: id }, { replace: true })} />
      {aba === 'pecas' && <Pecas apoio={a} />}
      {aba === 'servicos' && (
        <Cadastro titulo="Serviços" tabela="servico" chave="id_servico" ordem="descricao"
          campos={[
            { nome: 'descricao', rotulo: 'Descrição', obrigatorio: true, largo: true, max: 100 },
            { nome: 'valor_base', rotulo: 'Valor base (R$)', tipo: 'number', step: '0.01', min: 0, obrigatorio: true, dica: 'Copiado para a OS ao lançar (pode ter desconto)' },
            { nome: 'prazo_dias', rotulo: 'Prazo (dias)', tipo: 'number', min: 0, obrigatorio: true, padrao: 3 },
          ]}
          colunas={[
            { titulo: 'Descrição', render: (s) => <span className="font-semibold">{s.descricao}</span> },
            { titulo: 'Prazo', render: (s) => `${s.prazo_dias} dia(s)` },
            { titulo: 'Valor base', direita: true, render: (s) => moeda(s.valor_base) },
          ]} />
      )}
      {aba === 'fornecedores' && (
        <Cadastro titulo="Fornecedores" tabela="fornecedor" chave="id_fornecedor" ordem="nome"
          campos={[
            { nome: 'nome', rotulo: 'Nome', obrigatorio: true, largo: true, max: 100 },
            { nome: 'cnpj', rotulo: 'CNPJ', limpar: soDigitos, placeholder: 'Só números', dica: 'Único (UNIQUE), 14 números' },
            { nome: 'telefone', rotulo: 'Telefone', limpar: soDigitos },
            { nome: 'email', rotulo: 'E-mail', tipo: 'email', largo: true, max: 120 },
          ]}
          colunas={[
            { titulo: 'Nome', render: (x) => <span className="font-semibold">{x.nome}</span> },
            { titulo: 'CNPJ', classe: 'hidden sm:table-cell', render: (x) => <span className="tabular">{cnpj(x.cnpj)}</span> },
            { titulo: 'Telefone', render: (x) => telefone(x.telefone) || '-' },
            { titulo: 'E-mail', classe: 'hidden md:table-cell', campo: 'email' },
          ]} />
      )}
      {aba === 'aparelhos' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Cadastro compacto titulo="Categorias" tabela="categoria" chave="id_categoria" ordem="nome"
            campos={[{ nome: 'nome', rotulo: 'Nome', obrigatorio: true, largo: true, max: 40 }]}
            colunas={[{ titulo: 'Categoria', campo: 'nome' }]} />
          <Cadastro compacto titulo="Marcas" tabela="marca" chave="id_marca" ordem="nome"
            campos={[{ nome: 'nome', rotulo: 'Nome', obrigatorio: true, largo: true, max: 50 }]}
            colunas={[{ titulo: 'Marca', campo: 'nome' }]} />
          <div className="lg:col-span-2">
            <Cadastro titulo="Modelos" tabela="modelo" chave="id_modelo" ordem="nome"
              select="id_modelo, nome, id_marca, id_categoria, marca(nome), categoria(nome)"
              campos={[
                { nome: 'nome', rotulo: 'Nome do modelo', obrigatorio: true, largo: true, max: 80 },
                { nome: 'id_marca', rotulo: 'Marca', tipo: 'select', obrigatorio: true, opcoes: op(a.marcas, 'id_marca') },
                { nome: 'id_categoria', rotulo: 'Categoria', tipo: 'select', obrigatorio: true, opcoes: op(a.categorias, 'id_categoria') },
              ]}
              colunas={[
                { titulo: 'Modelo', render: (m) => <span className="font-semibold">{m.nome}</span> },
                { titulo: 'Marca', render: (m) => m.marca.nome },
                { titulo: 'Categoria', render: (m) => m.categoria.nome },
              ]} />
          </div>
        </div>
      )}
    </>
  )
}

function Pecas({ apoio }) {
  const [soBaixo, setSoBaixo] = useState(false)
  const [entrada, setEntrada] = useState(null)
  const baixo = (p) => p.qtd_estoque <= p.estoque_minimo

  return (
    <>
      <Cadastro titulo="Peças" tabela="peca" chave="id_peca" ordem="nome"
        select="*, categoria(nome), fornecedor(nome)"
        filtro={soBaixo ? baixo : null}
        extra={(
          <div className="flex flex-wrap items-center gap-3 px-4 pb-3 text-sm">
            <label className="inline-flex items-center gap-2 font-semibold">
              <input type="checkbox" className="size-4 accent-marca" checked={soBaixo} onChange={(e) => setSoBaixo(e.target.checked)} />
              Só estoque baixo
            </label>
            <span className="text-texto-2">A quantidade só muda por entrada de estoque ou pelas funções da OS (o app não tem permissão de UPDATE nessa coluna).</span>
          </div>
        )}
        campos={[
          { nome: 'nome', rotulo: 'Nome', obrigatorio: true, largo: true, max: 100 },
          { nome: 'id_categoria', rotulo: 'Categoria', tipo: 'select', obrigatorio: true, opcoes: op(apoio.categorias, 'id_categoria') },
          { nome: 'id_fornecedor', rotulo: 'Fornecedor', tipo: 'select', opcoes: op(apoio.fornecedores, 'id_fornecedor') },
          { nome: 'preco_custo', rotulo: 'Preço de custo (R$)', tipo: 'number', step: '0.01', min: 0, obrigatorio: true },
          { nome: 'preco_venda', rotulo: 'Preço de venda (R$)', tipo: 'number', step: '0.01', min: 0, obrigatorio: true },
          { nome: 'qtd_estoque', rotulo: 'Quantidade inicial', tipo: 'number', min: 0, padrao: 0, so_criar: true, obrigatorio: true },
          { nome: 'estoque_minimo', rotulo: 'Estoque mínimo', tipo: 'number', min: 0, padrao: 1, obrigatorio: true },
        ]}
        colunas={[
          { titulo: 'Peça', render: (p) => (
            <div><p className="font-semibold">{p.nome}</p><p className="text-xs text-texto-2">{p.categoria.nome}{p.fornecedor && ` · ${p.fornecedor.nome}`}</p></div>
          ) },
          { titulo: 'Custo', direita: true, classe: 'hidden md:table-cell', render: (p) => moeda(p.preco_custo) },
          { titulo: 'Venda', direita: true, render: (p) => moeda(p.preco_venda) },
          { titulo: 'Estoque', direita: true, render: (p) => (
            <span className={cx('inline-flex items-center gap-1', baixo(p) && 'font-bold text-red-600')}>
              {baixo(p) && <AlertTriangle className="size-3.5" />}{p.qtd_estoque}
              <span className="font-normal text-texto-2">/ mín. {p.estoque_minimo}</span>
            </span>
          ) },
        ]}
        acoesLinha={(p, recarregar) => (
          <Botao variante="fantasma" tamanho="sm" icone={PackagePlus} aria-label="Entrada de estoque" title="Entrada de estoque"
            onClick={() => setEntrada({ peca: p, recarregar })} />
        )} />
      <p className="mt-3 text-sm text-texto-2">
        Lista de compra pronta na view vw_pecas_estoque_baixo, também usada no <Link className="font-semibold text-marca" to="/painel">Início</Link>.
        {' '}<Etiqueta cor="bg-red-100 text-red-700">vermelho</Etiqueta> = quantidade igual ou abaixo do mínimo.
      </p>
      <ModalEntrada estado={entrada} onFechar={() => setEntrada(null)} />
    </>
  )
}

function ModalEntrada({ estado, onFechar }) {
  const toast = useToast()
  const [qtd, setQtd] = useState('')
  const [custo, setCusto] = useState('')
  const [salvando, setSalvando] = useState(false)
  const p = estado?.peca

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    try {
      const novo = await rpc('entrada_estoque', { p_id_peca: p.id_peca, p_quantidade: Number(qtd), p_preco_custo: custo === '' ? null : Number(custo) })
      toast.sucesso(`Entrada registrada. Estoque de ${p.nome}: ${novo}.`)
      setQtd(''); setCusto('')
      estado.recarregar(); onFechar()
    } catch (err) { toast.erro(err) } finally { setSalvando(false) }
  }

  return (
    <Modal aberto={!!estado} onFechar={onFechar} titulo="Entrada de estoque"
      rodape={<><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao type="submit" form="form-entrada" carregando={salvando}>Registrar entrada</Botao></>}>
      {p && (
        <form id="form-entrada" onSubmit={salvar} className="grid gap-4 sm:grid-cols-2">
          <p className="text-sm sm:col-span-2"><b>{p.nome}</b>: {p.qtd_estoque} em estoque (mínimo {p.estoque_minimo}).</p>
          <Campo rotulo="Quantidade que chegou *">{(id) => <Entrada id={id} type="number" min={1} required autoFocus value={qtd} onChange={(e) => setQtd(e.target.value)} />}</Campo>
          <Campo rotulo="Novo preço de custo (R$)" dica={`Atual: ${moeda(p.preco_custo)}. Deixe vazio para manter.`}>{(id) => (
            <Entrada id={id} type="number" min={0} step="0.01" value={custo} onChange={(e) => setCusto(e.target.value)} />)}
          </Campo>
        </form>
      )}
    </Modal>
  )
}
