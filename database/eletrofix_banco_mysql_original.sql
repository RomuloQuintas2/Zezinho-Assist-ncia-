-- =====================================================================
-- EletroFix — Sistema de Gestão de Assistência Técnica de Eletrônicos
-- Disciplina: Banco de Dados I (2026.2) — Prof. Paulo Perris — IFPE Garanhuns
-- Aluno: Rômulo Fernando Ferreira Quintas
-- SGBD: MySQL 8 (testado também em MariaDB)
-- Banco normalizado até a 3ª Forma Normal (3FN)
-- =====================================================================

DROP DATABASE IF EXISTS eletrofix;
CREATE DATABASE eletrofix CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE eletrofix;

-- ---------------------------------------------------------------------
-- Tabelas de apoio (catálogo)
-- ---------------------------------------------------------------------
CREATE TABLE categoria (
    id_categoria   INT AUTO_INCREMENT PRIMARY KEY,
    nome           VARCHAR(40) NOT NULL UNIQUE            -- Celular, Computador, Notebook, Videogame...
);

CREATE TABLE marca (
    id_marca       INT AUTO_INCREMENT PRIMARY KEY,
    nome           VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE modelo (
    id_modelo      INT AUTO_INCREMENT PRIMARY KEY,
    nome           VARCHAR(80) NOT NULL,
    id_marca       INT NOT NULL,
    id_categoria   INT NOT NULL,
    CONSTRAINT uq_modelo UNIQUE (id_marca, nome),
    CONSTRAINT fk_modelo_marca     FOREIGN KEY (id_marca)     REFERENCES marca(id_marca),
    CONSTRAINT fk_modelo_categoria FOREIGN KEY (id_categoria) REFERENCES categoria(id_categoria)
);

-- ---------------------------------------------------------------------
-- Pessoas
-- ---------------------------------------------------------------------
CREATE TABLE cliente (
    id_cliente     INT AUTO_INCREMENT PRIMARY KEY,
    nome           VARCHAR(100) NOT NULL,
    cpf            CHAR(11)     NOT NULL UNIQUE,
    email          VARCHAR(120),
    logradouro     VARCHAR(120),                          -- atributo composto Endereço
    numero         VARCHAR(10),
    bairro         VARCHAR(60),
    cidade         VARCHAR(60),
    uf             CHAR(2),
    data_cadastro  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Atributo multivalorado Telefone do cliente
CREATE TABLE cliente_telefone (
    id_cliente     INT NOT NULL,
    telefone       VARCHAR(15) NOT NULL,
    PRIMARY KEY (id_cliente, telefone),
    CONSTRAINT fk_tel_cliente FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente) ON DELETE CASCADE
);

CREATE TABLE funcionario (
    id_funcionario INT AUTO_INCREMENT PRIMARY KEY,
    nome           VARCHAR(100) NOT NULL,
    cpf            CHAR(11)     NOT NULL UNIQUE,
    email          VARCHAR(120) NOT NULL UNIQUE,          -- login no sistema
    senha_hash     VARCHAR(255) NOT NULL,
    telefone       VARCHAR(15),
    cargo          ENUM('GERENTE','ATENDENTE','TECNICO') NOT NULL,
    ativo          BOOLEAN NOT NULL DEFAULT TRUE
);

-- N:N — quais categorias de aparelho cada técnico atende
CREATE TABLE tecnico_categoria (
    id_funcionario INT NOT NULL,
    id_categoria   INT NOT NULL,
    PRIMARY KEY (id_funcionario, id_categoria),
    CONSTRAINT fk_tc_funcionario FOREIGN KEY (id_funcionario) REFERENCES funcionario(id_funcionario),
    CONSTRAINT fk_tc_categoria   FOREIGN KEY (id_categoria)   REFERENCES categoria(id_categoria)
);

-- ---------------------------------------------------------------------
-- Aparelhos
-- ---------------------------------------------------------------------
CREATE TABLE aparelho (
    id_aparelho    INT AUTO_INCREMENT PRIMARY KEY,
    id_cliente     INT NOT NULL,
    id_modelo      INT NOT NULL,
    numero_serie   VARCHAR(40),                           -- nº de série ou IMEI
    cor            VARCHAR(30),
    observacoes    VARCHAR(255),
    CONSTRAINT fk_aparelho_cliente FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente),
    CONSTRAINT fk_aparelho_modelo  FOREIGN KEY (id_modelo)  REFERENCES modelo(id_modelo)
);

