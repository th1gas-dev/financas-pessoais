import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Valores em centavos: bigint lido como number (seguro até ~90 trilhões de reais).
const centavos = (nome: string) => bigint(nome, { mode: "number" });
// Datas sem fuso, como string "AAAA-MM-DD".
const dia = (nome: string) => date(nome, { mode: "string" });
const criadoEm = () => timestamp("criado_em", { withTimezone: true }).notNull().defaultNow();

export const tipoEspaco = pgEnum("tipo_espaco", ["pessoal", "mei"]);
export const tipoConta = pgEnum("tipo_conta", ["corrente", "poupanca", "carteira", "investimento"]);
export const tipoCategoria = pgEnum("tipo_categoria", ["receita", "despesa"]);
export const tipoLancamento = pgEnum("tipo_lancamento", ["receita", "despesa", "transferencia"]);
export const statusLancamento = pgEnum("status_lancamento", ["previsto", "confirmado"]);
export const origemLancamento = pgEnum("origem_lancamento", ["manual", "importacao", "open_finance"]);

export const usuarios = pgTable("usuarios", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  email: text("email").notNull().unique(),
  senhaHash: text("senha_hash").notNull(),
  criadoEm: criadoEm(),
});

export const espacos = pgTable(
  "espacos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuarioId: uuid("usuario_id").notNull().references(() => usuarios.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    tipo: tipoEspaco("tipo").notNull(),
    criadoEm: criadoEm(),
  },
  (t) => [index("espacos_usuario_idx").on(t.usuarioId)],
);

export const contas = pgTable(
  "contas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuarioId: uuid("usuario_id").notNull().references(() => usuarios.id, { onDelete: "cascade" }),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    nome: text("nome").notNull(),
    tipo: tipoConta("tipo").notNull(),
    saldoInicialCentavos: centavos("saldo_inicial_centavos").notNull().default(0),
    arquivada: boolean("arquivada").notNull().default(false),
    criadoEm: criadoEm(),
  },
  (t) => [index("contas_usuario_idx").on(t.usuarioId)],
);

export const cartoes = pgTable(
  "cartoes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuarioId: uuid("usuario_id").notNull().references(() => usuarios.id, { onDelete: "cascade" }),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    nome: text("nome").notNull(),
    limiteCentavos: centavos("limite_centavos").notNull(),
    diaFechamento: integer("dia_fechamento").notNull(),
    diaVencimento: integer("dia_vencimento").notNull(),
    contaPagamentoId: uuid("conta_pagamento_id").references(() => contas.id),
    arquivado: boolean("arquivado").notNull().default(false),
    criadoEm: criadoEm(),
  },
  (t) => [
    index("cartoes_usuario_idx").on(t.usuarioId),
    check("cartoes_dia_fechamento_ck", sql`${t.diaFechamento} between 1 and 31`),
    check("cartoes_dia_vencimento_ck", sql`${t.diaVencimento} between 1 and 31`),
    check("cartoes_limite_ck", sql`${t.limiteCentavos} >= 0`),
  ],
);

/** Uma fatura por cartão por mês de vencimento. Criada sob demanda. Total e status são calculados. */
export const faturas = pgTable(
  "faturas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuarioId: uuid("usuario_id").notNull().references(() => usuarios.id, { onDelete: "cascade" }),
    cartaoId: uuid("cartao_id").notNull().references(() => cartoes.id, { onDelete: "cascade" }),
    mesReferencia: text("mes_referencia").notNull(), // AAAA-MM do vencimento
    dataFechamento: dia("data_fechamento").notNull(),
    dataVencimento: dia("data_vencimento").notNull(),
    // Valor informado pelo banco no fechamento, para conferência.
    valorFechadoCentavos: centavos("valor_fechado_centavos"),
    criadoEm: criadoEm(),
  },
  (t) => [uniqueIndex("faturas_cartao_mes_uq").on(t.cartaoId, t.mesReferencia)],
);

export const categorias = pgTable(
  "categorias",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuarioId: uuid("usuario_id").notNull().references(() => usuarios.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    tipo: tipoCategoria("tipo").notNull(),
    categoriaPaiId: uuid("categoria_pai_id").references((): AnyPgColumn => categorias.id),
    cor: text("cor"),
    arquivada: boolean("arquivada").notNull().default(false),
    criadoEm: criadoEm(),
  },
  (t) => [index("categorias_usuario_idx").on(t.usuarioId)],
);

