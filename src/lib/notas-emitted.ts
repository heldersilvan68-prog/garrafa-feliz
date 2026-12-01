import type { Database } from "@/integrations/supabase/types";
import type { ModeloNota } from "./nota-fiscal";

export type StatusNota = "teste" | "emitida" | "cancelada";

export type NotaRow = Database["public"]["Tables"]["fiscal_notas"]["Row"];

export type NotaEmitida = {
  id: string;
  modelo: ModeloNota;
  numero: number;
  serie: number;
  destinatarioNome: string;
  destinatarioDocumento: string;
  total: number;
  status: StatusNota;
  xml: string;
  pedidoId: string | null;
  criadoEm: string;
};

export const MODELO_LABEL: Record<ModeloNota, string> = { "65": "NFC-e", "55": "NF-e" };

export const STATUS_NOTA_LABEL: Record<StatusNota, string> = {
  teste: "Em teste",
  emitida: "Emitida",
  cancelada: "Cancelada",
};

export const STATUS_NOTA_OPCOES: StatusNota[] = ["teste", "emitida", "cancelada"];

/** Valor gravado no banco → situação válida da tela (desconhecido volta para "Em teste"). */
export function statusNotaDe(valor: string | null | undefined): StatusNota {
  return valor === "emitida" || valor === "cancelada" ? valor : "teste";
}

/** Nome do arquivo XML, igual ao gerado na tela de nota fiscal. */
export function nomeArquivoNota(n: { modelo: ModeloNota; numero: number }) {
  return `${n.modelo === "65" ? "NFCe" : "NFe"}-${n.numero}-teste.xml`;
}

/** Linha do banco → registro usado pela tela. */
export function mapearNotaEmitida(linha: NotaRow): NotaEmitida {
  return {
    id: linha.id,
    modelo: linha.modelo === "55" ? "55" : "65",
    numero: linha.numero,
    serie: linha.serie,
    destinatarioNome: linha.destinatario_nome ?? "",
    destinatarioDocumento: linha.destinatario_documento ?? "",
    total: Number(linha.total) || 0,
    status: statusNotaDe(linha.status),
    xml: linha.xml ?? "",
    pedidoId: linha.pedido_id ?? null,
    criadoEm: linha.criado_em,
  };
}

/** Texto de busca da nota: número, tipo, destinatário e documento, sem acentos. */
export function textoDeBuscaNota(nota: NotaEmitida): string {
  const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return semAcento(
    [
      `#${nota.numero}`,
      String(nota.numero),
      MODELO_LABEL[nota.modelo],
      nota.modelo,
      nota.destinatarioNome,
      nota.destinatarioDocumento.replace(/\D/g, ""),
      nota.destinatarioDocumento,
    ].join(" ").toLowerCase(),
  );
}

/** Baixa o XML guardado no banco como arquivo .xml. */
export function baixarXmlNota(nota: NotaEmitida) {
  const blob = new Blob([nota.xml], { type: "application/xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivoNota(nota);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
