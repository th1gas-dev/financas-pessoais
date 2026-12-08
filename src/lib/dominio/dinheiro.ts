/**
 * Valores monetários são sempre inteiros em centavos. Nunca usar float para dinheiro.
 */

const formatador = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatarBRL(centavos: number): string {
  return formatador.format(centavos / 100);
}

/**
 * Converte o que o usuário digitou em centavos.
 * Aceita "1.234,56", "1234,56", "1234.56", "1234", "R$ 12,30".
 * Retorna null se não for um valor válido.
 */
export function paraCentavos(entrada: string): number | null {
  let texto = entrada.replace(/R\$|\s/g, "");
  if (!texto) return null;
  const negativo = texto.startsWith("-");
  if (negativo) texto = texto.slice(1);

  const ultimaVirgula = texto.lastIndexOf(",");
  const ultimoPonto = texto.lastIndexOf(".");
  let inteiro: string;
  let decimal = "";

  if (ultimaVirgula > ultimoPonto) {
    // vírgula é o separador decimal (padrão brasileiro)
    inteiro = texto.slice(0, ultimaVirgula).replace(/\./g, "");
    decimal = texto.slice(ultimaVirgula + 1);
  } else if (ultimoPonto > -1 && texto.length - ultimoPonto - 1 <= 2 && !texto.slice(0, ultimoPonto).includes(",")) {
    // "1234.56" — ponto com até 2 casas no fim é decimal
    const pontos = texto.split(".").length - 1;
    if (pontos === 1) {
      inteiro = texto.slice(0, ultimoPonto);
      decimal = texto.slice(ultimoPonto + 1);
    } else {
      inteiro = texto.replace(/\./g, "");
    }
  } else {
    inteiro = texto.replace(/[.,]/g, "");
  }

  if (!/^\d+$/.test(inteiro || "0") || !/^\d{0,2}$/.test(decimal)) return null;
  const valor = Number(inteiro || "0") * 100 + Number(decimal.padEnd(2, "0") || "0");
  if (!Number.isSafeInteger(valor)) return null;
  return negativo ? -valor : valor;
}

/**
 * Divide um total em N parcelas. Os centavos que sobram vão para a primeira parcela,
 * como fazem os bancos: R$ 100,00 em 3x = 33,34 + 33,33 + 33,33.
 */
export function dividirParcelas(totalCentavos: number, numeroParcelas: number): number[] {
  if (!Number.isInteger(numeroParcelas) || numeroParcelas < 1) {
    throw new Error("Número de parcelas deve ser um inteiro maior que zero");
  }
  if (!Number.isInteger(totalCentavos) || totalCentavos <= 0) {
    throw new Error("Valor total deve ser um inteiro positivo em centavos");
  }
  if (totalCentavos < numeroParcelas) {
    throw new Error("Valor total menor que o número de parcelas");
  }
  const base = Math.floor(totalCentavos / numeroParcelas);
  const resto = totalCentavos - base * numeroParcelas;
  return Array.from({ length: numeroParcelas }, (_, i) => (i === 0 ? base + resto : base));
}
