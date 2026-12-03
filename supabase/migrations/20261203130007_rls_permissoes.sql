-- =====================================================================
-- Migration 7: segurança sem login (RLS + GRANT/REVOKE)
--
-- O protótipo não tem login: todo acesso usa a chave pública "anon".
-- Regras:
--   * RLS ligado em TODAS as tabelas;
--   * SELECT liberado em todas;
--   * INSERT/UPDATE direto só nas tabelas de cadastro;
--   * nenhum DELETE direto (exclusões passam por funções);
--   * OS, itens, histórico, pagamentos e estoque só mudam pelas funções RPC.
-- Atenção: sem login, qualquer pessoa com o link pode ler e alterar os
-- cadastros. Por isso o app usa somente dados fictícios.
-- =====================================================================

-- 1) Liga o RLS em todas as tabelas
ALTER TABLE categoria         ENABLE ROW LEVEL SECURITY;
ALTER TABLE marca             ENABLE ROW LEVEL SECURITY;
ALTER TABLE modelo            ENABLE ROW LEVEL SECURITY;
ALTER TABLE cliente           ENABLE ROW LEVEL SECURITY;
ALTER TABLE cliente_telefone  ENABLE ROW LEVEL SECURITY;
ALTER TABLE funcionario       ENABLE ROW LEVEL SECURITY;
ALTER TABLE tecnico_categoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE aparelho          ENABLE ROW LEVEL SECURITY;
ALTER TABLE servico           ENABLE ROW LEVEL SECURITY;
ALTER TABLE fornecedor        ENABLE ROW LEVEL SECURITY;
ALTER TABLE peca              ENABLE ROW LEVEL SECURITY;
ALTER TABLE ordem_servico     ENABLE ROW LEVEL SECURITY;
ALTER TABLE os_servico        ENABLE ROW LEVEL SECURITY;
ALTER TABLE os_peca           ENABLE ROW LEVEL SECURITY;
ALTER TABLE historico_status  ENABLE ROW LEVEL SECURITY;
ALTER TABLE pagamento         ENABLE ROW LEVEL SECURITY;

-- 2) Permissões de tabela (GRANT/REVOKE são DCL).
--    Começa tirando tudo e devolve só o necessário.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;

GRANT INSERT, UPDATE ON categoria, marca, modelo, cliente, aparelho, servico, fornecedor
  TO anon, authenticated;

-- Peça: pode cadastrar e editar, mas qtd_estoque NÃO pode ser alterada direto.
-- (GRANT por coluna: o UPDATE vale só para as colunas listadas.)
GRANT INSERT ON peca TO anon, authenticated;
GRANT UPDATE (nome, id_categoria, id_fornecedor, preco_custo, preco_venda, estoque_minimo)
  ON peca TO anon, authenticated;

-- 3) Políticas de RLS
DO $$
DECLARE
  t TEXT;
BEGIN
  -- Leitura em todas as tabelas
  FOREACH t IN ARRAY ARRAY['categoria','marca','modelo','cliente','cliente_telefone','funcionario',
                           'tecnico_categoria','aparelho','servico','fornecedor','peca','ordem_servico',
                           'os_servico','os_peca','historico_status','pagamento'] LOOP
    EXECUTE format('CREATE POLICY leitura_publica ON %I FOR SELECT TO anon, authenticated USING (true)', t);
  END LOOP;

  -- Inclusão e alteração só nas tabelas de cadastro
  FOREACH t IN ARRAY ARRAY['categoria','marca','modelo','cliente','aparelho','servico','fornecedor','peca'] LOOP
    EXECUTE format('CREATE POLICY cadastro_inserir ON %I FOR INSERT TO anon, authenticated WITH CHECK (true)', t);
    EXECUTE format('CREATE POLICY cadastro_alterar ON %I FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

-- 4) Funções internas (prefixo _) não ficam disponíveis para o app
REVOKE EXECUTE ON FUNCTION _brl(NUMERIC)        FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION _os_editavel(INT)    FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION _exigir_funcionario(INT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION _exigir_tecnico(INT) FROM PUBLIC, anon, authenticated;

-- 5) Views: só leitura
REVOKE ALL ON vw_os_totais, vw_os_painel, vw_pecas_estoque_baixo, vw_faturamento_mensal,
              vw_produtividade_tecnico, vw_servicos_mais_realizados, vw_pecas_mais_usadas,
              vw_painel_indicadores, vw_os_por_status FROM anon, authenticated;
GRANT SELECT ON vw_os_totais, vw_os_painel, vw_pecas_estoque_baixo, vw_faturamento_mensal,
                vw_produtividade_tecnico, vw_servicos_mais_realizados, vw_pecas_mais_usadas,
                vw_painel_indicadores, vw_os_por_status TO anon, authenticated;
