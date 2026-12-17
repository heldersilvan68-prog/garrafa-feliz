import { useEffect, useEffectEvent } from "react";
import { criarDetectorLeitor } from "@/lib/leitor-codigo";

export function useLeitorPdv(
  aberto: boolean,
  aoLer: (codigo: string, doCampoCliente: boolean) => void,
) {
  const ler = useEffectEvent(aoLer);
  useEffect(() => {
    if (!aberto) return;
    const detector = criarDetectorLeitor();
    let leituraCliente = false;
    const limpar = () => {
      detector.limpar();
      leituraCliente = false;
    };
    const onKey = (e: KeyboardEvent) => {
      const alvo = e.target instanceof HTMLElement ? e.target : null;
      // A lista de clientes é um popover com role=dialog; o PDV é reconhecido pelo alvo da tecla.
      const noPdv = alvo?.closest("[data-pdv-dialog]");
      const editavel = alvo?.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],[role="listbox"],[role="menu"]');
      const campoCliente = alvo instanceof HTMLInputElement && alvo.id === "pdv-cliente";
      // Só uma sequência iniciada com Cliente vazio pode virar leitura; textos já digitados não são apagados.
      if (campoCliente && /^[0-9]$/.test(e.key) && !leituraCliente) {
        leituraCliente = alvo.value === "";
      }
      const clienteLendo = campoCliente && leituraCliente;
      const bloqueado = Boolean((editavel && !clienteLendo) || !noPdv || e.isComposing || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.defaultPrevented);
      // No Cliente, os dígitos continuam visíveis até o Enter confirmar que a velocidade é de leitor.
      const resultado = detector.tecla(e.key, e.timeStamp, bloqueado, !clienteLendo);
      if (!/^[0-9]$/.test(e.key) || bloqueado) leituraCliente = false;
      if (!resultado.capturado) return;
      // Antes do Enter global, da seleção de cliente e da ativação nativa do botão focado.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (resultado.codigo) ler(resultado.codigo, clienteLendo);
    };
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