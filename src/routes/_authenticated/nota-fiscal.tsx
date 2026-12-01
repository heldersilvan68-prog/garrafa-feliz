import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Campo } from "@/components/ui/campo";
import { useEstoque } from "@/context/estoque";
import { brl } from "@/lib/erp";
import { calcularNota, type ItemNota } from "@/lib/nota-fiscal";

export const Route = createFileRoute("/_authenticated/nota-fiscal")({
  head: () => ({ meta: [{ title: "Nota fiscal" }] }),
  component: TelaNotaFiscal,
});

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function TelaNotaFiscal() {
  const { produtos } = useEstoque();
  const [itens, setItens] = useState<ItemNota[]>([]);
  const [produtoId, setProdutoId] = useState("");
  const [cliente, setCliente] = useState("");
  const [documento, setDocumento] = useState("");
  const [desconto, setDesconto] = useState("");
  const nota = useMemo(
    () => calcularNota(itens, produtos, Number(desconto.replace(",", ".")) || 0),
    [itens, produtos, desconto],
  );

  const adicionar = () => {
    const p = produtos.find((x) => x.id === produtoId);
    if (!p) return toast.error("Escolha um produto.");
    if (!p.fiscal?.ncm) toast.warning(`${p.nome} está sem NCM no cadastro fiscal.`);
    setItens((l) => [...l, { produtoId: p.id, qtd: 1, preco: p.precoVenda }]);
  };
  const mudar = (i: number, campo: "qtd" | "preco", v: string) =>
    setItens((l) => l.map((x, k) => (k === i ? { ...x, [campo]: Number(v.replace(",", ".")) || 0 } : x)));

  const imprimir = () => {
    if (!nota.linhas.length) return toast.error("Adicione itens à nota.");
    const linhas = nota.linhas
      .map((l) => `<tr><td>${esc(l.nome)}</td><td>${esc(l.ncm)}</td><td>${esc(l.cstCsosn)}</td><td>${esc(l.cfop)}</td><td>${esc(l.unidade)}</td><td class="r">${l.qtd}</td><td class="r">${brl(l.preco)}</td><td class="r">${brl(l.total)}</td></tr>`)
      .join("");
    const html = `<html><head><title>Nota</title><style>body{font-family:Arial;font-size:12px;padding:16px;color:#000}table{width:100%;border-collapse:collapse}th,td{border:1px solid #000;padding:4px;text-align:left}.r{text-align:right}h1{font-size:16px}</style></head><body>
<h1>DOCUMENTO AUXILIAR — SEM VALOR FISCAL</h1>
<p>Data: ${new Date().toLocaleString("pt-BR")}<br/>Cliente: ${esc(cliente || "Consumidor final")}${documento ? ` — CPF/CNPJ: ${esc(documento)}` : ""}</p>
<table><thead><tr><th>Produto</th><th>NCM</th><th>CST/CSOSN</th><th>CFOP</th><th>Un</th><th class="r">Qtd</th><th class="r">Valor un.</th><th class="r">Total</th></tr></thead><tbody>${linhas}</tbody></table>
<p class="r">Subtotal: ${brl(nota.subtotal)}<br/>Desconto: ${brl(nota.desconto)}<br/><b>Total: ${brl(nota.total)}</b></p></body></html>`;
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    document.body.appendChild(f);
    const d = f.contentWindow!.document;
    d.open(); d.write(html); d.close();
    f.contentWindow!.focus(); f.contentWindow!.print();
    setTimeout(() => f.remove(), 1000);
  };

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <h1 className="text-2xl font-bold">Nota fiscal</h1>
      <Card>
        <CardHeader><CardTitle>Destinatário</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Campo label="Cliente" htmlFor="nf-cliente"><Input id="nf-cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Consumidor final" /></Campo>
          <Campo label="CPF/CNPJ" htmlFor="nf-doc"><Input id="nf-doc" value={documento} onChange={(e) => setDocumento(e.target.value)} /></Campo>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Itens</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <select aria-label="Produto" className="h-9 flex-1 rounded-md border bg-background px-2 text-sm" value={produtoId} onChange={(e) => setProdutoId(e.target.value)}>
              <option value="">Escolha um produto…</option>
              {produtos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
            <Button onClick={adicionar}>Adicionar item</Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left"><th className="p-2">Produto</th><th>NCM</th><th>CST/CSOSN</th><th>CFOP</th><th>Un</th><th className="w-20">Qtd</th><th className="w-28">Valor un.</th><th className="text-right">Total</th><th /></tr></thead>
              <tbody>
                {nota.linhas.map((l, i) => (
                  <tr key={i} className="border-b">
                    <td className="p-2">{l.nome}</td><td>{l.ncm || "—"}</td><td>{l.cstCsosn || "—"}</td><td>{l.cfop || "—"}</td><td>{l.unidade}</td>
                    <td><Input aria-label="Quantidade" defaultValue={l.qtd} onChange={(e) => mudar(i, "qtd", e.target.value)} /></td>
                    <td><Input aria-label="Valor unitário" defaultValue={l.preco} onChange={(e) => mudar(i, "preco", e.target.value)} /></td>
                    <td className="text-right">{brl(l.total)}</td>
                    <td><Button variant="ghost" size="icon" aria-label="Remover item" onClick={() => setItens((x) => x.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4" /></Button></td>
                  </tr>
                ))}
                {!nota.linhas.length && <tr><td colSpan={9} className="p-4 text-center text-muted-foreground">Nenhum item.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="ml-auto flex w-full max-w-xs flex-col gap-2">
            <div className="flex justify-between"><span>Subtotal</span><span>{brl(nota.subtotal)}</span></div>
            <Campo label="Desconto (R$)" htmlFor="nf-desc"><Input id="nf-desc" value={desconto} onChange={(e) => setDesconto(e.target.value)} /></Campo>
            <div className="flex justify-between text-lg font-bold"><span>Total</span><span>{brl(nota.total)}</span></div>
            <Button onClick={imprimir}><Printer className="mr-2 h-4 w-4" />Imprimir</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