/** Compra "mãe" que gera um lançamento por parcela, cada um em uma fatura. */
export const comprasParceladas = pgTable(
  "compras_parceladas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuarioId: uuid("usuario_id").notNull().references(() => usuarios.id, { onDelete: "cascade" }),
    cartaoId: uuid("cartao_id").notNull().references(() => cartoes.id, { onDelete: "cascade" }),
    espacoId: uuid("espaco_id").references(() => espacos.id),
    categoriaId: uuid("categoria_id").references(() => categorias.id),
    descricao: text("descricao").notNull(),
    valorTotalCentavos: centavos("valor_total_centavos").notNull(),
    numeroParcelas: integer("numero_parcelas").notNull(),
    dataCompra: dia("data_compra").notNull(),
    criadoEm: criadoEm(),
  },
  (t) => [
    check("compras_parcelas_ck", sql`${t.numeroParcelas} >= 1`),
    check("compras_valor_ck", sql`${t.valorTotalCentavos} > 0`),
  ],
);

/**
 * Todo movimento de dinheiro.
 * - receita/despesa: em uma conta (conta_id) ou em uma fatura de cartão (fatura_id)
 * - transferência: de uma conta para outra conta (conta_destino_id) ou para uma fatura (pagamento)
 * - estorno: receita com estorno_de_id apontando o original; reduz o gasto, não conta como receita
 */
export const lancamentos = pgTable(
  "lancamentos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuarioId: uuid("usuario_id").notNull().references(() => usuarios.id, { onDelete: "cascade" }),
    espacoId: uuid("espaco_id").references(() => espacos.id), // null = "a classificar"
    tipo: tipoLancamento("tipo").notNull(),
    valorCentavos: centavos("valor_centavos").notNull(),
    descricao: text("descricao").notNull(),
    descricaoOriginal: text("descricao_original"),
    dataOcorrencia: dia("data_ocorrencia").notNull(), // competência
    dataCaixa: dia("data_caixa").notNull(), // quando o dinheiro sai/entra (no cartão: vencimento da fatura)
    contaId: uuid("conta_id").references(() => contas.id, { onDelete: "cascade" }),
    faturaId: uuid("fatura_id").references(() => faturas.id, { onDelete: "cascade" }),
    contaDestinoId: uuid("conta_destino_id").references(() => contas.id, { onDelete: "cascade" }),
    faturaDestinoId: uuid("fatura_destino_id").references(() => faturas.id, { onDelete: "cascade" }),
    categoriaId: uuid("categoria_id").references(() => categorias.id),
    status: statusLancamento("status").notNull().default("confirmado"),
    compraParceladaId: uuid("compra_parcelada_id").references(() => comprasParceladas.id, { onDelete: "cascade" }),
    numeroParcela: integer("numero_parcela"),
    estornoDeId: uuid("estorno_de_id").references((): AnyPgColumn => lancamentos.id, { onDelete: "set null" }),
    moedaOriginal: text("moeda_original"),
    valorOriginal: text("valor_original"),
    cotacao: text("cotacao"),
    origem: origemLancamento("origem").notNull().default("manual"),
    idExterno: text("id_externo"),
    criadoEm: criadoEm(),
  },
  (t) => [
    index("lancamentos_usuario_caixa_idx").on(t.usuarioId, t.dataCaixa),
    index("lancamentos_usuario_ocorrencia_idx").on(t.usuarioId, t.dataOcorrencia),
    index("lancamentos_conta_idx").on(t.contaId),
    index("lancamentos_fatura_idx").on(t.faturaId),
    index("lancamentos_fatura_destino_idx").on(t.faturaDestinoId),
    uniqueIndex("lancamentos_id_externo_uq")
      .on(t.usuarioId, t.origem, t.idExterno)
      .where(sql`${t.idExterno} is not null`),
    check("lancamentos_valor_ck", sql`${t.valorCentavos} > 0`),
    // origem: exatamente uma conta OU uma fatura
    check("lancamentos_origem_ck", sql`(${t.contaId} is null) <> (${t.faturaId} is null)`),
    // destino só em transferência, e transferência exige exatamente um destino
    check(
      "lancamentos_destino_ck",
      sql`(${t.tipo} = 'transferencia') = (${t.contaDestinoId} is not null or ${t.faturaDestinoId} is not null)
        and not (${t.contaDestinoId} is not null and ${t.faturaDestinoId} is not null)`,
    ),
    // transferência não tem categoria
    check("lancamentos_categoria_ck", sql`${t.tipo} <> 'transferencia' or ${t.categoriaId} is null`),
    check("lancamentos_parcela_ck", sql`(${t.compraParceladaId} is null) = (${t.numeroParcela} is null)`),
  ],
);

export type Usuario = typeof usuarios.$inferSelect;
export type Espaco = typeof espacos.$inferSelect;
export type Conta = typeof contas.$inferSelect;
export type Cartao = typeof cartoes.$inferSelect;
export type Fatura = typeof faturas.$inferSelect;
export type Categoria = typeof categorias.$inferSelect;
export type Lancamento = typeof lancamentos.$inferSelect;
