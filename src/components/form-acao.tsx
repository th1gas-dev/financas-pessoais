"use client";

import { type ReactNode, useActionState, useEffect, useRef } from "react";

type Estado = { erro?: string; sucesso?: string; versao?: number } | undefined;

/** Formulário ligado a uma Server Action: mostra erro/sucesso e limpa os campos após salvar. */
export function FormAcao({
  acao,
  children,
  textoBotao = "Salvar",
  className = "",
  limparAoSalvar = true,
}: {
  acao: (estado: Estado, formData: FormData) => Promise<Estado>;
  children: ReactNode;
  textoBotao?: string;
  className?: string;
  limparAoSalvar?: boolean;
}) {
  const [estado, executar, pendente] = useActionState(acao, undefined);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado?.sucesso && limparAoSalvar) ref.current?.reset();
  }, [estado?.versao, estado?.sucesso, limparAoSalvar]);

  return (
    <form ref={ref} action={executar} className={`space-y-3 ${className}`}>
      {children}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button type="submit" className="btn-primario" disabled={pendente}>
          {pendente ? "Salvando..." : textoBotao}
        </button>
        {estado?.erro && (
          <p role="alert" className="text-sm text-red-600">
            {estado.erro}
          </p>
        )}
        {estado?.sucesso && !estado.erro && (
          <p role="status" className="text-sm text-emerald-700">
            {estado.sucesso}
          </p>
        )}
      </div>
    </form>
  );
}

/** Botão pequeno que dispara uma ação (excluir, estornar), com confirmação opcional. */
export function BotaoAcao({
  acao,
  campos,
  texto,
  confirmar,
  perigo = false,
}: {
  acao: (estado: Estado, formData: FormData) => Promise<Estado>;
  campos: Record<string, string>;
  texto: string;
  confirmar?: string;
  perigo?: boolean;
}) {
  const [estado, executar, pendente] = useActionState(acao, undefined);
  return (
    <form
      action={executar}
      onSubmit={(e) => {
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
      className="inline-flex items-center gap-2"
    >
      {Object.entries(campos).map(([nome, valor]) => (
        <input key={nome} type="hidden" name={nome} value={valor} />
      ))}
      <button
        type="submit"
        disabled={pendente}
        className={`text-xs underline-offset-2 hover:underline ${perigo ? "text-red-600" : "text-slate-600"}`}
      >
        {pendente ? "..." : texto}
      </button>
      {estado?.erro && <span className="text-xs text-red-600">{estado.erro}</span>}
    </form>
  );
}
