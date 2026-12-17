/** Scanner de teclado: ao menos quatro dígitos, separados por até 50 ms, e Enter. */
export function criarDetectorLeitor() {
  let codigo = "";
  let ultimaTecla = 0;
  const limpar = () => { codigo = ""; ultimaTecla = 0; };
  return {
    limpar,
    tecla(
      tecla: string,
      agora: number,
      bloqueado = false,
      capturarDigitos = true,
    ): { capturado: boolean; codigo?: string } {
      if (bloqueado) {
        limpar();
        return { capturado: false };
      }
      if (agora - ultimaTecla > 50) limpar();
      if (/^[0-9]$/.test(tecla)) {
        codigo += tecla;
        ultimaTecla = agora;
        if (codigo.length > 64) limpar();
        return { capturado: capturarDigitos };
      }
      const lido = codigo;
      limpar();
      if (tecla === "Enter" && lido) {
        if (lido.length >= 4) return { capturado: true, codigo: lido };
        // Fora de campos editáveis, até um Enter curto é consumido para não finalizar a venda.
        return { capturado: capturarDigitos };
      }
      return { capturado: false };
    },
  };
}