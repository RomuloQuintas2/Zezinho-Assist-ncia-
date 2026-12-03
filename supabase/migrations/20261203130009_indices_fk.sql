-- =====================================================================
-- Migration 9: índices nas chaves estrangeiras
-- O PostgreSQL cria índice automático só para PK e UNIQUE, não para FK.
-- Sem índice, cada JOIN pela FK (e cada DELETE no lado "1") varre a tabela.
-- Pedido do Performance Advisor do Supabase. Não altera tabelas nem colunas.
-- (FKs que já são o primeiro campo de uma PK composta já têm índice.)
-- =====================================================================

CREATE INDEX IF NOT EXISTS idx_aparelho_cliente        ON aparelho (id_cliente);
CREATE INDEX IF NOT EXISTS idx_aparelho_modelo         ON aparelho (id_modelo);
CREATE INDEX IF NOT EXISTS idx_modelo_categoria        ON modelo (id_categoria);
CREATE INDEX IF NOT EXISTS idx_os_aparelho             ON ordem_servico (id_aparelho);
CREATE INDEX IF NOT EXISTS idx_os_atendente            ON ordem_servico (id_atendente);
CREATE INDEX IF NOT EXISTS idx_os_tecnico              ON ordem_servico (id_tecnico);
CREATE INDEX IF NOT EXISTS idx_os_servico_servico      ON os_servico (id_servico);
CREATE INDEX IF NOT EXISTS idx_os_peca_peca            ON os_peca (id_peca);
CREATE INDEX IF NOT EXISTS idx_historico_os            ON historico_status (id_os);
CREATE INDEX IF NOT EXISTS idx_historico_funcionario   ON historico_status (id_funcionario);
CREATE INDEX IF NOT EXISTS idx_pagamento_os            ON pagamento (id_os);
CREATE INDEX IF NOT EXISTS idx_peca_categoria          ON peca (id_categoria);
CREATE INDEX IF NOT EXISTS idx_peca_fornecedor         ON peca (id_fornecedor);
CREATE INDEX IF NOT EXISTS idx_tecnico_categoria_cat   ON tecnico_categoria (id_categoria);
