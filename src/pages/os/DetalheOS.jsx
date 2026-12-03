import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft, Printer, MessageCircle, FileText, ListChecks, History, Wallet, PackageCheck, Plus, Trash2,
  Lock, ShieldCheck, ShieldAlert, AlertTriangle, CheckCircle2, XCircle,
} from 'lucide-react'
import { supabase, q, rpc } from '../../lib/supabase'
import { useDados, useFuncionario, useToast } from '../../lib/contexto'
import { carregarOS } from '../../lib/os'
import {
  moeda, data, dataHora, dataSimples, hojeISO, cpf, telefone, rotuloStatus, finalizada, linkWhatsapp, FORMAS,
} from '../../lib/formato'
import {
  Botao, Cartao, Cabecalho, Campo, Entrada, Selecao, AreaTexto, StatusBadge, Etiqueta, Carregando, ErroCarga,
  Abas, Modal, Info, TituloSecao, Vazio, cx,
} from '../../components/ui'

function mensagemWhats(os) {
  const ola = `Olá, ${os.cliente.split(' ')[0]}! Aqui é da Zezinho Assistência.`
  const acompanhar = `Acompanhe em ${window.location.origin}/acompanhar com o nº ${os.id_os} e seu CPF.`
  switch (os.status) {
    case 'AGUARDANDO_APROVACAO':
      return `${ola} O orçamento da OS #${os.id_os} (${os.aparelho}) ficou em ${moeda(os.valor_total)}. Podemos fazer o reparo? ${acompanhar}`
    case 'PRONTA':
      return `${ola} Seu ${os.aparelho} (OS #${os.id_os}) está pronto para retirada. Valor a pagar: ${moeda(os.saldo)}. ${acompanhar}`
    default:
      return `${ola} Sua OS #${os.id_os} (${os.aparelho}) está com status: ${rotuloStatus(os.status)}. ${acompanhar}`
  }
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */
export default function DetalheOS() {
  const { id } = useParams()
  const [aba, setAba] = useState('resumo')
  const r = useDados(() => carregarOS(Number(id)), [id])

  if (r.carregando && !r.dados) return <Carregando />
  if (r.erro) return <ErroCarga erro={r.erro} tentar={r.recarregar} />
  if (!r.dados) return <Vazio titulo={`OS #${id} não encontrada`} acao={<Botao para="/ordens" variante="secundario">Voltar para a lista</Botao>} />

  const os = r.dados
  const bloqueada = finalizada(os.status)
  const tel = os.telefones[0]

  const abas = [
    { id: 'resumo', rotulo: 'Resumo', icone: FileText },
    { id: 'orcamento', rotulo: 'Orçamento', icone: ListChecks, contagem: os.servicos.length + os.pecas.length },
    { id: 'status', rotulo: 'Status', icone: History },
    { id: 'pagamentos', rotulo: 'Pagamentos', icone: Wallet, contagem: os.pagamentos.length },
    { id: 'entrega', rotulo: 'Entrega', icone: PackageCheck },
  ]
  const props = { os, recarregar: r.recarregar, bloqueada }

  return (
    <>
      <Cabecalho
        voltar={<Link to="/ordens" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-texto-2 hover:text-marca"><ArrowLeft className="size-4" /> Ordens</Link>}
        titulo={<span className="flex flex-wrap items-center gap-3">OS #{os.id_os} <StatusBadge status={os.status} className="text-sm" />
          {os.atrasada && <Etiqueta cor="bg-red-100 text-red-700">Atrasada</Etiqueta>}</span>}
        subtitulo={`${os.cliente} · ${os.aparelho} (${os.categoria}) · entrada em ${dataHora(os.data_entrada)}`}
        acoes={<>
          {tel && (
            <Botao href={linkWhatsapp(tel, mensagemWhats(os))} variante="secundario" icone={MessageCircle}>WhatsApp</Botao>
          )}
          <Botao href={`/ordens/${os.id_os}/comprovante`} variante="secundario" icone={Printer}>Comprovante</Botao>
        </>}
      />

      <div className="mb-5 grid grid-cols-3 gap-3">
        <Cartao className="p-3 sm:p-4"><p className="text-xs font-semibold text-texto-2">Total</p><p className="tabular text-base font-bold sm:text-xl text-marca">{moeda(os.valor_total)}</p></Cartao>
        <Cartao className="p-3 sm:p-4"><p className="text-xs font-semibold text-texto-2">Pago</p><p className="tabular text-base font-bold sm:text-xl">{moeda(os.valor_pago)}</p></Cartao>
        <Cartao className="p-3 sm:p-4"><p className="text-xs font-semibold text-texto-2">Saldo</p>
          <p className={cx('tabular text-base font-bold sm:text-xl', Number(os.saldo) > 0 && os.status !== 'CANCELADA' ? 'text-red-600' : 'text-green-700')}>{moeda(os.saldo)}</p></Cartao>
      </div>

      {bloqueada && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-borda bg-slate-50 p-3 text-sm text-texto-2">
          <Lock className="size-4" /> OS {rotuloStatus(os.status).toLowerCase()}: somente leitura (regra RN07, conferida também no banco).
        </div>
      )}

      <Abas abas={abas} atual={aba} onChange={setAba} />
      {aba === 'resumo' && <AbaResumo {...props} />}
      {aba === 'orcamento' && <AbaOrcamento {...props} />}
      {aba === 'status' && <AbaStatus {...props} />}
      {aba === 'pagamentos' && <AbaPagamentos key={os.saldo} {...props} />}
      {aba === 'entrega' && <AbaEntrega key={os.status} {...props} />}
    </>
  )
}

function AvisoFuncionario() {
  return (
    <p className="flex items-center gap-1.5 text-sm text-amber-700">
      <AlertTriangle className="size-4" /> Escolha no topo da tela o funcionário em atendimento.
    </p>
  )
}

/* ------------------------------------------------------------------ */
/* Resumo                                                              */
/* ------------------------------------------------------------------ */
function AbaResumo({ os, recarregar, bloqueada }) {
  const toast = useToast()
  const [f, setF] = useState({
    defeito: os.defeito_relatado, acessorios: os.acessorios || '', diagnostico: os.diagnostico || '',
    id_tecnico: os.id_tecnico ? String(os.id_tecnico) : '', previsao: os.previsao_entrega || '', garantia: os.garantia_dias,
  })
  const [salvando, setSalvando] = useState(false)
  const tecnicos = useDados(() => rpc('tecnicos_da_categoria', { p_id_categoria: os.id_categoria }), [os.id_categoria])
  const set = (c) => (e) => setF({ ...f, [c]: e.target.value })

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    try {
      await rpc('atualizar_os', {
        p_id_os: os.id_os, p_defeito_relatado: f.defeito, p_acessorios: f.acessorios || null, p_diagnostico: f.diagnostico || null,
        p_id_tecnico: f.id_tecnico ? Number(f.id_tecnico) : null, p_previsao_entrega: f.previsao || null, p_garantia_dias: Number(f.garantia),
      })
      toast.sucesso('Dados da OS atualizados.')
      recarregar()
    } catch (err) { toast.erro(err) } finally { setSalvando(false) }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Cartao className="p-5 lg:col-span-1">
        <TituloSecao>Cliente e aparelho</TituloSecao>
        <dl className="grid gap-3">
          <Info rotulo="Cliente"><Link to={`/clientes/${os.id_cliente}`} className="font-semibold text-marca hover:underline">{os.cliente}</Link></Info>
          <Info rotulo="CPF">{cpf(os.cpf)}</Info>
          <Info rotulo="Telefones">{os.telefones.map(telefone).join(', ')}</Info>
          <Info rotulo="Aparelho">{os.aparelho} <span className="text-texto-2">({os.categoria})</span></Info>
          <Info rotulo="Atendente">{os.atendente}</Info>
          <Info rotulo="Aprovação do orçamento">{os.data_aprovacao ? dataHora(os.data_aprovacao) : 'Ainda não aprovado'}</Info>
          <Info rotulo="Entrega">{os.data_entrega ? dataHora(os.data_entrega) : '-'}</Info>
        </dl>
      </Cartao>

      <Cartao className="p-5 lg:col-span-2">
        <TituloSecao>Dados da OS</TituloSecao>
        <form onSubmit={salvar}>
          <fieldset disabled={bloqueada} className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Defeito relatado *" className="sm:col-span-2">{(id) => <AreaTexto id={id} required maxLength={500} value={f.defeito} onChange={set('defeito')} />}</Campo>
            <Campo rotulo="Diagnóstico técnico" className="sm:col-span-2">{(id) => <AreaTexto id={id} maxLength={500} value={f.diagnostico} onChange={set('diagnostico')} placeholder="Preenchido pelo técnico" />}</Campo>
            <Campo rotulo="Acessórios" className="sm:col-span-2">{(id) => <Entrada id={id} maxLength={255} value={f.acessorios} onChange={set('acessorios')} />}</Campo>
            <Campo rotulo="Técnico responsável" dica="Só funcionários com cargo Técnico (RN03)">{(id) => (
              <Selecao id={id} value={f.id_tecnico} onChange={set('id_tecnico')}>
                <option value="">Sem técnico</option>
                {(tecnicos.dados || []).map((t) => (
                  <option key={t.id_funcionario} value={t.id_funcionario}>{t.nome}{t.atende_categoria ? '' : ' (outra especialidade)'}</option>
                ))}
              </Selecao>)}
            </Campo>
            <Campo rotulo="Previsão de entrega">{(id) => <Entrada id={id} type="date" value={f.previsao} onChange={set('previsao')} />}</Campo>
            <Campo rotulo="Garantia (dias)">{(id) => <Entrada id={id} type="number" min={0} max={365} value={f.garantia} onChange={set('garantia')} />}</Campo>
          </fieldset>
          {!bloqueada && <div className="mt-4 flex justify-end"><Botao type="submit" carregando={salvando}>Salvar alterações</Botao></div>}
        </form>
      </Cartao>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Orçamento                                                           */
/* ------------------------------------------------------------------ */
function AbaOrcamento({ os, recarregar, bloqueada }) {
  const toast = useToast()
  const [modal, setModal] = useState(null)
  const [ocupado, setOcupado] = useState(null)

  async function remover(tipo, idItem) {
    setOcupado(`${tipo}${idItem}`)
    try {
      if (tipo === 's') await rpc('remover_servico_os', { p_id_os: os.id_os, p_id_servico: idItem })
      else await rpc('remover_peca_os', { p_id_os: os.id_os, p_id_peca: idItem })
      toast.sucesso(tipo === 's' ? 'Serviço removido.' : 'Peça removida e devolvida ao estoque.')
      recarregar()
    } catch (err) { toast.erro(err) } finally { setOcupado(null) }
  }

  const totalS = os.servicos.reduce((s, i) => s + i.quantidade * i.valor_cobrado, 0)
  const totalP = os.pecas.reduce((s, i) => s + i.quantidade * i.valor_unitario, 0)
  const podeEditar = !bloqueada

  const Lista = ({ titulo, itens, tipo, total, acao }) => (
    <Cartao className="p-5">
      <TituloSecao acao={acao}>{titulo}</TituloSecao>
      {!itens.length ? <p className="py-4 text-sm text-texto-2">Nenhum item.</p> : (
        <ul className="divide-y divide-borda">
          {itens.map((i) => {
            const idItem = tipo === 's' ? i.id_servico : i.id_peca
            const valor = tipo === 's' ? i.valor_cobrado : i.valor_unitario
            return (
              <li key={idItem} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{tipo === 's' ? i.servico.descricao : i.peca.nome}</p>
                  <p className="tabular text-xs text-texto-2">{i.quantidade} × {moeda(valor)}</p>
                </div>
                <p className="tabular font-semibold">{moeda(i.quantidade * valor)}</p>
                {podeEditar && (
                  <Botao variante="fantasma" tamanho="sm" icone={Trash2} aria-label="Remover" carregando={ocupado === `${tipo}${idItem}`} onClick={() => remover(tipo, idItem)} />
                )}
              </li>
            )
          })}
        </ul>
      )}
      <p className="mt-2 flex justify-between border-t border-borda pt-2 text-sm"><span className="text-texto-2">Subtotal</span><b className="tabular">{moeda(total)}</b></p>
    </Cartao>
  )

  return (
    <>
      <p className="mb-3 text-sm text-texto-2">
        O valor é copiado para a OS no momento em que o item entra (RN04). Mudar o preço no catálogo depois não altera orçamentos já feitos.
        O total nunca é gravado: é calculado com SUM na view vw_os_totais (3FN).
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Lista titulo="Serviços (mão de obra)" itens={os.servicos} tipo="s" total={totalS}
          acao={podeEditar && <Botao tamanho="sm" icone={Plus} onClick={() => setModal('s')}>Serviço</Botao>} />
        <Lista titulo="Peças" itens={os.pecas} tipo="p" total={totalP}
          acao={podeEditar && <Botao tamanho="sm" icone={Plus} onClick={() => setModal('p')}>Peça</Botao>} />
      </div>
      <Cartao className="mt-4 flex items-center justify-between p-5">
        <span className="font-semibold">Total da OS</span>
        <span className="tabular text-2xl font-bold text-marca">{moeda(totalS + totalP)}</span>
      </Cartao>

      <ModalServico aberto={modal === 's'} os={os} onFechar={() => setModal(null)} onSalvo={recarregar} />
      <ModalPeca aberto={modal === 'p'} os={os} onFechar={() => setModal(null)} onSalvo={recarregar} />
    </>
  )
}

function ModalServico({ aberto, os, onFechar, onSalvo }) {
  const toast = useToast()
  const lista = useDados(() => (aberto ? q(supabase.from('servico').select('*').order('descricao')) : Promise.resolve(null)), [aberto])
  const [f, setF] = useState({ id: '', qtd: 1, valor: '' })
  const [salvando, setSalvando] = useState(false)

  function escolher(idServ) {
    const s = lista.dados?.find((x) => x.id_servico === Number(idServ))
    setF({ ...f, id: idServ, valor: s ? s.valor_base : '' })
  }

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    try {
      await rpc('adicionar_servico_os', { p_id_os: os.id_os, p_id_servico: Number(f.id), p_quantidade: Number(f.qtd), p_valor: f.valor === '' ? null : Number(f.valor) })
      toast.sucesso('Serviço adicionado ao orçamento.')
      setF({ id: '', qtd: 1, valor: '' })
      onSalvo(); onFechar()
    } catch (err) { toast.erro(err) } finally { setSalvando(false) }
  }

  return (
    <Modal aberto={aberto} onFechar={onFechar} titulo="Adicionar serviço"
      rodape={<><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao type="submit" form="form-serv" carregando={salvando}>Adicionar</Botao></>}>
      <form id="form-serv" onSubmit={salvar} className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Serviço *" className="sm:col-span-2">{(id) => (
          <Selecao id={id} required value={f.id} onChange={(e) => escolher(e.target.value)}>
            <option value="">Escolha</option>
            {lista.dados?.map((s) => <option key={s.id_servico} value={s.id_servico}>{s.descricao} ({moeda(s.valor_base)})</option>)}
          </Selecao>)}
        </Campo>
        <Campo rotulo="Quantidade">{(id) => <Entrada id={id} type="number" min={1} required value={f.qtd} onChange={(e) => setF({ ...f, qtd: e.target.value })} />}</Campo>
        <Campo rotulo="Valor cobrado (R$)" dica="Vem do valor base. Pode dar desconto.">{(id) => (
          <Entrada id={id} type="number" min={0} step="0.01" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} />)}
        </Campo>
      </form>
    </Modal>
  )
}

