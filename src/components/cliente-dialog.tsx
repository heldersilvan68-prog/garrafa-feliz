import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, Search } from "lucide-react";
import { consultarCnpj } from "@/lib/cnpj";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { useClientes } from "@/context/clientes";
import {
  hojeISO,
  mascaraTelefone,
  proximoCodigo,
  telefoneInternacional,
  type Cliente,
  type ClienteFiscal,
  montarEndereco,
  separarDocumento,
  indicadorIeCliente,
  pendenciaIeCliente,
} from "@/lib/clientes";

const CAMPOS_ENDERECO: [keyof ClienteFiscal, string, string?][] = [
  ["logradouro", "Rua", "sm:col-span-2"], ["numero", "Número"], ["complemento", "Complemento"],
  ["bairro", "Bairro"], ["cep", "CEP"], ["municipio", "Cidade"], ["uf", "UF"],
];
const CAMPOS_FISCAIS: [keyof ClienteFiscal, string, string?][] = [
  ["razaoSocial", "Razão social", "sm:col-span-2"],
  ["email", "E-mail para nota"], ["codigoMunicipio", "Código IBGE do município"],
];

const vazio: Cliente = {
  id: "",
  codigo: "",
  nome: "",
  telefone: "",
  endereco: "",
  documento: "",
  valesSaldo: 0,
  consumoMedioDias: 7,
  ultimaCompra: hojeISO(),
  historico: [],
};

