import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { usePedidos } from "@/context/pedidos";
import { useClientes } from "@/context/clientes";
import { ChevronDown, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Campo } from "@/components/ui/campo";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NotasEmitidasLista } from "@/components/notas-emitted-lista";
import { useEstoque } from "@/context/estoque";
import { brl } from "@/lib/erp";
import { calcularNota, gerarXmlNota, pendenciasNota, EMITENTE_VAZIO, type Emitente, type ItemNota, type ModeloNota, prepararNotaDoPedido } from "@/lib/nota-fiscal";
import { indicadorIeCliente, type ClienteFiscal } from "@/lib/clientes";
import { baixarXmlNota, type NotaEmitida } from "@/lib/notas-emitted";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";

const CAMPOS: [keyof Emitente, string][] = [
  ["razaoSocial", "Razão social"], ["nomeFantasia", "Nome fantasia"], ["cnpj", "CNPJ"],
  ["inscricaoEstadual", "Inscrição Estadual"], ["logradouro", "Rua"], ["numero", "Número"],
  ["bairro", "Bairro"], ["municipio", "Município"], ["codigoMunicipio", "Código IBGE do município"],
  ["uf", "UF"], ["cep", "CEP"], ["telefone", "Telefone"],
];
const colunas: Record<keyof Emitente, string> = {
  razaoSocial: "razao_social", nomeFantasia: "nome_fantasia", cnpj: "cnpj", inscricaoEstadual: "inscricao_estadual",
  regimeTributario: "regime_tributario", logradouro: "logradouro", numero: "numero", bairro: "bairro",
  municipio: "municipio", codigoMunicipio: "codigo_municipio", uf: "uf", cep: "cep", telefone: "telefone",
  ambiente: "ambiente", serieNfce: "serie_nfce", proximoNfce: "proximo_nfce", serieNfe: "serie_nfe", proximoNfe: "proximo_nfe",
};
const paraLinha = (e: Emitente) => Object.fromEntries(Object.entries(colunas).map(([k, c]) => [c, e[k as keyof Emitente]]));
const deLinha = (r: Record<string, unknown> | null): Emitente =>
  r ? (Object.fromEntries(Object.entries(colunas).map(([k, c]) => [k, r[c]])) as Emitente) : EMITENTE_VAZIO;

