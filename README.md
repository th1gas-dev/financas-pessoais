# Finanças Pessoais

Sistema de gestão financeira pessoal e do MEI: contas, receitas e despesas, transferências, cartões de crédito com faturas e parcelamento.
O escopo e o modelo de dados estão no doc do projeto ("Sistema de Gestão Financeira Pessoal — Escopo e Modelo de Dados").

## O que já tem (Fase 1)

- **Login** com e-mail e senha. Todo dado pertence a um usuário, então o sistema já nasce pronto para ter mais de um.
- **Espaços Pessoal e MEI**: contas, cartões e lançamentos ficam em um espaço, e o resumo pode ser filtrado por ele.
- **Contas** (corrente, poupança, carteira, investimento), com saldo calculado a partir do saldo inicial.
- **Lançamentos**: receitas, despesas e transferências. Aportes e pagamentos de fatura são transferências, não gastos.
- **Cartões**: limite, dia de fechamento e de vencimento. Cada compra cai na fatura certa, e compras parceladas geram uma parcela por fatura (centavos que sobram vão para a 1ª parcela).
- **Faturas**: total, pagamentos (total ou parcial) e status calculados (aberta, fechada, paga parcialmente, paga).
- **Estorno**: crédito com a mesma categoria, que reduz o gasto e não conta como receita.
- **Resumo do mês** em duas visões:
  - **Caixa**: quando o dinheiro sai (compras no cartão contam no vencimento da fatura).
  - **Competência**: quando você comprou (a compra parcelada conta inteira no mês da compra).
- **Categorias** padrão (editáveis) com subcategoria opcional.

Próximas fases: importação de extratos OFX/CSV com regras de classificação, recorrências, investimentos em renda fixa e metas, insights com IA.

## Stack

Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind CSS 4 · PostgreSQL · Drizzle ORM · Zod · Vitest

## Como rodar

Pré-requisitos: Node.js 22+ e um banco Postgres (opção A ou B).

```bash
npm install
cp .env.example .env.local   # no Windows (PowerShell): copy .env.example .env.local
```

Edite o `.env.local`:

- `SESSION_SECRET`: gere um valor aleatório com `openssl rand -base64 48` (ou qualquer texto aleatório com 32+ caracteres).
- `DATABASE_URL`: veja abaixo.

**Opção A, Postgres local com Docker:**

```bash
docker compose up -d
```

O `DATABASE_URL` padrão do `.env.example` já aponta para ele.

**Opção B, Supabase (grátis):** crie um projeto em supabase.com, vá em *Connect* e copie a connection string (modo *Session pooler*) para o `DATABASE_URL`.

Depois:

```bash
npm run db:migrar   # cria as tabelas
npm run dev         # http://localhost:3000
```

Acesse `/cadastro` e crie sua conta. Os espaços Pessoal e MEI e as categorias padrão são criados automaticamente.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` / `npm start` | Build e servidor de produção |
| `npm test` | Todos os testes (os de integração só rodam com `TEST_DATABASE_URL`) |
| `npm run test:integracao` | Testes contra um Postgres real; **zera o banco informado**, use um banco só para isso |
| `npm run db:gerar` | Gera uma migração após mudar `src/db/schema.ts` |
| `npm run db:migrar` | Aplica as migrações |
| `npm run db:studio` | Abre o Drizzle Studio para ver os dados |
| `npm run lint` / `npm run typecheck` | Lint e checagem de tipos |

Exemplo de teste de integração:

```bash
TEST_DATABASE_URL=postgres://financas:financas@localhost:5432/financas_teste npm run test:integracao
```

## Organização do código

```
src/
  lib/dominio/       Regras puras, sem banco: datas, dinheiro (centavos), qual fatura recebe cada compra
  db/schema.ts       Tabelas e restrições (checks garantem, por exemplo, que lançamento tem conta OU fatura)
  server/servicos/   Regras com banco: saldos, faturas, parcelamento, estorno, resumo. Todas filtram pelo usuário
  server/acoes/      Server Actions: validam o formulário com Zod e chamam os serviços
  server/dal.ts      Quem está logado (toda página e ação passa por aqui)
  app/               Páginas: (auth) login e cadastro; (app) resumo, lançamentos, cartões, contas, categorias
```

Decisões importantes:

- **Dinheiro em centavos (inteiro)**, nunca float.
- **Datas como `AAAA-MM-DD`** sem fuso, e "hoje" no fuso de São Paulo, para uma compra às 23h não virar o dia seguinte.
- **Saldo, total de fatura e status são calculados**, não armazenados, então nunca ficam dessincronizados.
- **Fatura é identificada pelo mês do vencimento.** Compra antes do dia de fechamento entra na fatura que fecha naquele mês; no dia do fechamento ou depois, na seguinte.
