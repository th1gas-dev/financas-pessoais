import { describe, expect, it } from "vitest";
import { ehDataValida, hoje, montarData, somarMeses, ultimoDia } from "./datas";
import { dividirParcelas, formatarBRL, paraCentavos } from "./dinheiro";
import { datasDaFatura, faturaDaCompra, faturasDasParcelas, statusDaFatura } from "./fatura";

describe("datas", () => {
  it("soma meses atravessando o ano", () => {
    expect(somarMeses("2026-11", 3)).toBe("2027-02");
    expect(somarMeses("2027-01", -1)).toBe("2026-12");
    expect(somarMeses("2026-12", -24)).toBe("2024-12");
  });
  it("ajusta dia inexistente para o último dia do mês", () => {
    expect(montarData(2027, 2, 31)).toBe("2027-02-28");
    expect(montarData(2028, 2, 30)).toBe("2028-02-29");
    expect(ultimoDia("2026-04")).toBe("2026-04-30");
  });
  it("valida datas", () => {
    expect(ehDataValida("2026-02-29")).toBe(false);
    expect(ehDataValida("2028-02-29")).toBe(true);
    expect(ehDataValida("08/12/2026")).toBe(false);
  });
  it("usa o fuso de São Paulo para hoje", () => {
    // 02:00 UTC de 09/12 ainda é 08/12 em São Paulo
    expect(hoje(new Date("2026-12-09T02:00:00Z"))).toBe("2026-12-08");
  });
});

describe("dinheiro", () => {
  it("converte entradas em centavos", () => {
    expect(paraCentavos("1.234,56")).toBe(123456);
    expect(paraCentavos("1234,5")).toBe(123450);
    expect(paraCentavos("R$ 12,30")).toBe(1230);
    expect(paraCentavos("1234.56")).toBe(123456);
    expect(paraCentavos("1.234")).toBe(123400);
    expect(paraCentavos("50")).toBe(5000);
    expect(paraCentavos("0,99")).toBe(99);
    expect(paraCentavos("abc")).toBeNull();
    expect(paraCentavos("")).toBeNull();
    expect(paraCentavos("1,234")).toBeNull();
  });
  it("formata em reais", () => {
    expect(formatarBRL(123456).replace(/\s/g, " ")).toBe("R$ 1.234,56");
  });
  it("divide parcelas com sobra na primeira", () => {
    expect(dividirParcelas(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(dividirParcelas(10000, 1)).toEqual([10000]);
    const p = dividirParcelas(99999, 7);
    expect(p.reduce((a, b) => a + b, 0)).toBe(99999);
  });
  it("rejeita parcelamento inválido", () => {
    expect(() => dividirParcelas(100, 0)).toThrow();
    expect(() => dividirParcelas(2, 3)).toThrow();
    expect(() => dividirParcelas(-100, 2)).toThrow();
  });
});

describe("fatura", () => {
  it("cartão que fecha e vence no mesmo mês", () => {
    // fecha dia 3, vence dia 10
    expect(faturaDaCompra("2026-12-02", 3, 10)).toEqual({
      mesReferencia: "2026-12",
      dataFechamento: "2026-12-03",
      dataVencimento: "2026-12-10",
    });
    // no dia do fechamento já vai para a próxima
    expect(faturaDaCompra("2026-12-03", 3, 10).mesReferencia).toBe("2027-01");
  });
  it("cartão que fecha num mês e vence no seguinte", () => {
    // fecha dia 28, vence dia 5
    expect(faturaDaCompra("2026-12-27", 28, 5)).toEqual({
      mesReferencia: "2027-01",
      dataFechamento: "2026-12-28",
      dataVencimento: "2027-01-05",
    });
    expect(faturaDaCompra("2026-12-28", 28, 5).mesReferencia).toBe("2027-02");
  });
  it("fechamento no dia 31 em mês curto", () => {
    expect(datasDaFatura("2027-03", 31, 8).dataFechamento).toBe("2027-02-28");
    // compra em 28/02 já é no dia do fechamento ajustado
    expect(faturaDaCompra("2027-02-28", 31, 8).mesReferencia).toBe("2027-04");
    expect(faturaDaCompra("2027-02-27", 31, 8).mesReferencia).toBe("2027-03");
  });
  it("parcelas caem em faturas consecutivas", () => {
    const faturas = faturasDasParcelas("2026-12-20", 3, 28, 5);
    expect(faturas.map((f) => f.mesReferencia)).toEqual(["2027-01", "2027-02", "2027-03"]);
    expect(faturas[1].dataFechamento).toBe("2027-01-28");
  });
  it("calcula o status", () => {
    const base = { dataFechamento: "2026-12-28", totalCentavos: 1000 };
    expect(statusDaFatura({ ...base, hoje: "2026-12-27", pagoCentavos: 0 })).toBe("aberta");
    expect(statusDaFatura({ ...base, hoje: "2026-12-28", pagoCentavos: 0 })).toBe("fechada");
    expect(statusDaFatura({ ...base, hoje: "2026-12-30", pagoCentavos: 400 })).toBe("parcial");
    expect(statusDaFatura({ ...base, hoje: "2026-12-30", pagoCentavos: 1000 })).toBe("paga");
  });
});