export const Route = createFileRoute("/_authenticated/nota-fiscal")({
  validateSearch: (s: Record<string, unknown>): { pedido?: string } =>
    typeof s["pedido"] === "string" ? { pedido: s["pedido"] } : {},
  head: () => ({ meta: [
    { title: "Nota fiscal — AquaERP" },
    { name: "description", content: "Prepare NFC-e e NF-e com dados fiscais dos clientes e produtos, XML de testes, impressão e histórico das notas já geradas." },
    { property: "og:title", content: "Nota fiscal — AquaERP" },
    { property: "og:description", content: "Notas NFC-e e NF-e em homologação com itens, totais e dados fiscais cadastrados." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: TelaNotaFiscal,
});

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

function TelaNotaFiscal() {
  const { produtos } = useEstoque();
  const [itens, setItens] = useState<ItemNota[]>([]);
  const [produtoId, setProdutoId] = useState("");
  const [cliente, setCliente] = useState("");
  const [documento, setDocumento] = useState("");
  const [fiscalDest, setFiscalDest] = useState<import("@/lib/clientes").ClienteFiscal | undefined>();
  const [desconto, setDesconto] = useState("");
  const { user } = useAuth();
  const qc = useQueryClient();
  const [modelo, setModelo] = useState<ModeloNota>("65");
  const [rascunho, setRascunho] = useState<Emitente | null>(null);
  const [empresaAberta, setEmpresaAberta] = useState(false);
  const [aba, setAba] = useState<"emissao" | "notas">("emissao");
  const { pedido: pedidoId } = Route.useSearch();
  const { pedidos, carregando: carregandoPedidos } = usePedidos();
  const { clientes, carregando: carregandoClientes } = useClientes();
  const [carregado, setCarregado] = useState<string | null>(null);
  useEffect(() => {
    if (!pedidoId || carregado === pedidoId || carregandoPedidos || carregandoClientes) return;
    const ped = pedidos.find((p) => p.id === pedidoId);
    if (!ped) return;
    const cli = clientes.find((c) => c.id === ped.clienteId);
    const preparada = prepararNotaDoPedido(ped, cli);
    setModelo(preparada.modelo);
    setCliente(preparada.nome);
    setDocumento(preparada.documento);
    setFiscalDest(preparada.fiscal);
    setItens(preparada.itens);
    setDesconto(preparada.desconto ? String(preparada.desconto).replace(".", ",") : "");
    setCarregado(pedidoId);
    toast.success(`Nota preenchida com a venda #${ped.numero}.`);
  }, [pedidoId, pedidos, clientes, carregado, carregandoPedidos, carregandoClientes]);
  const setDest = (campo: keyof ClienteFiscal, valor: string) => setFiscalDest((f) => ({ ...f, [campo]: valor }));
  const emitenteQ = useQuery({
    queryKey: ["fiscal_emitente", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("fiscal_emitente").select("*").maybeSingle();
      if (error) throw error;
      return deLinha(data as Record<string, unknown> | null);
    },
  });
  const emitente = rascunho ?? emitenteQ.data ?? EMITENTE_VAZIO;
  const setE = (k: keyof Emitente, v: string | number) => setRascunho({ ...emitente, [k]: v });
  const salvarEmitente = async (e: Emitente) => {
    if (!user) return false;
    const { error } = await supabase.from("fiscal_emitente").upsert({ user_id: user.id, ...paraLinha(e), updated_at: new Date().toISOString() } as never);
    if (error) { toast.error("Não foi possível salvar os dados da empresa."); return false; }
    await qc.invalidateQueries({ queryKey: ["fiscal_emitente", user.id] });
    setRascunho(null);
    return true;
  };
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

  const gerarXml = async () => {
    const falta = pendenciasNota(emitente, nota.linhas, modelo, documento, fiscalDest);
    if (falta.length) return toast.error(`Falta preencher: ${falta.join(", ")}`);
    const xml = gerarXmlNota({ modelo, emitente, ...nota, destinatario: { nome: cliente, documento, fiscal: fiscalDest } });
    const numero = modelo === "65" ? emitente.proximoNfce : emitente.proximoNfe;
    const serie = modelo === "65" ? emitente.serieNfce : emitente.serieNfe;
    const proximo = modelo === "65" ? { proximoNfce: numero + 1 } : { proximoNfe: numero + 1 };
    if (!(await salvarEmitente({ ...emitente, ...proximo }))) return;
    const registrada: NotaEmitida = {
      id: "", modelo, numero, serie,
      destinatarioNome: cliente, destinatarioDocumento: documento,
      total: nota.total, status: "teste", xml,
      pedidoId: pedidoId ?? null, criadoEm: new Date().toISOString(),
    };
    if (user) {
      const { error: erroNota } = await supabase.from("fiscal_notas").insert({
        user_id: user.id, modelo, numero, serie,
        destinatario_nome: cliente || null,
        destinatario_documento: documento || null,
        total: nota.total, status: "teste", xml,
        pedido_id: pedidoId ?? null,
      });
      if (erroNota) toast.warning("O XML foi gerado, mas a nota não entrou na lista de Notas Emitidas.");
      else await qc.invalidateQueries({ queryKey: ["fiscal_notas", user.id] });
    }
    baixarXmlNota(registrada);
    toast.success(`XML de teste da ${modelo === "65" ? "NFC-e" : "NF-e"} nº ${numero} gerado.`);
  };

  const imprimir = () => {
    if (!nota.linhas.length) return toast.error("Adicione itens à nota.");
    const linhas = nota.linhas
      .map((l) => `<tr><td>${esc(l.nome)}</td><td>${esc(l.ncm)}</td><td>${esc(l.cstCsosn)}</td><td>${esc(l.cfop)}</td><td>${esc(l.unidade)}</td><td class="r">${l.qtd}</td><td class="r">${brl(l.preco)}</td><td class="r">${brl(l.total)}</td></tr>`)
      .join("");
    const html = `<html><head><title>Nota</title><style>body{font-family:Arial;font-size:12px;padding:16px;color:#000}table{width:100%;border-collapse:collapse}th,td{border:1px solid #000;padding:4px;text-align:left}.r{text-align:right}h1{font-size:16px}</style></head><body>
<h1>${modelo === "65" ? "DANFE NFC-e" : "DANFE NF-e"} — AMBIENTE DE TESTES, SEM VALOR FISCAL</h1><p>${esc(emitente.razaoSocial)} — CNPJ ${esc(emitente.cnpj)} — IE ${esc(emitente.inscricaoEstadual)}<br/>${esc(`${emitente.logradouro}, ${emitente.numero} — ${emitente.municipio}/${emitente.uf}`)}</p>
<p>Data: ${new Date().toLocaleString("pt-BR")}<br/>Cliente: ${esc(cliente || "Consumidor final")}${documento ? ` — CPF/CNPJ: ${esc(documento)}` : ""}</p>
<table><thead><tr><th>Produto</th><th>NCM</th><th>CST/CSOSN</th><th>CFOP</th><th>Un</th><th class="r">Qtd</th><th class="r">Valor un.</th><th class="r">Total</th></tr></thead><tbody>${linhas}</tbody></table>
<p class="r">Subtotal: ${brl(nota.subtotal)}<br/>Desconto: ${brl(nota.desconto)}<br/><b>Total: ${brl(nota.total)}</b></p></body></html>`;
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    document.body.appendChild(f);
    const janela = f.contentWindow;
    if (!janela) { f.remove(); return; }
    const d = janela.document;
    d.open(); d.write(html); d.close();
    janela.focus(); janela.print();
    setTimeout(() => f.remove(), 1000);
  };

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <h1 className="text-2xl font-bold">Nota fiscal</h1>
      <Tabs value={aba} onValueChange={(v) => setAba(v as "emissao" | "notas")}>
        <TabsList>
          <TabsTrigger value="emissao">Emissão</TabsTrigger>
          <TabsTrigger value="notas">Notas Emitidas</TabsTrigger>
        </TabsList>
        <TabsContent value="emissao" className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <Button variant="ghost" type="button" className="h-auto w-full justify-between whitespace-normal px-0 text-left" aria-expanded={empresaAberta} onClick={() => setEmpresaAberta((v) => !v)}>
            <CardTitle>Dados fiscais da empresa</CardTitle>
            <ChevronDown className={`size-5 transition-transform ${empresaAberta ? "rotate-180" : ""}`} />
          </Button>
        </CardHeader>
        {empresaAberta && <CardContent className="grid gap-3 sm:grid-cols-3">
          {CAMPOS.map(([k, rotulo]) => (
            <Campo key={k} label={rotulo} htmlFor={`emit-${k}`}>
              <Input id={`emit-${k}`} value={String(emitente[k] ?? "")} onChange={(e) => setE(k, k === "uf" ? e.target.value.toUpperCase().slice(0, 2) : e.target.value)} />
            </Campo>
          ))}
          <Campo label="Regime tributário" htmlFor="emit-regime">
            <select id="emit-regime" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={emitente.regimeTributario} onChange={(e) => setE("regimeTributario", e.target.value)}>
              <option value="simples">Simples Nacional</option><option value="normal">Regime normal</option>
            </select>
          </Campo>
          <Campo label="Série NFC-e" htmlFor="emit-snfce"><Input id="emit-snfce" type="number" value={emitente.serieNfce} onChange={(e) => setE("serieNfce", Number(e.target.value) || 1)} /></Campo>
          <Campo label="Próximo número NFC-e" htmlFor="emit-nnfce"><Input id="emit-nnfce" type="number" value={emitente.proximoNfce} onChange={(e) => setE("proximoNfce", Number(e.target.value) || 1)} /></Campo>
          <Campo label="Série NF-e" htmlFor="emit-snfe"><Input id="emit-snfe" type="number" value={emitente.serieNfe} onChange={(e) => setE("serieNfe", Number(e.target.value) || 1)} /></Campo>
          <Campo label="Próximo número NF-e" htmlFor="emit-nnfe"><Input id="emit-nnfe" type="number" value={emitente.proximoNfe} onChange={(e) => setE("proximoNfe", Number(e.target.value) || 1)} /></Campo>
          <div className="flex flex-col gap-3 sm:col-span-3 sm:flex-row sm:items-end">
            <Button disabled={!rascunho} onClick={async () => { if (await salvarEmitente(emitente)) toast.success("Dados da empresa salvos."); }}>Salvar dados da empresa</Button>
            <span className="ml-3 text-sm text-muted-foreground">Ambiente: testes (homologação). Sem serviço emissor, a nota não é enviada à SEFAZ.</span>
          </div>
        </CardContent>}
      </Card>
      <Card>
        <CardHeader><CardTitle>Destinatário</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Campo label="Tipo de nota" htmlFor="nf-modelo">
            <select id="nf-modelo" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={modelo} onChange={(e) => setModelo(e.target.value as ModeloNota)}>
              <option value="65">NFC-e (modelo 65) — consumidor</option><option value="55">NF-e (modelo 55) — empresas</option>
            </select>
          </Campo>
          <Campo label="Cliente" htmlFor="nf-cliente"><Input id="nf-cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Consumidor final" /></Campo>
          <Campo label="CPF/CNPJ" htmlFor="nf-doc"><Input id="nf-doc" value={documento} onChange={(e) => setDocumento(e.target.value)} /></Campo>
          {modelo === "55" && <>
            <Campo label="Tipo de Contribuinte (Indicador IE)" htmlFor="nf-indicador-ie">
              <select id="nf-indicador-ie" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={indicadorIeCliente(fiscalDest)} onChange={(e) => {
                const v = e.target.value;
                if (v !== "1" && v !== "2" && v !== "9") return;
                setFiscalDest((f) => ({ ...f, indicadorIe: v, ...(v === "2" ? { inscricaoEstadual: "" } : {}) }));
              }}>
                <option value="1">1 - Contribuinte ICMS</option><option value="2">2 - Contribuinte Isento de IE</option><option value="9">9 - Não Contribuinte</option>
              </select>
            </Campo>
            <Campo label="Inscrição Estadual" htmlFor="nf-ie"><Input id="nf-ie" disabled={indicadorIeCliente(fiscalDest) === "2"} required={indicadorIeCliente(fiscalDest) === "1"} value={fiscalDest?.inscricaoEstadual ?? ""} onChange={(e) => setDest("inscricaoEstadual", e.target.value)} /></Campo>
            {([
              ["email", "E-mail"], ["codigoMunicipio", "Código IBGE do município"], ["logradouro", "Rua"], ["numero", "Número"], ["complemento", "Complemento"], ["bairro", "Bairro"], ["cep", "CEP"], ["municipio", "Cidade"], ["uf", "UF"],
            ] as const).map(([campo, label]) => <Campo key={campo} label={label} htmlFor={`nf-dest-${campo}`}><Input id={`nf-dest-${campo}`} value={fiscalDest?.[campo] ?? ""} onChange={(e) => setDest(campo, e.target.value)} /></Campo>)}
          </>}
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
            <Table className="w-full text-sm">
              <TableHeader><TableRow className="border-b text-left"><TableHead className="p-2">Produto</TableHead><TableHead>NCM</TableHead><TableHead>CST/CSOSN</TableHead><TableHead>CFOP</TableHead><TableHead>Un</TableHead><TableHead className="w-20">Qtd</TableHead><TableHead className="w-28">Valor un.</TableHead><TableHead className="text-right">Total</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {nota.linhas.map((l, i) => (
                  <TableRow key={i} className="border-b">
                    <TableCell className="p-2">{l.nome}</TableCell><TableCell>{l.ncm || "—"}</TableCell><TableCell>{l.cstCsosn || "—"}</TableCell><TableCell>{l.cfop || "—"}</TableCell><TableCell>{l.unidade}</TableCell>
                    <TableCell><Input aria-label="Quantidade" value={l.qtd} onChange={(e) => mudar(i, "qtd", e.target.value)} /></TableCell>
                    <TableCell><Input aria-label="Valor unitário" value={l.preco} onChange={(e) => mudar(i, "preco", e.target.value)} /></TableCell>
                    <TableCell className="text-right">{brl(l.total)}</TableCell>
                    <TableCell><Button variant="ghost" size="icon" aria-label="Remover item" onClick={() => setItens((x) => x.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4" /></Button></TableCell>
                  </TableRow>
                ))}
                {!nota.linhas.length && <TableRow><TableCell colSpan={9} className="p-4 text-center text-muted-foreground">Nenhum item.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
          <div className="ml-auto flex w-full max-w-xs flex-col gap-2">
            <div className="flex justify-between"><span>Subtotal</span><span>{brl(nota.subtotal)}</span></div>
            <Campo label="Desconto (R$)" htmlFor="nf-desc"><Input id="nf-desc" value={desconto} onChange={(e) => setDesconto(e.target.value)} /></Campo>
            <div className="flex justify-between text-lg font-bold"><span>Total</span><span>{brl(nota.total)}</span></div>
            <Button variant="outline" onClick={gerarXml}>Gerar XML (teste)</Button>
            <Button onClick={imprimir}><Printer className="mr-2 h-4 w-4" />Imprimir</Button>
          </div>
        </CardContent>
      </Card>
        </TabsContent>
        <TabsContent value="notas">
          <NotasEmitidasLista onNovaNota={() => setAba("emissao")} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
