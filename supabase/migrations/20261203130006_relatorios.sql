-- =====================================================================
-- Migration 6: relatórios por período (DQL com JOIN, GROUP BY, SUM, AVG)
-- Mesmas consultas das views, mas filtradas pelo período escolhido na tela.
-- Rodam com as permissões de quem chama (SECURITY INVOKER, o padrão).
-- =====================================================================

-- RF33: faturamento por mês no período, separado em serviços e peças.
CREATE FUNCTION relatorio_faturamento(p_de DATE, p_ate DATE)
RETURNS TABLE (mes DATE, qtd_os BIGINT, servicos NUMERIC, pecas NUMERIC, total NUMERIC)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT date_trunc('month', os.data_entrega)::date,
         COUNT(*),
         SUM(t.total_servicos),
         SUM(t.total_pecas),
         SUM(t.valor_total)
    FROM ordem_servico os
    JOIN vw_os_totais t ON t.id_os = os.id_os
   WHERE os.status = 'ENTREGUE'
     AND os.data_entrega >= p_de
     AND os.data_entrega <  p_ate + 1
   GROUP BY 1
   ORDER BY 1;
$$;

-- RF34: produtividade por técnico no período (pela data de entrega).
CREATE FUNCTION relatorio_produtividade(p_de DATE, p_ate DATE)
RETURNS TABLE (id_funcionario INT, tecnico VARCHAR, os_concluidas BIGINT,
               tempo_medio_dias NUMERIC, faturado NUMERIC)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT f.id_funcionario,
         f.nome,
         COUNT(os.id_os),
         ROUND(AVG(EXTRACT(EPOCH FROM (os.data_entrega - os.data_entrada)) / 86400), 1),
         COALESCE(SUM(t.valor_total), 0)
    FROM funcionario f
    LEFT JOIN ordem_servico os
           ON os.id_tecnico = f.id_funcionario
          AND os.status = 'ENTREGUE'
          AND os.data_entrega >= p_de
          AND os.data_entrega <  p_ate + 1
    LEFT JOIN vw_os_totais t ON t.id_os = os.id_os
   WHERE f.cargo = 'TECNICO'
   GROUP BY f.id_funcionario, f.nome
   ORDER BY 3 DESC, 2;
$$;

-- Serviços mais realizados no período (pela data de entrada, OS não canceladas).
CREATE FUNCTION relatorio_servicos(p_de DATE, p_ate DATE)
RETURNS TABLE (id_servico INT, descricao VARCHAR, vezes BIGINT, faturado NUMERIC)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT s.id_servico, s.descricao,
         SUM(oss.quantidade),
         SUM(oss.quantidade * oss.valor_cobrado)
    FROM os_servico oss
    JOIN servico s        ON s.id_servico = oss.id_servico
    JOIN ordem_servico os ON os.id_os     = oss.id_os
   WHERE os.status <> 'CANCELADA'
     AND os.data_entrada >= p_de
     AND os.data_entrada <  p_ate + 1
   GROUP BY s.id_servico, s.descricao
   ORDER BY 3 DESC, 4 DESC;
$$;

-- Peças mais usadas no período (pela data de entrada, OS não canceladas).
CREATE FUNCTION relatorio_pecas(p_de DATE, p_ate DATE)
RETURNS TABLE (id_peca INT, nome VARCHAR, quantidade BIGINT, faturado NUMERIC, lucro_estimado NUMERIC)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT p.id_peca, p.nome,
         SUM(osp.quantidade),
         SUM(osp.quantidade * osp.valor_unitario),
         SUM(osp.quantidade * (osp.valor_unitario - p.preco_custo))
    FROM os_peca osp
    JOIN peca p           ON p.id_peca = osp.id_peca
    JOIN ordem_servico os ON os.id_os  = osp.id_os
   WHERE os.status <> 'CANCELADA'
     AND os.data_entrada >= p_de
     AND os.data_entrada <  p_ate + 1
   GROUP BY p.id_peca, p.nome
   ORDER BY 3 DESC, 4 DESC;
$$;