function ModalPeca({ aberto, os, onFechar, onSalvo }) {
  const toast = useToast()
  const lista = useDados(() => (aberto
    ? q(supabase.from('peca').select('id_peca, nome, id_categoria, preco_venda, qtd_estoque, estoque_minimo').order('nome'))
    : Promise.resolve(null)), [aberto])
  const [f, setF] = useState({ id: '', qtd: 1 })
  const [salvando, setSalvando] = useState(false)

  const pecas = (lista.dados || []).slice().sort((a, b) => (b.id_categoria === os.id_categoria) - (a.id_categoria === os.id_categoria))
  const escolhida = pecas.find((p) => p.id_peca === Number(f.id))

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    try {
      await rpc('adicionar_peca_os', { p_id_os: os.id_os, p_id_peca: Number(f.id), p_quantidade: Number(f.qtd) })
      toast.sucesso('Peça adicionada. O estoque já foi baixado.')
      setF({ id: '', qtd: 1 })
      onSalvo(); onFechar()
    } catch (err) {
      toast.erro(err)
      lista.recarregar()
    } finally { setSalvando(false) }
  }

  return (
    <Modal aberto={aberto} onFechar={onFechar} titulo="Adicionar peça"
      rodape={<><Botao variante="secundario" onClick={onFechar}>Cancelar</Botao><Botao type="submit" form="form-peca" carregando={salvando}>Adicionar e baixar estoque</Botao></>}>
      <form id="form-peca" onSubmit={salvar} className="grid gap-4">
        <Campo rotulo="Peça *" dica={`Peças da categoria ${os.categoria} aparecem primeiro.`}>{(id) => (
          <Selecao id={id} required value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })}>
            <option value="">Escolha</option>
            {pecas.map((p) => (
              <option key={p.id_peca} value={p.id_peca}>
                {p.nome} · {moeda(p.preco_venda)} · {p.qtd_estoque} em estoque
              </option>
            ))}
          </Selecao>)}
        </Campo>
        <Campo rotulo="Quantidade">{(id) => <Entrada id={id} type="number" min={1} required value={f.qtd} onChange={(e) => setF({ ...f, qtd: e.target.value })} />}</Campo>
        {escolhida && (
          <div className={cx('rounded-xl p-3 text-sm', escolhida.qtd_estoque < Number(f.qtd) ? 'bg-red-50 text-red-800' : 'bg-marca-fundo text-texto')}>
            Preço de venda copiado: <b>{moeda(escolhida.preco_venda)}</b>. Estoque atual: <b>{escolhida.qtd_estoque}</b>.
            {escolhida.qtd_estoque < Number(f.qtd) && ' Não há estoque suficiente (RN05): o banco vai recusar e nada será gravado (ROLLBACK).'}
          </div>
        )}
      </form>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Status                                                              */
