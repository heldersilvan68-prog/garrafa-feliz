import { useCallback, useState } from "react";

export type DialogControlado = {
  open?: boolean;
  onOpenChange?: (aberto: boolean) => void;
};

/** Permite montar uma única janela sob demanda sem mudar seus fluxos internos. */
export function useDialogControlado({ open, onOpenChange }: DialogControlado) {
  const [interno, setInterno] = useState(false);
  const definir = useCallback((aberto: boolean) => {
    setInterno(aberto);
    onOpenChange?.(aberto);
  }, [onOpenChange]);
  return [open ?? interno, definir] as const;
}