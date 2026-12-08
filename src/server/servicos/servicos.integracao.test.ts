/**
 * Testes contra um Postgres de verdade. Rodam só se TEST_DATABASE_URL estiver definida
 * (o banco é zerado antes dos testes — use um banco só para isso).
 *   TEST_DATABASE_URL=postgres://financas:financas@localhost:5432/financas_teste npm run test:integracao
 */
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarDb, type Db } from "@/db";
import { criarCartao, criarConta, listarCartoesComLimite, listarCategorias, listarContasComSaldo, listarEspacos } from "./cadastros";
import { ErroDominio } from "./erros";
import { detalharFatura, listarFaturasDoCartao } from "./faturas";
import {
  criarCompraNoCartao,
  criarLancamentoEmConta,
  criarTransferencia,
  estornar,
  excluirLancamento,
  listarLancamentosDoMes,
  pagarFatura,
} from "./lancamentos";
import { resumoDoMes } from "./resumo";
import { autenticar, criarUsuario } from "./usuarios";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("serviços (integração)", () => {
  let db: Db;
  let usuarioId: string;
  let outroUsuarioId: string;
  let pessoalId: string;
  let meiId: string;
  let correnteId: string;
  let poupancaId: string;
  let cartaoId: string;
  let catMercado: string;
  let catSalario: string;

  beforeAll(async () => {
    db = criarDb(url!);
    await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
    await migrate(db, { migrationsFolder: "./drizzle" });

    const u = await criarUsuario(db, { nome: "Thiago", email: "Thiago@Exemplo.com", senha: "senha-forte-123" });
    usuarioId = u.id;
    outroUsuarioId = (await criarUsuario(db, { nome: "Outra", email: "outra@exemplo.com", senha: "senha-forte-123" })).id;

    const espacos = await listarEspacos(db, usuarioId);
    pessoalId = espacos.find((e) => e.tipo === "pessoal")!.id;
    meiId = espacos.find((e) => e.tipo === "mei")!.id;
    const cats = await listarCategorias(db, usuarioId);
    catMercado = cats.find((c) => c.nome === "Mercado")!.id;
    catSalario = cats.find((c) => c.nome === "Salário")!.id;
  });

  afterAll(async () => {
    await db?.$client.end();
  });

  it("cadastro cria espaços e categorias, e login funciona", async () => {
    expect(await autenticar(db, "thiago@exemplo.com", "senha-forte-123")).toMatchObject({ nome: "Thiago" });
    await expect(autenticar(db, "thiago@exemplo.com", "errada")).rejects.toBeInstanceOf(ErroDominio);
    await expect(criarUsuario(db, { nome: "X", email: "thiago@exemplo.com", senha: "senha-forte-123" })).rejects.toThrow(
      "Já existe",
    );
    expect((await listarCategorias(db, usuarioId)).length).toBeGreaterThan(10);
  });

  it("saldo das contas considera receitas, despesas e transferências", async () => {
    correnteId = (await criarConta(db, usuarioId, { nome: "Nubank", tipo: "corrente", espacoId: pessoalId, saldoInicialCentavos: 100000 })).id;
    poupancaId = (await criarConta(db, usuarioId, { nome: "Poupança", tipo: "poupanca", espacoId: pessoalId, saldoInicialCentavos: 500000 })).id;

    await criarLancamentoEmConta(db, usuarioId, { tipo: "receita", contaId: correnteId, valorCentavos: 300000, data: "2026-12-05", descricao: "Salário", categoriaId: catSalario });
    await criarLancamentoEmConta(db, usuarioId, { tipo: "despesa", contaId: correnteId, valorCentavos: 45050, data: "2026-12-06", descricao: "Mercado", categoriaId: catMercado });
    await criarTransferencia(db, usuarioId, { contaOrigemId: correnteId, contaDestinoId: poupancaId, valorCentavos: 50000, data: "2026-12-07", descricao: "Aporte" });

    const contas = await listarContasComSaldo(db, usuarioId);
    expect(contas.find((c) => c.id === correnteId)!.saldoCentavos).toBe(100000 + 300000 - 45050 - 50000);
    expect(contas.find((c) => c.id === poupancaId)!.saldoCentavos).toBe(550000);
  });

  it("rejeita categoria do tipo errado e registros de outro usuário", async () => {
    await expect(
      criarLancamentoEmConta(db, usuarioId, { tipo: "despesa", contaId: correnteId, valorCentavos: 100, data: "2026-12-06", descricao: "x", categoriaId: catSalario }),
    ).rejects.toThrow("categoria de despesa");
    await expect(
      criarLancamentoEmConta(db, outroUsuarioId, { tipo: "despesa", contaId: correnteId, valorCentavos: 100, data: "2026-12-06", descricao: "x" }),
    ).rejects.toThrow("Conta não encontrada");
  });

  it("compra parcelada cai em faturas consecutivas e compromete o limite", async () => {
    cartaoId = (await criarCartao(db, usuarioId, { nome: "Nubank Roxinho", espacoId: pessoalId, limiteCentavos: 500000, diaFechamento: 28, diaVencimento: 5, contaPagamentoId: correnteId })).id;

    const { lancamentos } = await criarCompraNoCartao(db, usuarioId, {
      cartaoId, valorTotalCentavos: 100000, numeroParcelas: 3, dataCompra: "2026-12-20", descricao: "Fone", categoriaId: null,
    });
    expect(lancamentos.map((l) => l.valorCentavos)).toEqual([33334, 33333, 33333]);
    expect(lancamentos.map((l) => l.dataCaixa)).toEqual(["2027-01-05", "2027-02-05", "2027-03-05"]);
    expect(lancamentos.every((l) => l.dataOcorrencia === "2026-12-20")).toBe(true);

    await criarCompraNoCartao(db, usuarioId, { cartaoId, valorTotalCentavos: 12000, numeroParcelas: 1, dataCompra: "2026-12-21", descricao: "Mercado", categoriaId: catMercado });

    const faturas = await listarFaturasDoCartao(db, usuarioId, cartaoId, "2026-12-22");
    expect(faturas.map((f) => f.mesReferencia)).toEqual(["2027-03", "2027-02", "2027-01"]);
    expect(faturas.find((f) => f.mesReferencia === "2027-01")).toMatchObject({ totalCentavos: 45334, status: "aberta" });

    const [cartao] = await listarCartoesComLimite(db, usuarioId);
    expect(cartao.limiteDisponivelCentavos).toBe(500000 - 112000);
  });

  it("visão caixa x competência", async () => {
    const competencia = await resumoDoMes(db, usuarioId, { mes: "2026-12", visao: "competencia" });
    // dezembro por competência: mercado 450,50 + fone 1000,00 + mercado cartão 120,00
    expect(competencia.despesasCentavos).toBe(45050 + 100000 + 12000);

    const caixaDez = await resumoDoMes(db, usuarioId, { mes: "2026-12" });
    expect(caixaDez.despesasCentavos).toBe(45050);
    expect(caixaDez.receitasCentavos).toBe(300000);

    const caixaJan = await resumoDoMes(db, usuarioId, { mes: "2027-01" });
    expect(caixaJan.despesasCentavos).toBe(33334 + 12000);
    // transferências não entram como receita nem despesa
    expect(caixaJan.receitasCentavos).toBe(0);
  });

  it("estorno reduz o gasto da categoria e não vira receita", async () => {
    const [mercadoCartao] = (await listarLancamentosDoMes(db, usuarioId, { mes: "2027-01" })).filter((l) => l.descricao === "Mercado");
    await estornar(db, usuarioId, { lancamentoId: mercadoCartao.id, valorCentavos: 2000, data: "2026-12-23" });
    await expect(estornar(db, usuarioId, { lancamentoId: mercadoCartao.id, valorCentavos: 20000, data: "2026-12-23" })).rejects.toThrow("maior");

    const jan = await resumoDoMes(db, usuarioId, { mes: "2027-01" });
    expect(jan.receitasCentavos).toBe(0);
    expect(jan.despesasCentavos).toBe(33334 + 12000 - 2000);
    expect(jan.porCategoria.find((c) => c.nome === "Mercado")!.totalCentavos).toBe(10000);
  });

  it("pagamento parcial e total da fatura", async () => {
    const jan = (await listarFaturasDoCartao(db, usuarioId, cartaoId)).find((f) => f.mesReferencia === "2027-01")!;
    await pagarFatura(db, usuarioId, { faturaId: jan.id, contaId: correnteId, valorCentavos: 10000, data: "2027-01-02" });
    let detalhe = await detalharFatura(db, usuarioId, jan.id, "2027-01-03");
    expect(detalhe).toMatchObject({ totalCentavos: 43334, pagoCentavos: 10000, status: "parcial" });

    await pagarFatura(db, usuarioId, { faturaId: jan.id, contaId: correnteId, valorCentavos: 33334, data: "2027-01-04" });
    detalhe = await detalharFatura(db, usuarioId, jan.id, "2027-01-05");
    expect(detalhe.status).toBe("paga");
    expect(detalhe.itens.length).toBe(5); // fone 1/3, mercado, estorno, 2 pagamentos

    const conta = (await listarContasComSaldo(db, usuarioId)).find((c) => c.id === correnteId)!;
    expect(conta.saldoCentavos).toBe(100000 + 300000 - 45050 - 50000 - 43334);
  });

  it("excluir uma parcela exclui a compra inteira", async () => {
    const fev = await listarLancamentosDoMes(db, usuarioId, { mes: "2027-02" });
    const parcela = fev.find((l) => l.descricao === "Fone")!;
    expect(parcela).toMatchObject({ numeroParcela: 2, totalParcelas: 3 });
    expect(await excluirLancamento(db, usuarioId, parcela.id)).toEqual({ excluiuCompraInteira: true });
    const competencia = await resumoDoMes(db, usuarioId, { mes: "2026-12", visao: "competencia" });
    expect(competencia.despesasCentavos).toBe(45050 + 12000 - 2000);
  });

  it("filtra o resumo por espaço", async () => {
    const contaMei = await criarConta(db, usuarioId, { nome: "Conta PJ", tipo: "corrente", espacoId: meiId, saldoInicialCentavos: 0 });
    await criarLancamentoEmConta(db, usuarioId, { tipo: "receita", contaId: contaMei.id, valorCentavos: 400000, data: "2026-12-10", descricao: "Nota fiscal" });
    const mei = await resumoDoMes(db, usuarioId, { mes: "2026-12", espacoId: meiId });
    expect(mei.receitasCentavos).toBe(400000);
    expect(mei.contas.map((c) => c.nome)).toEqual(["Conta PJ"]);
    const pessoal = await resumoDoMes(db, usuarioId, { mes: "2026-12", espacoId: pessoalId });
    expect(pessoal.receitasCentavos).toBe(300000);
  });
});