-- ---------------------------------------------------------------------
-- Catálogo de serviços, fornecedores e peças
-- ---------------------------------------------------------------------
CREATE TABLE servico (
    id_servico     INT AUTO_INCREMENT PRIMARY KEY,
    descricao      VARCHAR(100) NOT NULL UNIQUE,
    valor_base     DECIMAL(10,2) NOT NULL CHECK (valor_base >= 0),
    prazo_dias     INT NOT NULL DEFAULT 3 CHECK (prazo_dias >= 0)
);

CREATE TABLE fornecedor (
    id_fornecedor  INT AUTO_INCREMENT PRIMARY KEY,
    nome           VARCHAR(100) NOT NULL,
    cnpj           CHAR(14) UNIQUE,
    telefone       VARCHAR(15),
    email          VARCHAR(120)
);

CREATE TABLE peca (
    id_peca        INT AUTO_INCREMENT PRIMARY KEY,
    nome           VARCHAR(100) NOT NULL,
    id_categoria   INT NOT NULL,
    id_fornecedor  INT,
    preco_custo    DECIMAL(10,2) NOT NULL CHECK (preco_custo >= 0),
    preco_venda    DECIMAL(10,2) NOT NULL CHECK (preco_venda >= 0),
    qtd_estoque    INT NOT NULL DEFAULT 0 CHECK (qtd_estoque >= 0),
    estoque_minimo INT NOT NULL DEFAULT 1 CHECK (estoque_minimo >= 0),
    CONSTRAINT fk_peca_categoria  FOREIGN KEY (id_categoria)  REFERENCES categoria(id_categoria),
    CONSTRAINT fk_peca_fornecedor FOREIGN KEY (id_fornecedor) REFERENCES fornecedor(id_fornecedor)
);

-- ---------------------------------------------------------------------
-- Ordem de serviço e itens
-- ---------------------------------------------------------------------
CREATE TABLE ordem_servico (
    id_os             INT AUTO_INCREMENT PRIMARY KEY,
    id_aparelho       INT NOT NULL,
    id_atendente      INT NOT NULL,                       -- quem abriu a OS
    id_tecnico        INT,                                -- técnico responsável (pode ser definido depois)
    data_entrada      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    defeito_relatado  VARCHAR(500) NOT NULL,
    acessorios        VARCHAR(255),                       -- carregador, capa, controle...
    diagnostico       VARCHAR(500),
    status            ENUM('ABERTA','EM_DIAGNOSTICO','AGUARDANDO_APROVACAO','APROVADA',
                           'EM_REPARO','AGUARDANDO_PECA','PRONTA','ENTREGUE','CANCELADA')
                      NOT NULL DEFAULT 'ABERTA',
    data_aprovacao    DATETIME,
    previsao_entrega  DATE,
    data_entrega      DATETIME,
    garantia_dias     INT NOT NULL DEFAULT 90 CHECK (garantia_dias >= 0),
    CONSTRAINT fk_os_aparelho  FOREIGN KEY (id_aparelho)  REFERENCES aparelho(id_aparelho),
    CONSTRAINT fk_os_atendente FOREIGN KEY (id_atendente) REFERENCES funcionario(id_funcionario),
    CONSTRAINT fk_os_tecnico   FOREIGN KEY (id_tecnico)   REFERENCES funcionario(id_funcionario)
);

-- N:N OS x Serviço (valor cobrado no momento da OS)
CREATE TABLE os_servico (
    id_os          INT NOT NULL,
    id_servico     INT NOT NULL,
    quantidade     INT NOT NULL DEFAULT 1 CHECK (quantidade > 0),
    valor_cobrado  DECIMAL(10,2) NOT NULL CHECK (valor_cobrado >= 0),
    PRIMARY KEY (id_os, id_servico),
    CONSTRAINT fk_oss_os      FOREIGN KEY (id_os)      REFERENCES ordem_servico(id_os) ON DELETE CASCADE,
    CONSTRAINT fk_oss_servico FOREIGN KEY (id_servico) REFERENCES servico(id_servico)
);

-- N:N OS x Peça (preço da peça no momento da OS)
CREATE TABLE os_peca (
    id_os          INT NOT NULL,
    id_peca        INT NOT NULL,
    quantidade     INT NOT NULL DEFAULT 1 CHECK (quantidade > 0),
    valor_unitario DECIMAL(10,2) NOT NULL CHECK (valor_unitario >= 0),
    PRIMARY KEY (id_os, id_peca),
    CONSTRAINT fk_osp_os   FOREIGN KEY (id_os)   REFERENCES ordem_servico(id_os) ON DELETE CASCADE,
    CONSTRAINT fk_osp_peca FOREIGN KEY (id_peca) REFERENCES peca(id_peca)
);

