-- =====================================================================
-- Migration 2: VIEWS de leitura (DQL)
-- Todas usam security_invoker = true: a view roda com as permissões de
-- quem consulta, então as políticas de RLS das tabelas continuam valendo.
-- =====================================================================

-- Fuso horário da loja (Garanhuns/PE). Faz CURRENT_DATE e date_trunc('month')
-- usarem o dia de Pernambuco, e não o de Londres (UTC).
ALTER DATABASE postgres SET timezone TO 'America/Recife';
SET timezone TO 'America/Recife';

-- ---------------------------------------------------------------------
-- RF14, RF29 (DQL): total da OS, valor pago e saldo.
-- O total NUNCA é armazenado (3FN: é um dado derivado). É sempre calculado
-- com SUM sobre os itens da OS. Subconsultas agrupadas evitam que o JOIN
-- de serviços com peças multiplique as linhas.
-- ---------------------------------------------------------------------
CREATE VIEW vw_os_totais WITH (security_invoker = true) AS
SELECT os.id_os,
       COALESCE(s.total, 0)                                         AS total_servicos,
       COALESCE(p.total, 0)                                         AS total_pecas,
       COALESCE(s.total, 0) + COALESCE(p.total, 0)                  AS valor_total,
       COALESCE(pg.pago, 0)                                         AS valor_pago,
       COALESCE(s.total, 0) + COALESCE(p.total, 0) - COALESCE(pg.pago, 0) AS saldo
FROM ordem_servico os
LEFT JOIN (SELECT id_os, SUM(quantidade * valor_cobrado)  AS total FROM os_servico GROUP BY id_os) s  ON s.id_os  = os.id_os
LEFT JOIN (SELECT id_os, SUM(quantidade * valor_unitario) AS total FROM os_peca    GROUP BY id_os) p  ON p.id_os  = os.id_os
LEFT JOIN (SELECT id_os, SUM(valor) AS pago                FROM pagamento  GROUP BY id_os) pg ON pg.id_os = os.id_os;

COMMENT ON VIEW vw_os_totais IS 'RF14/RF29: total (serviços + peças), pago e saldo de cada OS, calculados com SUM';

-- ---------------------------------------------------------------------
-- RF20 (DQL): painel de OS com cliente, aparelho, marca, modelo, categoria,
-- técnico, atendente, totais e indicador de atraso. Base da lista de OS.
-- ---------------------------------------------------------------------
CREATE VIEW vw_os_painel WITH (security_invoker = true) AS
SELECT os.id_os,
       os.data_entrada,
       os.status,
       os.previsao_entrega,
       os.data_aprovacao,
       os.data_entrega,
       os.garantia_dias,
       os.defeito_relatado,
       c.id_cliente,
       c.nome       AS cliente,
       c.cpf,
       a.id_aparelho,
       ma.nome || ' ' || mo.nome AS aparelho,
       ma.nome      AS marca,
       mo.nome      AS modelo,
       cat.id_categoria,
       cat.nome     AS categoria,
       os.id_tecnico,
       tec.nome     AS tecnico,
       os.id_atendente,
       ate.nome     AS atendente,
       (os.previsao_entrega < CURRENT_DATE
        AND os.status NOT IN ('PRONTA','ENTREGUE','CANCELADA')) AS atrasada,
       t.valor_total,
       t.valor_pago,
       t.saldo
FROM ordem_servico os
JOIN aparelho a          ON a.id_aparelho     = os.id_aparelho
JOIN cliente c           ON c.id_cliente      = a.id_cliente
JOIN modelo mo           ON mo.id_modelo      = a.id_modelo
JOIN marca ma            ON ma.id_marca       = mo.id_marca
JOIN categoria cat       ON cat.id_categoria  = mo.id_categoria
JOIN funcionario ate     ON ate.id_funcionario = os.id_atendente
LEFT JOIN funcionario tec ON tec.id_funcionario = os.id_tecnico
JOIN vw_os_totais t      ON t.id_os = os.id_os;

COMMENT ON VIEW vw_os_painel IS 'RF20: OS com cliente, aparelho, categoria, técnico, totais e atraso';

-- ---------------------------------------------------------------------
-- RF26 (DQL): peças com estoque igual ou abaixo do mínimo.
-- ---------------------------------------------------------------------
CREATE VIEW vw_pecas_estoque_baixo WITH (security_invoker = true) AS
SELECT p.id_peca, p.nome, cat.nome AS categoria, f.nome AS fornecedor,
       p.qtd_estoque, p.estoque_minimo,
       p.estoque_minimo - p.qtd_estoque + 1 AS sugestao_compra
FROM peca p
JOIN categoria cat     ON cat.id_categoria = p.id_categoria
LEFT JOIN fornecedor f ON f.id_fornecedor  = p.id_fornecedor
WHERE p.qtd_estoque <= p.estoque_minimo
ORDER BY p.qtd_estoque - p.estoque_minimo, p.nome;

COMMENT ON VIEW vw_pecas_estoque_baixo IS 'RF26: peças com qtd_estoque <= estoque_minimo';

-- ---------------------------------------------------------------------
-- RF33 (DQL): faturamento por mês, separado em serviços e peças.
-- Considera as OS ENTREGUES, pelo mês da data de entrega.
-- ---------------------------------------------------------------------
CREATE VIEW vw_faturamento_mensal WITH (security_invoker = true) AS
SELECT date_trunc('month', os.data_entrega)::date AS mes,
       COUNT(*)                                   AS qtd_os,
       SUM(t.total_servicos)                      AS servicos,
       SUM(t.total_pecas)                         AS pecas,
       SUM(t.valor_total)                         AS total
