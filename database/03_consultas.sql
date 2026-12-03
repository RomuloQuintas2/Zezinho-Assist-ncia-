-- =====================================================================
-- Zezinho Assistência: consultas SQL do sistema (PostgreSQL / Supabase)
-- Banco de Dados I (2026.2), IFPE Garanhuns, Prof. Paulo Perris
-- Aluno: Rômulo Fernando Ferreira Quintas
--
-- Todas podem ser coladas no SQL Editor do Supabase.
-- O app usa as mesmas consultas, guardadas no banco como VIEWS e FUNÇÕES
-- (supabase/migrations/). Aqui elas aparecem "por extenso" para estudo.
--
--   DQL = consulta (SELECT)      DML = INSERT / UPDATE / DELETE
--   DDL = CREATE / ALTER          DTL = BEGIN / COMMIT / ROLLBACK
-- =====================================================================


-- =====================================================================
-- PARTE 1: DQL usada nas telas
-- =====================================================================

-- 1) RF20: lista de OS em andamento com cliente, aparelho e técnico (JOIN de 6 tabelas)
--    No app: view vw_os_painel (tela Ordens de serviço).
SELECT os.id_os,
       c.nome                       AS cliente,
       ma.nome || ' ' || mo.nome    AS aparelho,
       cat.nome                     AS categoria,
       os.status,
       f.nome                       AS tecnico,
       os.previsao_entrega,
       (os.previsao_entrega < CURRENT_DATE
        AND os.status NOT IN ('PRONTA','ENTREGUE','CANCELADA')) AS atrasada
FROM ordem_servico os
JOIN aparelho  a        ON a.id_aparelho   = os.id_aparelho
JOIN cliente   c        ON c.id_cliente    = a.id_cliente
JOIN modelo    mo       ON mo.id_modelo    = a.id_modelo
JOIN marca     ma       ON ma.id_marca     = mo.id_marca
JOIN categoria cat      ON cat.id_categoria = mo.id_categoria
LEFT JOIN funcionario f ON f.id_funcionario = os.id_tecnico   -- LEFT: OS pode estar sem técnico
WHERE os.status NOT IN ('ENTREGUE','CANCELADA')
ORDER BY os.data_entrada;

-- 2) RF14 / RF29: total da OS (serviços + peças), valor pago e saldo.
--    O total NUNCA é gravado (seria dado derivado, quebra a 3FN): é calculado com SUM.
--    No app: view vw_os_totais.
SELECT os.id_os,
       COALESCE(s.total, 0)                                         AS total_servicos,
       COALESCE(p.total, 0)                                         AS total_pecas,
       COALESCE(s.total, 0) + COALESCE(p.total, 0)                  AS valor_total,
       COALESCE(pg.pago, 0)                                         AS valor_pago,
       COALESCE(s.total, 0) + COALESCE(p.total, 0) - COALESCE(pg.pago, 0) AS saldo
FROM ordem_servico os
LEFT JOIN (SELECT id_os, SUM(quantidade * valor_cobrado)  AS total FROM os_servico GROUP BY id_os) s  ON s.id_os  = os.id_os
LEFT JOIN (SELECT id_os, SUM(quantidade * valor_unitario) AS total FROM os_peca    GROUP BY id_os) p  ON p.id_os  = os.id_os
LEFT JOIN (SELECT id_os, SUM(valor)                      AS pago  FROM pagamento  GROUP BY id_os) pg ON pg.id_os = os.id_os
ORDER BY os.id_os;

-- 3) RF26: peças com estoque no mínimo ou abaixo, com sugestão de compra.
--    No app: view vw_pecas_estoque_baixo (Início e Estoque).
SELECT p.nome, cat.nome AS categoria, f.nome AS fornecedor,
       p.qtd_estoque, p.estoque_minimo,
       p.estoque_minimo - p.qtd_estoque + 1 AS sugestao_compra
FROM peca p
JOIN categoria cat     ON cat.id_categoria = p.id_categoria
LEFT JOIN fornecedor f ON f.id_fornecedor  = p.id_fornecedor
WHERE p.qtd_estoque <= p.estoque_minimo
ORDER BY p.qtd_estoque - p.estoque_minimo, p.nome;

-- 4) RF31 / RNF04: linha do tempo de uma OS para o cliente (só se nº da OS e CPF baterem).
--    No app: função consultar_os(p_id_os, p_cpf), página /acompanhar.
SELECT h.data_hora, h.status, h.observacao
FROM historico_status h
JOIN ordem_servico os ON os.id_os = h.id_os
JOIN aparelho a       ON a.id_aparelho = os.id_aparelho
JOIN cliente c        ON c.id_cliente = a.id_cliente
WHERE os.id_os = 1 AND c.cpf = '11122233344'
ORDER BY h.data_hora;

-- 5) RF21 / RN06: o aparelho 5 está na garantia? A garantia conta a partir da ENTREGA.
--    No app: função verificar_garantia(p_id_aparelho), tela Nova OS.
SELECT os.id_os,
       os.data_entrega,
       (os.data_entrega::date + os.garantia_dias)                AS garantia_ate,
       (os.data_entrega::date + os.garantia_dias) - CURRENT_DATE AS dias_restantes