/* ------------------------------------------------------------------ */
const DICAS = {
  EM_DIAGNOSTICO: 'Exige técnico definido.',
  AGUARDANDO_APROVACAO: 'Exige orçamento com itens.',
  APROVADA: 'Grava a data de aprovação.',
  EM_REPARO: 'Só depois de aprovada (RN02).',
  CANCELADA: 'Devolve as peças ao estoque.',
}

function AbaStatus({ os, recarregar, bloqueada }) {
  const toast = useToast()
  const { id: idFunc } = useFuncionario()
  const [obs, setObs] = useState('')
  const [ocupado, setOcupado] = useState(null)
  const [confirmar, setConfirmar] = useState(false)
  const opcoes = os.transicoes.filter((s) => s !== 'ENTREGUE')

  async function mudar(novo) {
    setOcupado(novo)
    try {
      await rpc('mudar_status_os', { p_id_os: os.id_os, p_novo_status: novo, p_id_funcionario: idFunc, p_observacao: obs.trim() || null })
      toast.sucesso(`Status alterado para ${rotuloStatus(novo)}.`)
      setObs(''); setConfirmar(false)
      recarregar()
    } catch (err) { toast.erro(err) } finally { setOcupado(null) }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <Cartao className="p-5 lg:col-span-2">
        <TituloSecao>Mudar status</TituloSecao>
        {bloqueada ? <p className="text-sm text-texto-2">OS finalizada. Não há próximos status.</p> : (
          <>
            <p className="mb-3 text-sm text-texto-2">Status atual: <StatusBadge status={os.status} />. Só aparecem as transições válidas (função transicoes_validas).</p>
            {!idFunc && <div className="mb-3"><AvisoFuncionario /></div>}
            <Campo rotulo="Observação (vai para o histórico)">{(id) => <Entrada id={id} maxLength={255} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Opcional" />}</Campo>
            <div className="mt-4 grid gap-2">
              {opcoes.map((s) => (
                <Botao key={s} variante={s === 'CANCELADA' ? 'perigo' : 'secundario'} disabled={!idFunc} carregando={ocupado === s}
                  className="h-auto justify-between py-2.5" onClick={() => (s === 'CANCELADA' ? setConfirmar(true) : mudar(s))}>
                  <span className="text-left">Passar para <b>{rotuloStatus(s)}</b>{DICAS[s] && <span className="block text-xs font-normal text-texto-2">{DICAS[s]}</span>}</span>
                </Botao>
              ))}
              {os.transicoes.includes('ENTREGUE') && <p className="text-sm text-texto-2">Para entregar, use a aba Entrega.</p>}
            </div>
          </>
        )}
      </Cartao>

      <Cartao className="p-5 lg:col-span-3">
        <TituloSecao>Histórico (tabela historico_status)</TituloSecao>
        <ol className="relative ml-2 border-l-2 border-borda">
          {os.historico.map((h) => (
            <li key={h.id_historico} className="mb-4 ml-5 last:mb-0">
              <span className="absolute -left-[7px] mt-1.5 size-3 rounded-full border-2 border-white bg-marca" />
              <div className="flex flex-wrap items-center gap-2"><StatusBadge status={h.status} /><span className="tabular text-xs text-texto-2">{dataHora(h.data_hora)}</span></div>
              <p className="mt-0.5 text-sm">por {h.funcionario?.nome}{h.observacao && <span className="text-texto-2">: {h.observacao}</span>}</p>
            </li>
          ))}
        </ol>
      </Cartao>

      <Modal aberto={confirmar} onFechar={() => setConfirmar(false)} titulo={`Cancelar a OS #${os.id_os}?`}
        rodape={<><Botao variante="secundario" onClick={() => setConfirmar(false)}>Voltar</Botao>
          <Botao variante="perigo" icone={XCircle} carregando={ocupado === 'CANCELADA'} onClick={() => mudar('CANCELADA')}>Cancelar OS</Botao></>}>
        <p className="text-sm">As peças lançadas voltam para o estoque e a OS fica somente leitura. Isso não pode ser desfeito.</p>
        {os.pecas.length > 0 && <p className="mt-2 text-sm text-texto-2">Peças que voltam: {os.pecas.map((p) => `${p.quantidade}× ${p.peca.nome}`).join(', ')}.</p>}
      </Modal>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Pagamentos                                                          */
/* ------------------------------------------------------------------ */
function AbaPagamentos({ os, recarregar }) {
  const toast = useToast()
  const saldo = Number(os.saldo)
  const [f, setF] = useState({ valor: saldo > 0 ? saldo.toFixed(2) : '', forma: 'PIX', parcelas: 1 })
  const [salvando, setSalvando] = useState(false)
  const pode = os.status !== 'CANCELADA' && saldo > 0

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    try {
      await rpc('registrar_pagamento', { p_id_os: os.id_os, p_valor: Number(f.valor), p_forma: f.forma, p_parcelas: f.forma === 'CREDITO' ? Number(f.parcelas) : 1 })
      toast.sucesso('Pagamento registrado.')
      recarregar()
    } catch (err) { toast.erro(err) } finally { setSalvando(false) }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <Cartao className="p-5 lg:col-span-3">
        <TituloSecao>Pagamentos (tabela pagamento)</TituloSecao>
        {!os.pagamentos.length ? <p className="py-4 text-sm text-texto-2">Nenhum pagamento ainda.</p> : (
          <ul className="divide-y divide-borda">
            {os.pagamentos.map((p) => (
              <li key={p.id_pagamento} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-semibold">{FORMAS[p.forma]}{p.parcelas > 1 && ` em ${p.parcelas}x`}</p>
                  <p className="tabular text-xs text-texto-2">{dataHora(p.data_pagamento)}</p>
                </div>
                <p className="tabular font-semibold">{moeda(p.valor)}</p>
              </li>
            ))}
          </ul>
        )}
        <dl className="mt-3 grid gap-1 border-t border-borda pt-3 text-sm">
          <div className="flex justify-between"><dt className="text-texto-2">Total da OS</dt><dd className="tabular">{moeda(os.valor_total)}</dd></div>
          <div className="flex justify-between"><dt className="text-texto-2">Pago</dt><dd className="tabular">{moeda(os.valor_pago)}</dd></div>
          <div className="flex justify-between font-bold"><dt>Saldo</dt><dd className="tabular">{moeda(os.saldo)}</dd></div>
        </dl>
      </Cartao>

      <Cartao className="p-5 lg:col-span-2">
        <TituloSecao>Registrar pagamento</TituloSecao>
        {!pode ? (
          <p className="flex items-center gap-2 text-sm text-texto-2">
            {os.status === 'CANCELADA' ? 'OS cancelada não recebe pagamento.' : <><CheckCircle2 className="size-4 text-green-600" /> Nada a receber: saldo zerado.</>}
          </p>
        ) : (
          <form onSubmit={salvar} className="grid gap-4">
            <Campo rotulo="Valor (R$)" dica={`Máximo: ${moeda(saldo)} (o banco recusa valor acima do saldo)`}>{(id) => (
              <Entrada id={id} type="number" min={0.01} step="0.01" required value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} />)}
            </Campo>
            <Campo rotulo="Forma">{(id) => (
              <Selecao id={id} value={f.forma} onChange={(e) => setF({ ...f, forma: e.target.value, parcelas: 1 })}>
                {Object.entries(FORMAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Selecao>)}
            </Campo>
            {f.forma === 'CREDITO' && (
              <Campo rotulo="Parcelas">{(id) => (
                <Selecao id={id} value={f.parcelas} onChange={(e) => setF({ ...f, parcelas: e.target.value })}>
                  {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}x</option>)}
                </Selecao>)}
              </Campo>
            )}
            <Botao type="submit" variante="sucesso" carregando={salvando}>Registrar pagamento</Botao>
          </form>
        )}
      </Cartao>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Entrega e garantia                                                  */
/* ------------------------------------------------------------------ */
function AbaEntrega({ os, recarregar }) {
  const toast = useToast()
  const { id: idFunc } = useFuncionario()
  const [garantia, setGarantia] = useState(os.garantia_dias)
  const [obs, setObs] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [saldoPendente, setSaldoPendente] = useState(null)

  async function entregar(confirmar = false) {
    setSalvando(true)
    try {
      await rpc('registrar_entrega', {
        p_id_os: os.id_os, p_id_funcionario: idFunc, p_garantia_dias: Number(garantia),
        p_observacao: obs.trim() || null, p_confirmar_saldo: confirmar,
      })
      toast.sucesso(`OS #${os.id_os} entregue. Garantia de ${garantia} dias a partir de hoje.`)
      setSaldoPendente(null)
      recarregar()
    } catch (err) {
      if (/^SALDO_DEVEDOR/.test(err.original || '')) setSaldoPendente(err.message)
      else toast.erro(err)
    } finally { setSalvando(false) }
  }

  if (os.status === 'ENTREGUE') {
    const fim = new Date(new Date(os.data_entrega).getTime() + os.garantia_dias * 86400000)
    const fimISO = fim.toLocaleDateString('en-CA', { timeZone: 'America/Recife' })
    const dias = Math.round((new Date(fimISO) - new Date(hojeISO())) / 86400000)
    const vigente = dias >= 0
    return (
      <Cartao className={cx('p-5', vigente ? 'border-green-200' : 'border-borda')}>
        <div className="flex items-start gap-3">
          {vigente ? <ShieldCheck className="size-8 shrink-0 text-green-600" /> : <ShieldAlert className="size-8 shrink-0 text-texto-2" />}
          <div>
            <p className="text-lg font-bold">{vigente ? 'Garantia em vigor' : 'Garantia encerrada'}</p>
            <p className="text-sm text-texto-2">
              Entregue em {dataHora(os.data_entrega)}. Garantia de {os.garantia_dias} dias, até {dataSimples(fimISO)}
              {vigente ? ` (faltam ${dias} dias).` : '.'}
            </p>
            <p className="mt-2 text-xs text-texto-2">RN06: a garantia conta a partir de data_entrega, não da abertura da OS.</p>
          </div>
        </div>
      </Cartao>
    )
  }

  if (os.status === 'CANCELADA') return <Cartao className="p-5 text-sm text-texto-2">OS cancelada: não há entrega.</Cartao>

  if (os.status !== 'PRONTA') {
    return (
      <Cartao className="p-5">
        <p className="font-semibold">A entrega só fica disponível quando a OS estiver Pronta.</p>
        <p className="mt-1 text-sm text-texto-2">Status atual: {rotuloStatus(os.status)}. Avance pela aba Status.</p>
      </Cartao>
    )
  }

  return (
    <Cartao className="max-w-xl p-5">
      <TituloSecao>Registrar entrega ao cliente</TituloSecao>
      {Number(os.saldo) > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> Ainda falta receber {moeda(os.saldo)}. Registre na aba Pagamentos ou confirme a entrega com saldo.
        </div>
      )}
      {!idFunc && <div className="mb-3"><AvisoFuncionario /></div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Garantia (dias)" dica="Começa a contar hoje">{(id) => <Entrada id={id} type="number" min={0} max={365} value={garantia} onChange={(e) => setGarantia(e.target.value)} />}</Campo>
        <Campo rotulo="Observação" className="sm:col-span-2">{(id) => <Entrada id={id} maxLength={255} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: cliente testou na hora" />}</Campo>
      </div>
      <Botao className="mt-4" variante="sucesso" icone={PackageCheck} disabled={!idFunc} carregando={salvando} onClick={() => entregar(false)}>Entregar aparelho</Botao>

      <Modal aberto={!!saldoPendente} onFechar={() => setSaldoPendente(null)} titulo="Entregar com saldo devedor?"
        rodape={<><Botao variante="secundario" onClick={() => setSaldoPendente(null)}>Voltar</Botao>
          <Botao variante="perigo" carregando={salvando} onClick={() => entregar(true)}>Entregar mesmo assim</Botao></>}>
        <p className="text-sm">{saldoPendente}</p>
      </Modal>
    </Cartao>
  )
}
