import { useParams } from 'react-router-dom'
import { Printer, ArrowLeft } from 'lucide-react'
import { useDados } from '../../lib/contexto'
import { carregarOS } from '../../lib/os'
import { moeda, dataHora, dataSimples, cpf, telefone, rotuloStatus, FORMAS } from '../../lib/formato'
import { Botao, Carregando, ErroCarga, Vazio } from '../../components/ui'
import Logo from '../../components/Logo'

function Linha({ rotulo, children }) {
  return (
    <div className="flex gap-2 text-sm">
      <span className="w-36 shrink-0 font-semibold text-texto-2">{rotulo}</span>
      <span className="min-w-0 flex-1">{children || '-'}</span>
    </div>
  )
}

/** RF11: comprovante da OS para imprimir ou salvar em PDF (window.print). */
export default function Comprovante() {
  const { id } = useParams()
  const r = useDados(() => carregarOS(Number(id)), [id])

  if (r.carregando) return <Carregando />
  if (r.erro) return <div className="p-6"><ErroCarga erro={r.erro} tentar={r.recarregar} /></div>
  if (!r.dados) return <Vazio titulo={`OS #${id} não encontrada`} />

  const os = r.dados
  const itens = [
    ...os.servicos.map((s) => ({ tipo: 'Serviço', desc: s.servico.descricao, qtd: s.quantidade, unit: s.valor_cobrado })),
    ...os.pecas.map((p) => ({ tipo: 'Peça', desc: p.peca.nome, qtd: p.quantidade, unit: p.valor_unitario })),
  ]

  return (
    <div className="min-h-screen bg-fundo px-4 py-6 print:bg-white print:p-0">
      <div className="nao-imprimir mx-auto mb-4 flex max-w-3xl justify-between gap-2">
        <Botao para={`/ordens/${os.id_os}`} variante="secundario" icone={ArrowLeft}>Voltar para a OS</Botao>
        <Botao icone={Printer} onClick={() => window.print()}>Imprimir ou salvar PDF</Botao>
      </div>

      <article className="folha mx-auto max-w-3xl rounded-2xl border border-borda bg-white p-8 shadow-sm">
        <header className="flex items-start justify-between gap-4 border-b-2 border-marca pb-4">
          <div>
            <Logo />
            <p className="mt-2 text-xs text-texto-2">Assistência técnica de eletrônicos · Garanhuns/PE</p>
            <p className="text-xs text-texto-2">Dados fictícios (projeto acadêmico)</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wide text-texto-2">Ordem de serviço</p>
            <p className="text-3xl font-extrabold text-marca">#{os.id_os}</p>
            <p className="text-sm font-semibold">{rotuloStatus(os.status)}</p>
          </div>
        </header>

        <section className="grid gap-6 py-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-marca">Cliente</h2>
            <Linha rotulo="Nome">{os.cliente}</Linha>
            <Linha rotulo="CPF">{cpf(os.cpf)}</Linha>
            <Linha rotulo="Telefone">{os.telefones.map(telefone).join(', ')}</Linha>
          </div>
          <div className="space-y-1.5">
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-marca">Aparelho</h2>
            <Linha rotulo="Modelo">{os.aparelho}</Linha>
            <Linha rotulo="Categoria">{os.categoria}</Linha>
            <Linha rotulo="Acessórios">{os.acessorios}</Linha>
          </div>
        </section>

        <section className="space-y-1.5 border-t border-borda py-5">
          <Linha rotulo="Entrada">{dataHora(os.data_entrada)}</Linha>
          <Linha rotulo="Previsão">{dataSimples(os.previsao_entrega)}</Linha>
          <Linha rotulo="Atendente">{os.atendente}</Linha>
          <Linha rotulo="Técnico">{os.tecnico}</Linha>
          <Linha rotulo="Defeito relatado">{os.defeito_relatado}</Linha>
          <Linha rotulo="Diagnóstico">{os.diagnostico}</Linha>
          {os.data_entrega && <Linha rotulo="Entregue em">{dataHora(os.data_entrega)}</Linha>}
        </section>

        <section className="border-t border-borda py-5">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-marca">Orçamento</h2>
          {!itens.length ? <p className="text-sm text-texto-2">Orçamento ainda não montado.</p> : (
            <table className="w-full text-sm">
              <thead><tr className="border-b border-borda text-left text-xs uppercase text-texto-2">
                <th className="py-1.5">Item</th><th className="py-1.5">Tipo</th><th className="py-1.5 text-right">Qtd</th>
                <th className="py-1.5 text-right">Unitário</th><th className="py-1.5 text-right">Subtotal</th>
              </tr></thead>
              <tbody>
                {itens.map((i, k) => (
                  <tr key={k} className="border-b border-borda/60">
                    <td className="py-1.5">{i.desc}</td><td className="py-1.5 text-texto-2">{i.tipo}</td>
                    <td className="tabular py-1.5 text-right">{i.qtd}</td><td className="tabular py-1.5 text-right">{moeda(i.unit)}</td>
                    <td className="tabular py-1.5 text-right">{moeda(i.qtd * i.unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="ml-auto mt-3 w-64 space-y-1 text-sm">
            <p className="flex justify-between"><span>Total</span><b className="tabular">{moeda(os.valor_total)}</b></p>
            <p className="flex justify-between"><span>Pago</span><span className="tabular">{moeda(os.valor_pago)}</span></p>
            <p className="flex justify-between border-t border-borda pt-1 font-bold"><span>Saldo</span><span className="tabular">{moeda(os.saldo)}</span></p>
          </div>
          {os.pagamentos.length > 0 && (
            <p className="mt-2 text-xs text-texto-2">
              Pagamentos: {os.pagamentos.map((p) => `${moeda(p.valor)} em ${FORMAS[p.forma]}${p.parcelas > 1 ? ` ${p.parcelas}x` : ''}`).join('; ')}.
            </p>
          )}
        </section>

        <section className="border-t border-borda py-5 text-xs leading-relaxed text-texto-2">
          <p><b className="text-texto">Garantia:</b> {os.garantia_dias} dias para os serviços e peças desta OS, contados a partir da data de entrega do aparelho. Não cobre queda, contato com líquido ou violação por terceiros.</p>
          <p className="mt-1">Acompanhe pela internet em <b>{window.location.origin}/acompanhar</b> com o número da OS e o seu CPF.</p>
        </section>

        <footer className="mt-10 grid grid-cols-2 gap-10 text-center text-xs text-texto-2">
          <div className="border-t border-texto pt-1">Assinatura do cliente</div>
          <div className="border-t border-texto pt-1">Zezinho Assistência</div>
        </footer>
      </article>
    </div>
  )
}
