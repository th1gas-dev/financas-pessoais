/** Erro de regra de negócio: a mensagem pode ser mostrada ao usuário. */
export class ErroDominio extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroDominio";
  }
}