export function ClienteDialog({
  cliente,
  children,
}: {
  cliente?: Cliente;
  children: ReactNode;
}) {
  const { salvar, clientes } = useClientes();
  const [aberto, setAberto] = useState(false);
  const [form, setForm] = useState<Cliente>(cliente ?? vazio);
  const [telefone, setTelefone] = useState(mascaraTelefone(cliente?.telefone ?? ""));
  const [consultando, setConsultando] = useState(false);
  const consultaRef = useRef<AbortController | null>(null);
  const indicadorIe = indicadorIeCliente(form.fiscal);

  useEffect(() => () => {
    consultaRef.current?.abort();
    consultaRef.current = null;
  }, [aberto]);

  const buscarDados = async () => {
    const cnpj = form.fiscal?.cnpj ?? "";
    if (cnpj.replace(/\D/g, "").length !== 14) {
      toast.error("Informe um CNPJ com 14 dígitos.");
      return;
    }
    consultaRef.current?.abort();
    const controller = new AbortController();
    consultaRef.current = controller;
    setConsultando(true);
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const dados = await consultarCnpj(cnpj, controller.signal);
      if (controller.signal.aborted) return;
      setForm((f) => ({ ...f, fiscal: { ...f.fiscal, ...dados } }));
      toast.success("Dados fiscais e endereço preenchidos. Confira antes de salvar.");
    } catch (error) {
      if (consultaRef.current !== controller) return;
      toast.error(controller.signal.aborted ? "A consulta demorou demais. Tente novamente." : error instanceof Error ? error.message : "Não foi possível consultar o CNPJ.");
    } finally {
      clearTimeout(timeout);
      if (consultaRef.current === controller) {
        consultaRef.current = null;
        setConsultando(false);
      }
    }
  };

  useEffect(() => {
    if (!aberto) return;
    const base =
      cliente ??
      ({ ...vazio, codigo: proximoCodigo(clientes), ultimaCompra: hojeISO() } as Cliente);
    const sep = separarDocumento(base);
    setForm(sep.fiscal?.logradouro || !sep.endereco ? sep : { ...sep, fiscal: { ...sep.fiscal, logradouro: sep.endereco, bairro: sep.fiscal?.bairro ?? sep.bairro } });
    setTelefone(mascaraTelefone(base.telefone));
    setConsultando(false);
  }, [aberto, cliente, clientes]);

  const set = <K extends keyof Cliente>(k: K, v: Cliente[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const campoFiscal = (k: keyof ClienteFiscal, rotulo: string, cls = "") => (
    <div key={k} className={`grid gap-2 ${cls}`}>
      <Label htmlFor={`cf-${k}`}>{rotulo}</Label>
      <Input
        id={`cf-${k}`}
        value={form.fiscal?.[k] ?? ""}
        onChange={(e) => setForm((f) => ({ ...f, fiscal: { ...f.fiscal, [k]: k === "uf" ? e.target.value.toUpperCase().slice(0, 2) : e.target.value } }))}
      />
    </div>
  );

  const submit = () => {
    const pendenciaIe = pendenciaIeCliente(form.fiscal);
    if (pendenciaIe) {
      toast.error(pendenciaIe);
      return;
    }
    if (!form.nome.trim()) {
      toast.error("Informe o nome do cliente.");
      return;
    }
    const digitos = telefone.replace(/\D/g, "");
    if (digitos && digitos.length < 10) {
      toast.error("Telefone incompleto — informe DDD + número.");
      return;
    }
    salvar({
      ...form,
      id: form.id || `c${Date.now()}`,
      codigo: form.codigo?.trim() || proximoCodigo(clientes),
      telefone: telefoneInternacional(telefone),
      documento: form.documento?.trim() || undefined,
      endereco: montarEndereco(form.fiscal),
      bairro: form.fiscal?.bairro?.trim() || undefined,
      valesSaldo: Math.max(0, Math.round(form.valesSaldo ?? 0)),
      consumoMedioDias: Math.max(1, Math.round(form.consumoMedioDias || 1)),
      fiscal: { ...form.fiscal, indicadorIe, inscricaoEstadual: indicadorIe === "2" ? "" : form.fiscal?.inscricaoEstadual ?? "" },
    });
    toast.success(cliente ? "Cliente atualizado." : "Cliente cadastrado.");
    setAberto(false);
  };

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent data-mobile-fullscreen="" className="flex max-h-[92vh] w-[95vw] flex-col gap-0 p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <DialogTitle>{cliente ? "Editar Cliente" : "Novo Cliente"}</DialogTitle>
          <DialogDescription>
            Dados essenciais de contato. Consumo médio e previsão de recompra são calculados
            automaticamente a partir dos pedidos.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="gerais" className="flex min-h-0 flex-1 flex-col gap-0">
          <TabsList className="mx-6 mt-4 flex h-auto shrink-0 flex-wrap justify-start gap-1 p-1">
            <TabsTrigger value="gerais">Dados gerais</TabsTrigger>
            <TabsTrigger value="endereco">Endereço</TabsTrigger>
            <TabsTrigger value="vales">Vales e parceria</TabsTrigger>
            <TabsTrigger value="fiscal">Fiscal</TabsTrigger>
          </TabsList>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 sm:min-h-[340px]">
          <TabsContent value="gerais" className="mt-0 grid gap-4">
          <h3 className="text-sm font-semibold">Dados gerais e contato</h3>
          <div className="grid gap-4 sm:grid-cols-[110px_minmax(0,1fr)]">
            <div className="grid gap-2">
              <Label htmlFor="ccodigo">Código</Label>
              <Input
                id="ccodigo"
                value={form.codigo ?? ""}
                onChange={(e) => set("codigo", e.target.value)}
                placeholder="01"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cnome">Nome</Label>
              <Input
                id="cnome"
                value={form.nome}
                onChange={(e) => set("nome", e.target.value)}
                placeholder="Ex.: Padaria Pão Quente"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="ctel">Telefone / WhatsApp</Label>
              <Input
                id="ctel"
                type="tel"
                inputMode="numeric"
                value={telefone}
                onChange={(e) => setTelefone(mascaraTelefone(e.target.value))}
                placeholder="(11) 98888-0000"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cdoc">CPF (opcional)</Label>
              <Input
                id="cdoc"
                value={form.documento ?? ""}
                onChange={(e) => set("documento", e.target.value)}
                placeholder="000.000.000-00"
              />
            </div>
          </div>

          </TabsContent>

          <TabsContent value="vales" className="mt-0 grid gap-4">
          <h3 className="text-sm font-semibold">Vales e parceria</h3>
          <div className="grid gap-2">
            <Label htmlFor="cvales">Saldo de vales (galões)</Label>
            <Input
              id="cvales"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={String(form.valesSaldo ?? 0)}
              onChange={(e) => set("valesSaldo", Math.max(0, Number(e.target.value) || 0))}
              placeholder="0"
            />
            <p className="text-xs text-muted-foreground">
              Vales já pagos pelo cliente e ainda não retirados. É somado na venda de pacotes e
              descontado nos resgates.
            </p>
          </div>



          <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <span>
              <span className="block text-sm font-medium">É Empresa Parceira</span>
              <span className="block text-xs text-muted-foreground">
                Habilita a tabela de comissões por unidade na ficha do cliente.
              </span>
            </span>
            <Switch checked={!!form.parceiro} onCheckedChange={(v) => set("parceiro", v)} />
          </label>
          </TabsContent>
          <TabsContent value="endereco" className="mt-0 grid gap-4">
          <h3 className="text-sm font-semibold">Endereço de entrega</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {CAMPOS_ENDERECO.map(([k, rotulo, cls]) => campoFiscal(k, rotulo, cls))}
          </div>
          </TabsContent>
          <TabsContent value="fiscal" className="mt-0 grid gap-3">
            <h3 className="text-sm font-semibold">Dados da empresa para nota fiscal (opcional)</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="cf-cnpj">CNPJ</Label>
                <div data-mobile-inline-grid="" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <Input id="cf-cnpj" inputMode="numeric" disabled={consultando} value={form.fiscal?.cnpj ?? ""} onChange={(e) => setForm((f) => ({ ...f, fiscal: { ...f.fiscal, cnpj: e.target.value } }))} placeholder="00.000.000/0001-00" />
                  <Button type="button" variant="outline" disabled={consultando} onClick={buscarDados}>
                    {consultando ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} {consultando ? "Buscando…" : "Buscar dados"}
                  </Button>
                </div>
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="cf-indicadorIe">Tipo de Contribuinte (Indicador IE)</Label>
                <Select value={indicadorIe} onValueChange={(v) => {
                  if (v !== "1" && v !== "2" && v !== "9") return;
                  setForm((f) => ({ ...f, fiscal: { ...f.fiscal, indicadorIe: v, ...(v === "2" ? { inscricaoEstadual: "" } : {}) } }));
                }}>
                  <SelectTrigger id="cf-indicadorIe"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 - Contribuinte ICMS</SelectItem>
                    <SelectItem value="2">2 - Contribuinte Isento de IE</SelectItem>
                    <SelectItem value="9">9 - Não Contribuinte</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="cf-inscricaoEstadual">Inscrição Estadual{indicadorIe === "1" ? " (obrigatória)" : ""}</Label>
                <Input id="cf-inscricaoEstadual" disabled={indicadorIe === "2"} required={indicadorIe === "1"} value={form.fiscal?.inscricaoEstadual ?? ""} onChange={(e) => setForm((f) => ({ ...f, fiscal: { ...f.fiscal, inscricaoEstadual: e.target.value } }))} />
              </div>
              {CAMPOS_FISCAIS.map(([k, rotulo, cls]) => campoFiscal(k, rotulo, cls))}
            </div>
          </TabsContent>
        </div>
        </Tabs>


        <DialogFooter className="shrink-0 border-t border-border bg-background px-6 py-4">
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={submit}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