FROM ordem_servico os
JOIN vw_os_totais t ON t.id_os = os.id_os
WHERE os.status = 'ENTREGUE'
GROUP BY date_trunc('month', os.data_entrega)
ORDER BY mes;

COMMENT ON VIEW vw_faturamento_mensal IS 'RF33: faturamento mensal (serviços x peças) das OS entregues';

-- ---------------------------------------------------------------------
-- RF34 (DQL): produtividade por técnico (todo o histórico).
-- Tempo médio de reparo = média de (data_entrega - data_entrada), em dias.
-- ---------------------------------------------------------------------
CREATE VIEW vw_produtividade_tecnico WITH (security_invoker = true) AS
SELECT f.id_funcionario,
       f.nome AS tecnico,
       COUNT(os.id_os) FILTER (WHERE os.status = 'ENTREGUE')                       AS os_concluidas,
       COUNT(os.id_os) FILTER (WHERE os.status NOT IN ('ENTREGUE','CANCELADA'))    AS os_em_andamento,
       ROUND(AVG(EXTRACT(EPOCH FROM (os.data_entrega - os.data_entrada)) / 86400)
             FILTER (WHERE os.status = 'ENTREGUE'), 1)                            AS tempo_medio_dias
FROM funcionario f
LEFT JOIN ordem_servico os ON os.id_tecnico = f.id_funcionario
WHERE f.cargo = 'TECNICO'
GROUP BY f.id_funcionario, f.nome
ORDER BY os_concluidas DESC;

COMMENT ON VIEW vw_produtividade_tecnico IS 'RF34: OS concluídas, em andamento e tempo médio de reparo por técnico';

-- ---------------------------------------------------------------------
-- RF33 (DQL): serviços mais realizados (OS não canceladas).
-- ---------------------------------------------------------------------
CREATE VIEW vw_servicos_mais_realizados WITH (security_invoker = true) AS
SELECT s.id_servico, s.descricao,
       SUM(oss.quantidade)                     AS vezes,
       SUM(oss.quantidade * oss.valor_cobrado) AS faturado
FROM os_servico oss
JOIN servico s        ON s.id_servico = oss.id_servico
JOIN ordem_servico os ON os.id_os     = oss.id_os
WHERE os.status <> 'CANCELADA'
GROUP BY s.id_servico, s.descricao
ORDER BY vezes DESC, faturado DESC;

COMMENT ON VIEW vw_servicos_mais_realizados IS 'Serviços mais realizados (exclui OS canceladas)';

-- ---------------------------------------------------------------------
-- RF24 (DQL): peças mais usadas (OS não canceladas).
-- ---------------------------------------------------------------------
CREATE VIEW vw_pecas_mais_usadas WITH (security_invoker = true) AS
SELECT p.id_peca, p.nome,
       SUM(osp.quantidade)                      AS quantidade,
       SUM(osp.quantidade * osp.valor_unitario) AS faturado,
       SUM(osp.quantidade * (osp.valor_unitario - p.preco_custo)) AS lucro_estimado
FROM os_peca osp
JOIN peca p           ON p.id_peca = osp.id_peca
JOIN ordem_servico os ON os.id_os  = osp.id_os
WHERE os.status <> 'CANCELADA'
GROUP BY p.id_peca, p.nome
ORDER BY quantidade DESC, faturado DESC;

COMMENT ON VIEW vw_pecas_mais_usadas IS 'Peças mais usadas (exclui OS canceladas)';

-- ---------------------------------------------------------------------
-- RF35 (DQL): indicadores do painel inicial, uma linha só.
-- Cada coluna é uma subconsulta de agregação (COUNT / SUM).
-- ---------------------------------------------------------------------
CREATE VIEW vw_painel_indicadores WITH (security_invoker = true) AS
SELECT
  (SELECT COUNT(*) FROM ordem_servico
    WHERE status NOT IN ('ENTREGUE','CANCELADA'))                         AS os_abertas,
  (SELECT COUNT(*) FROM ordem_servico
    WHERE previsao_entrega < CURRENT_DATE
      AND status NOT IN ('PRONTA','ENTREGUE','CANCELADA'))                AS os_atrasadas,
  (SELECT COUNT(*) FROM ordem_servico WHERE status = 'PRONTA')            AS os_prontas,
  (SELECT COUNT(*) FROM peca WHERE qtd_estoque <= estoque_minimo)         AS pecas_estoque_baixo,
  (SELECT COALESCE(SUM(t.valor_total), 0)
     FROM ordem_servico os JOIN vw_os_totais t ON t.id_os = os.id_os
    WHERE os.status = 'ENTREGUE'
      AND os.data_entrega >= date_trunc('month', now()))                  AS faturamento_mes,
  (SELECT COALESCE(SUM(valor), 0) FROM pagamento
    WHERE data_pagamento >= date_trunc('month', now()))                   AS recebido_mes;

COMMENT ON VIEW vw_painel_indicadores IS 'RF35: indicadores do painel (OS abertas, atrasadas, estoque baixo, faturamento do mês)';

-- RF35 (DQL): OS abertas agrupadas por status (GROUP BY)
CREATE VIEW vw_os_por_status WITH (security_invoker = true) AS
SELECT status, COUNT(*) AS quantidade
FROM ordem_servico
WHERE status NOT IN ('ENTREGUE','CANCELADA')
GROUP BY status
ORDER BY status;

COMMENT ON VIEW vw_os_por_status IS 'RF35: quantidade de OS em andamento por status (GROUP BY)';