FROM ordem_servico os
WHERE os.id_aparelho = 5
  AND os.status = 'ENTREGUE'
  AND os.data_entrega::date + os.garantia_dias >= CURRENT_DATE;

-- 6) RF12: técnicos sugeridos para a categoria 1 (Celular): primeiro quem atende a
--    categoria (tecnico_categoria), depois quem tem menos OS em andamento.
--    No app: função tecnicos_da_categoria(p_id_categoria).
SELECT f.id_funcionario, f.nome,
       EXISTS (SELECT 1 FROM tecnico_categoria tc
                WHERE tc.id_funcionario = f.id_funcionario AND tc.id_categoria = 1) AS atende_categoria,
       (SELECT COUNT(*) FROM ordem_servico os
         WHERE os.id_tecnico = f.id_funcionario
           AND os.status NOT IN ('ENTREGUE','CANCELADA'))                          AS os_em_andamento
FROM funcionario f
WHERE f.cargo = 'TECNICO' AND f.ativo
ORDER BY atende_categoria DESC, os_em_andamento, f.nome;


-- =====================================================================
-- PARTE 2: DQL do painel inicial (RF35)
-- =====================================================================

-- 7) Indicadores em uma linha só (subconsultas escalares). No app: vw_painel_indicadores.
SELECT
  (SELECT COUNT(*) FROM ordem_servico WHERE status NOT IN ('ENTREGUE','CANCELADA'))      AS os_abertas,
  (SELECT COUNT(*) FROM ordem_servico
    WHERE previsao_entrega < CURRENT_DATE
      AND status NOT IN ('PRONTA','ENTREGUE','CANCELADA'))                               AS os_atrasadas,
  (SELECT COUNT(*) FROM ordem_servico WHERE status = 'PRONTA')                           AS os_prontas,
  (SELECT COUNT(*) FROM peca WHERE qtd_estoque <= estoque_minimo)                        AS pecas_estoque_baixo,
  (SELECT COALESCE(SUM(t.valor_total), 0)
     FROM ordem_servico os JOIN vw_os_totais t ON t.id_os = os.id_os
    WHERE os.status = 'ENTREGUE' AND os.data_entrega >= date_trunc('month', now()))      AS faturamento_mes,
  (SELECT COALESCE(SUM(valor), 0) FROM pagamento
    WHERE data_pagamento >= date_trunc('month', now()))                                  AS recebido_mes;

-- 8) OS em andamento por status (GROUP BY). No app: vw_os_por_status.
SELECT status, COUNT(*) AS quantidade
FROM ordem_servico
WHERE status NOT IN ('ENTREGUE','CANCELADA')
GROUP BY status
ORDER BY status;

-- 9) Últimas 8 OS abertas (ORDER BY + LIMIT).
SELECT id_os, data_entrada, status, cliente, aparelho, valor_total
FROM vw_os_painel
ORDER BY id_os DESC
LIMIT 8;


-- =====================================================================
-- PARTE 3: DQL dos relatórios (RF33, RF34), período de exemplo: últimos 90 dias
-- No app: funções relatorio_faturamento / _produtividade / _servicos / _pecas(p_de, p_ate)
-- =====================================================================

-- 10) RF33: faturamento por mês, separado em serviços e peças (OS entregues).
SELECT date_trunc('month', os.data_entrega)::date AS mes,
       COUNT(*)              AS qtd_os,
       SUM(t.total_servicos) AS servicos,
       SUM(t.total_pecas)    AS pecas,
       SUM(t.valor_total)    AS total
FROM ordem_servico os
JOIN vw_os_totais t ON t.id_os = os.id_os
WHERE os.status = 'ENTREGUE'
  AND os.data_entrega >= CURRENT_DATE - 90
GROUP BY 1
ORDER BY 1;

-- 11) RF34: produtividade por técnico: OS concluídas e tempo médio de reparo em dias.
SELECT f.nome AS tecnico,
       COUNT(os.id_os) AS os_concluidas,
       ROUND(AVG(EXTRACT(EPOCH FROM (os.data_entrega - os.data_entrada)) / 86400), 1) AS tempo_medio_dias,
       COALESCE(SUM(t.valor_total), 0) AS faturado
FROM funcionario f
LEFT JOIN ordem_servico os ON os.id_tecnico = f.id_funcionario
                          AND os.status = 'ENTREGUE'
                          AND os.data_entrega >= CURRENT_DATE - 90
LEFT JOIN vw_os_totais t   ON t.id_os = os.id_os
WHERE f.cargo = 'TECNICO'
GROUP BY f.id_funcionario, f.nome
ORDER BY os_concluidas DESC, tecnico;

-- 12) Serviços mais realizados (sem OS canceladas).
SELECT s.descricao,
       SUM(oss.quantidade)                     AS vezes,
       SUM(oss.quantidade * oss.valor_cobrado) AS faturado