-- Linha do tempo de status da OS (consultada pelo cliente)
CREATE TABLE historico_status (
    id_historico   INT AUTO_INCREMENT PRIMARY KEY,
    id_os          INT NOT NULL,
    id_funcionario INT NOT NULL,
    status         ENUM('ABERTA','EM_DIAGNOSTICO','AGUARDANDO_APROVACAO','APROVADA',
                        'EM_REPARO','AGUARDANDO_PECA','PRONTA','ENTREGUE','CANCELADA') NOT NULL,
    data_hora      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    observacao     VARCHAR(255),
    CONSTRAINT fk_hist_os          FOREIGN KEY (id_os)          REFERENCES ordem_servico(id_os) ON DELETE CASCADE,
    CONSTRAINT fk_hist_funcionario FOREIGN KEY (id_funcionario) REFERENCES funcionario(id_funcionario)
);

-- 1:N — uma OS pode ter vários pagamentos (sinal + restante)
CREATE TABLE pagamento (
    id_pagamento   INT AUTO_INCREMENT PRIMARY KEY,
    id_os          INT NOT NULL,
    data_pagamento DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    valor          DECIMAL(10,2) NOT NULL CHECK (valor > 0),
    forma          ENUM('DINHEIRO','PIX','DEBITO','CREDITO') NOT NULL,
    parcelas       INT NOT NULL DEFAULT 1 CHECK (parcelas BETWEEN 1 AND 12),
    CONSTRAINT fk_pag_os FOREIGN KEY (id_os) REFERENCES ordem_servico(id_os)
);

-- =====================================================================
-- Dados de exemplo
-- =====================================================================
INSERT INTO categoria (nome) VALUES ('Celular'),('Computador'),('Notebook'),('Videogame'),('Tablet');
INSERT INTO marca (nome) VALUES ('Samsung'),('Apple'),('Motorola'),('Dell'),('Sony'),('Microsoft'),('Nintendo'),('Lenovo');
INSERT INTO modelo (nome, id_marca, id_categoria) VALUES
 ('Galaxy A54',1,1),('iPhone 13',2,1),('Moto G84',3,1),('Inspiron 15 3520',4,3),
 ('PlayStation 5',5,4),('Xbox Series S',6,4),('Nintendo Switch OLED',7,4),('IdeaCentre 3',8,2);

INSERT INTO cliente (nome, cpf, email, logradouro, numero, bairro, cidade, uf) VALUES
 ('Ana Beatriz Lima','11122233344','ana@email.com','Rua Dom José','120','Heliópolis','Garanhuns','PE'),
 ('Carlos Eduardo Souza','22233344455','carlos@email.com','Av. Santo Antônio','455','Centro','Garanhuns','PE'),
 ('Juliana Ferreira','33344455566',NULL,'Rua Joaquim Távora','30','Boa Vista','Garanhuns','PE');
INSERT INTO cliente_telefone VALUES (1,'87999990001'),(1,'8737610001'),(2,'87999990002'),(3,'87999990003');

INSERT INTO funcionario (nome, cpf, email, senha_hash, telefone, cargo) VALUES
 ('Marcos Gerente','44455566677','gerente@eletrofix.com','$2b$10$exemplohash','87988880001','GERENTE'),
 ('Paula Atendente','55566677788','atendimento@eletrofix.com','$2b$10$exemplohash','87988880002','ATENDENTE'),
 ('Rafael Técnico','66677788899','rafael@eletrofix.com','$2b$10$exemplohash','87988880003','TECNICO'),
 ('Lívia Técnica','77788899900','livia@eletrofix.com','$2b$10$exemplohash','87988880004','TECNICO');
INSERT INTO tecnico_categoria VALUES (3,1),(3,5),(4,2),(4,3),(4,4);

INSERT INTO aparelho (id_cliente, id_modelo, numero_serie, cor, observacoes) VALUES
 (1,1,'356789012345678','Preto','Tela trincada no canto'),
 (2,5,'PS5-XYZ123','Branco',NULL),
 (3,4,'DELL-88A2','Prata','Sem carregador');

INSERT INTO servico (descricao, valor_base, prazo_dias) VALUES
 ('Troca de tela',80.00,2),('Troca de bateria',60.00,1),('Limpeza interna e troca de pasta térmica',120.00,2),
 ('Reparo de conector HDMI',150.00,4),('Formatação e instalação de sistema',100.00,1),('Diagnóstico técnico',40.00,1);
