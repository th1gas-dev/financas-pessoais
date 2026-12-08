CREATE TYPE "public"."origem_lancamento" AS ENUM('manual', 'importacao', 'open_finance');--> statement-breakpoint
CREATE TYPE "public"."status_lancamento" AS ENUM('previsto', 'confirmado');--> statement-breakpoint
CREATE TYPE "public"."tipo_categoria" AS ENUM('receita', 'despesa');--> statement-breakpoint
CREATE TYPE "public"."tipo_conta" AS ENUM('corrente', 'poupanca', 'carteira', 'investimento');--> statement-breakpoint
CREATE TYPE "public"."tipo_espaco" AS ENUM('pessoal', 'mei');--> statement-breakpoint
CREATE TYPE "public"."tipo_lancamento" AS ENUM('receita', 'despesa', 'transferencia');--> statement-breakpoint
CREATE TABLE "cartoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"espaco_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"limite_centavos" bigint NOT NULL,
	"dia_fechamento" integer NOT NULL,
	"dia_vencimento" integer NOT NULL,
	"conta_pagamento_id" uuid,
	"arquivado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cartoes_dia_fechamento_ck" CHECK ("cartoes"."dia_fechamento" between 1 and 31),
	CONSTRAINT "cartoes_dia_vencimento_ck" CHECK ("cartoes"."dia_vencimento" between 1 and 31),
	CONSTRAINT "cartoes_limite_ck" CHECK ("cartoes"."limite_centavos" >= 0)
);
--> statement-breakpoint
CREATE TABLE "categorias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"tipo" "tipo_categoria" NOT NULL,
	"categoria_pai_id" uuid,
	"cor" text,
	"arquivada" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "compras_parceladas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"cartao_id" uuid NOT NULL,
	"espaco_id" uuid,
	"categoria_id" uuid,
	"descricao" text NOT NULL,
	"valor_total_centavos" bigint NOT NULL,
	"numero_parcelas" integer NOT NULL,
	"data_compra" date NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "compras_parcelas_ck" CHECK ("compras_parceladas"."numero_parcelas" >= 1),
	CONSTRAINT "compras_valor_ck" CHECK ("compras_parceladas"."valor_total_centavos" > 0)
);
--> statement-breakpoint
CREATE TABLE "contas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"espaco_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"tipo" "tipo_conta" NOT NULL,
	"saldo_inicial_centavos" bigint DEFAULT 0 NOT NULL,
	"arquivada" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "espacos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"tipo" "tipo_espaco" NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "faturas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"cartao_id" uuid NOT NULL,
	"mes_referencia" text NOT NULL,
	"data_fechamento" date NOT NULL,
	"data_vencimento" date NOT NULL,
	"valor_fechado_centavos" bigint,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lancamentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"espaco_id" uuid,
	"tipo" "tipo_lancamento" NOT NULL,
	"valor_centavos" bigint NOT NULL,
	"descricao" text NOT NULL,
	"descricao_original" text,
	"data_ocorrencia" date NOT NULL,
	"data_caixa" date NOT NULL,
	"conta_id" uuid,
	"fatura_id" uuid,
	"conta_destino_id" uuid,
	"fatura_destino_id" uuid,
	"categoria_id" uuid,
	"status" "status_lancamento" DEFAULT 'confirmado' NOT NULL,
	"compra_parcelada_id" uuid,
	"numero_parcela" integer,
	"estorno_de_id" uuid,
	"moeda_original" text,
	"valor_original" text,
	"cotacao" text,
	"origem" "origem_lancamento" DEFAULT 'manual' NOT NULL,
	"id_externo" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lancamentos_valor_ck" CHECK ("lancamentos"."valor_centavos" > 0),
	CONSTRAINT "lancamentos_origem_ck" CHECK (("lancamentos"."conta_id" is null) <> ("lancamentos"."fatura_id" is null)),
	CONSTRAINT "lancamentos_destino_ck" CHECK (("lancamentos"."tipo" = 'transferencia') = ("lancamentos"."conta_destino_id" is not null or "lancamentos"."fatura_destino_id" is not null)
        and not ("lancamentos"."conta_destino_id" is not null and "lancamentos"."fatura_destino_id" is not null)),
	CONSTRAINT "lancamentos_categoria_ck" CHECK ("lancamentos"."tipo" <> 'transferencia' or "lancamentos"."categoria_id" is null),
	CONSTRAINT "lancamentos_parcela_ck" CHECK (("lancamentos"."compra_parcelada_id" is null) = ("lancamentos"."numero_parcela" is null))
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"senha_hash" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuarios_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "cartoes" ADD CONSTRAINT "cartoes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cartoes" ADD CONSTRAINT "cartoes_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cartoes" ADD CONSTRAINT "cartoes_conta_pagamento_id_contas_id_fk" FOREIGN KEY ("conta_pagamento_id") REFERENCES "public"."contas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categorias" ADD CONSTRAINT "categorias_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categorias" ADD CONSTRAINT "categorias_categoria_pai_id_categorias_id_fk" FOREIGN KEY ("categoria_pai_id") REFERENCES "public"."categorias"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compras_parceladas" ADD CONSTRAINT "compras_parceladas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compras_parceladas" ADD CONSTRAINT "compras_parceladas_cartao_id_cartoes_id_fk" FOREIGN KEY ("cartao_id") REFERENCES "public"."cartoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compras_parceladas" ADD CONSTRAINT "compras_parceladas_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compras_parceladas" ADD CONSTRAINT "compras_parceladas_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contas" ADD CONSTRAINT "contas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contas" ADD CONSTRAINT "contas_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "espacos" ADD CONSTRAINT "espacos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faturas" ADD CONSTRAINT "faturas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faturas" ADD CONSTRAINT "faturas_cartao_id_cartoes_id_fk" FOREIGN KEY ("cartao_id") REFERENCES "public"."cartoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_conta_id_contas_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."contas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_fatura_id_faturas_id_fk" FOREIGN KEY ("fatura_id") REFERENCES "public"."faturas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_conta_destino_id_contas_id_fk" FOREIGN KEY ("conta_destino_id") REFERENCES "public"."contas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_fatura_destino_id_faturas_id_fk" FOREIGN KEY ("fatura_destino_id") REFERENCES "public"."faturas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_compra_parcelada_id_compras_parceladas_id_fk" FOREIGN KEY ("compra_parcelada_id") REFERENCES "public"."compras_parceladas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lancamentos" ADD CONSTRAINT "lancamentos_estorno_de_id_lancamentos_id_fk" FOREIGN KEY ("estorno_de_id") REFERENCES "public"."lancamentos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cartoes_usuario_idx" ON "cartoes" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "categorias_usuario_idx" ON "categorias" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "contas_usuario_idx" ON "contas" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "espacos_usuario_idx" ON "espacos" USING btree ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "faturas_cartao_mes_uq" ON "faturas" USING btree ("cartao_id","mes_referencia");--> statement-breakpoint
CREATE INDEX "lancamentos_usuario_caixa_idx" ON "lancamentos" USING btree ("usuario_id","data_caixa");--> statement-breakpoint
CREATE INDEX "lancamentos_usuario_ocorrencia_idx" ON "lancamentos" USING btree ("usuario_id","data_ocorrencia");--> statement-breakpoint
CREATE INDEX "lancamentos_conta_idx" ON "lancamentos" USING btree ("conta_id");--> statement-breakpoint
CREATE INDEX "lancamentos_fatura_idx" ON "lancamentos" USING btree ("fatura_id");--> statement-breakpoint
CREATE INDEX "lancamentos_fatura_destino_idx" ON "lancamentos" USING btree ("fatura_destino_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lancamentos_id_externo_uq" ON "lancamentos" USING btree ("usuario_id","origem","id_externo") WHERE "lancamentos"."id_externo" is not null;