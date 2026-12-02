import { useEffect, useEffectEvent } from "react";
import { criarDetectorLeitor } from "@/lib/leitor-codigo";

export function useLeitorPdv(aberto: boolean, aoLer: (codigo: string) => void) {
  const ler = useEffectEvent(aoLer);
  useEffect(() => {
    if (!aberto) return;
    const detector = criarDetectorLeitor();
    const onKey = (e: KeyboardEvent) => {
      const alvo = e.target instanceof HTMLElement ? e.target : null;
      const dialogos = document.querySelectorAll('[role="dialog"][data-state="open"],[role="alertdialog"][data-state="open"]');
      const atual = dialogos[dialogos.length - 1];
      const editavel = alvo?.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],[role="listbox"],[role="menu"]');
      const bloqueado = Boolean(editavel || !atual?.hasAttribute("data-pdv-dialog") || e.isComposing || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.defaultPrevented);
      const resultado = detector.tecla(e.key, e.timeStamp, bloqueado);
      if (!resultado.capturado) return;
      // Antes do Enter global e da ativação nativa do botão focado.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (resultado.codigo) ler(resultado.codigo);
    };
    const limpar = () => detector.limpar();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", limpar);
    document.addEventListener("focusin", limpar);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", limpar);
      document.removeEventListener("focusin", limpar);
    };
  }, [aberto]);
}