FROM os_servico oss
JOIN servico s        ON s.id_servico = oss.id_servico
JOIN ordem_servico os ON os.id_os     = oss.id_os
WHERE os.status <> 'CANCELADA' AND os.data_entrada >= CURRENT_DATE - 90
GROUP BY s.id_servico, s.descricao
ORDER BY vezes DESC, faturado DESC;

-- 13) Peças mais usadas e lucro estimado (preço praticado menos custo atual).
SELECT p.nome,
       SUM(osp.quantidade)                                        AS quantidade,
       SUM(osp.quantidade * osp.valor_unitario)                   AS faturado,
       SUM(osp.quantidade * (osp.valor_unitario - p.preco_custo)) AS lucro_estimado
FROM os_peca osp
JOIN peca p           ON p.id_peca = osp.id_peca
JOIN ordem_servico os ON os.id_os  = osp.id_os
WHERE os.status <> 'CANCELADA' AND os.data_entrada >= CURRENT_DATE - 90
GROUP BY p.id_peca, p.nome
ORDER BY quantidade DESC, faturado DESC;


-- =====================================================================
-- PARTE 4: DML de exemplo (cadastros)
-- =====================================================================

-- 14) INSERT: nova marca e novo modelo (RF09).
INSERT INTO marca (nome) VALUES ('Motorola');
INSERT INTO modelo (nome, id_marca, id_categoria)
VALUES ('Moto G84', (SELECT id_marca FROM marca WHERE nome = 'Motorola'), 1);

-- 15) UPDATE: reajuste de 10% no valor base de um serviço (RF22).
--     As OS antigas NÃO mudam, porque guardam o valor cobrado (RN04).
UPDATE servico SET valor_base = ROUND(valor_base * 1.10, 2) WHERE descricao = 'Troca de tela';

-- 16) DELETE: apagar o modelo criado acima (só funciona se nenhum aparelho usar o modelo: FK).
DELETE FROM modelo WHERE nome = 'Moto G84';
DELETE FROM marca  WHERE nome = 'Motorola';


-- =====================================================================
-- PARTE 5: DTL (transações): o que as funções do app fazem por dentro
--
-- No Supabase, o app chama funções PL/pgSQL (ex.: adicionar_peca_os) por RPC.
-- Cada chamada roda INTEIRA dentro de uma transação: se der RAISE EXCEPTION,
-- o PostgreSQL faz ROLLBACK de tudo. Abaixo está o equivalente "manual".
-- =====================================================================

-- 17) Adicionar 1 peça à OS 21 com baixa de estoque (RF24, RN04, RN05). Caminho feliz: COMMIT.
BEGIN;
  -- baixa o estoque só se houver quantidade (a condição no WHERE evita estoque negativo)
  UPDATE peca SET qtd_estoque = qtd_estoque - 1
   WHERE id_peca = 4 AND qtd_estoque >= 1;
  -- copia o preço de venda ATUAL para a OS (RN04)
  INSERT INTO os_peca (id_os, id_peca, quantidade, valor_unitario)
  SELECT 21, 4, 1, preco_venda FROM peca WHERE id_peca = 4;
COMMIT;

-- 18) Mesma operação, mas sem estoque: desfaz tudo com ROLLBACK.
BEGIN;
  UPDATE peca SET qtd_estoque = qtd_estoque - 99 WHERE id_peca = 4 AND qtd_estoque >= 99;
  -- "UPDATE 0": nenhuma linha atendeu ao WHERE, ou seja, não há estoque.
  -- A função adicionar_peca_os() faz RAISE EXCEPTION aqui; manualmente, desfazemos:
ROLLBACK;

-- 19) Mudar status e registrar histórico na MESMA transação (RF16, RF17).
--     Ou as duas coisas acontecem, ou nenhuma.
BEGIN;
  UPDATE ordem_servico SET status = 'APROVADA', data_aprovacao = now() WHERE id_os = 23;
  INSERT INTO historico_status (id_os, id_funcionario, status, observacao)
  VALUES (23, 2, 'APROVADA', 'Cliente aprovou por telefone');
COMMIT;

-- 20) SAVEPOINT: desfazer só parte da transação.
BEGIN;
  INSERT INTO pagamento (id_os, valor, forma) VALUES (23, 50.00, 'PIX');
  SAVEPOINT antes_do_segundo;
  INSERT INTO pagamento (id_os, valor, forma) VALUES (23, -10.00, 'PIX'); -- erro: CHECK (valor > 0)
  ROLLBACK TO SAVEPOINT antes_do_segundo;   -- volta ao ponto salvo; a transação continua válida
COMMIT;                                     -- o primeiro pagamento fica gravado

-- Observação: os exemplos 17 a 20 ALTERAM dados. Rode num banco de teste ou recarregue
-- o seed (supabase/seed.sql) depois. Pelo app, a demonstração segura é a função
-- demonstrar_rollback(), na tela Banco de dados > Consultas SQL.