INSERT INTO fornecedor (nome, cnpj, telefone) VALUES ('Distribuidora Peças NE','12345678000190','8133330000');
INSERT INTO peca (nome, id_categoria, id_fornecedor, preco_custo, preco_venda, qtd_estoque, estoque_minimo) VALUES
 ('Tela Galaxy A54',1,1,250.00,420.00,3,1),('Bateria Galaxy A54',1,1,70.00,140.00,5,2),
 ('Conector HDMI PS5',4,1,35.00,90.00,4,2),('Pasta térmica 4g',3,1,15.00,35.00,10,3),('SSD 480GB',3,1,160.00,260.00,1,1);

INSERT INTO ordem_servico (id_aparelho, id_atendente, id_tecnico, defeito_relatado, acessorios, diagnostico, status, data_aprovacao, previsao_entrega) VALUES
 (1,2,3,'Tela quebrada após queda','Capa','Display e touch danificados','EM_REPARO',NOW(),CURDATE() + INTERVAL 2 DAY),
 (2,2,4,'Sem imagem na TV','Controle','Conector HDMI com pinos danificados','AGUARDANDO_APROVACAO',NULL,NULL),
 (3,2,4,'Notebook muito lento e esquentando',NULL,NULL,'ABERTA',NULL,NULL);
INSERT INTO os_servico VALUES (1,1,1,80.00),(2,4,1,150.00),(2,6,1,40.00);
INSERT INTO os_peca VALUES (1,1,1,420.00),(2,3,1,90.00);
INSERT INTO historico_status (id_os, id_funcionario, status, observacao) VALUES
 (1,2,'ABERTA','Aparelho recebido'),(1,3,'AGUARDANDO_APROVACAO','Orçamento enviado'),(1,3,'EM_REPARO','Cliente aprovou'),
 (2,2,'ABERTA','Aparelho recebido'),(2,4,'AGUARDANDO_APROVACAO','Orçamento enviado'),
 (3,2,'ABERTA','Aparelho recebido');
INSERT INTO pagamento (id_os, valor, forma) VALUES (1,250.00,'PIX');

-- =====================================================================
-- Consultas de exemplo (usadas pelo aplicativo)
-- =====================================================================
-- 1) Painel de OS em aberto com cliente, aparelho e técnico
SELECT os.id_os, c.nome AS cliente, CONCAT(ma.nome,' ',mo.nome) AS aparelho, cat.nome AS categoria,
       os.status, f.nome AS tecnico, os.previsao_entrega
FROM ordem_servico os
JOIN aparelho a     ON a.id_aparelho = os.id_aparelho
JOIN cliente c      ON c.id_cliente = a.id_cliente
JOIN modelo mo      ON mo.id_modelo = a.id_modelo
JOIN marca ma       ON ma.id_marca = mo.id_marca
JOIN categoria cat  ON cat.id_categoria = mo.id_categoria
LEFT JOIN funcionario f ON f.id_funcionario = os.id_tecnico
WHERE os.status NOT IN ('ENTREGUE','CANCELADA')
ORDER BY os.data_entrada;

-- 2) Valor total da OS (serviços + peças), valor pago e saldo
SELECT os.id_os,
       COALESCE(s.total,0) + COALESCE(p.total,0)                         AS valor_total,
       COALESCE(pg.pago,0)                                               AS valor_pago,
       COALESCE(s.total,0) + COALESCE(p.total,0) - COALESCE(pg.pago,0)   AS saldo
FROM ordem_servico os
LEFT JOIN (SELECT id_os, SUM(quantidade*valor_cobrado)  AS total FROM os_servico GROUP BY id_os) s  ON s.id_os = os.id_os
LEFT JOIN (SELECT id_os, SUM(quantidade*valor_unitario) AS total FROM os_peca    GROUP BY id_os) p  ON p.id_os = os.id_os
LEFT JOIN (SELECT id_os, SUM(valor) AS pago FROM pagamento GROUP BY id_os)                          pg ON pg.id_os = os.id_os;

-- 3) Peças com estoque abaixo do mínimo
SELECT nome, qtd_estoque, estoque_minimo FROM peca WHERE qtd_estoque <= estoque_minimo;

-- 4) Linha do tempo de uma OS (consulta do cliente por nº da OS + CPF)
SELECT h.data_hora, h.status, h.observacao
FROM historico_status h
JOIN ordem_servico os ON os.id_os = h.id_os
JOIN aparelho a ON a.id_aparelho = os.id_aparelho
JOIN cliente c ON c.id_cliente = a.id_cliente
WHERE os.id_os = 1 AND c.cpf = '11122233344'
ORDER BY h.data_hora;
