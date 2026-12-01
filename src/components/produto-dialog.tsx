import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Upload } from "lucide-react";
import { z } from "zod";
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
import { Campo } from "@/components/ui/campo";
import { InputNumero } from "@/components/ui/input-numero";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SelectComCadastro } from "@/components/select-com-cadastro";
import { ProdutoFoto } from "@/components/produto-foto";
import { useEstoque } from "@/context/estoque";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { arquivoParaMiniatura } from "@/lib/imagem";
import {
  CATEGORIAS_SUGERIDAS,
  fiscalProdutoComPadrao,
  brl,
  margemReal,
  medidaPrincipal,
  nomeEmbalagem,
  daUnidadeInterna,
  paraUnidadesInternas,
  precoSugerido,
  unidPorFardo,
  type ModalidadeProduto,
  type Produto,
} from "@/lib/erp";

const produtoSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do produto.").max(120, "O nome deve ter até 120 caracteres."),
  categoria: z.string().trim().min(1, "Selecione ou cadastre uma categoria.").max(80),
  unidade: z.string().trim().max(30),
  unidadesPorFardo: z.number().int().min(1).max(100_000),
  // Caixas/fardos podem ser fracionados (sobras avulsas); arredonda ao salvar.
  quantidadeAtual: z.number().min(0).max(100_000_000),
  quantidadeMinima: z.number().min(0).max(100_000_000),
});

const vazio: Produto = {
  id: "",
  nome: "",
  categoria: "",
  marca: "",
  unidade: "",
  imagemUrl: "",
  precoCusto: 0,
  precoVenda: 0,
  estoqueMinimo: 0,
  retornavel: false,
  estoqueCheio: 0,
  estoqueVazio: 0,
  custoCasco: 0,
  custoEnvase: 0,
  unidadesPorFardo: 1,
  precoCustoFardo: 0,
  precoFardo: 0,
  margemDesejada: 0,
  precoVendaCasco: 0,
  descontoCompleta: 0,
  promoQtd: 0,
  promoPreco: 0,
  patrimonioCascos: 0,
  subLoja: false,
};


export function ProdutoDialog({
  produto,
  children,
}: {
  produto?: Produto;
  children: ReactNode;
}) {
  const { salvar, produtos } = useEstoque();
  const [aberto, setAberto] = useState(false);
  const [form, setForm] = useState<Produto>(() => ({
    ...(produto ?? vazio),
    fiscal: fiscalProdutoComPadrao(produto?.fiscal),
  }));
  const [quantidadeAtual, setQuantidadeAtual] = useState(0);
  const [quantidadeMinima, setQuantidadeMinima] = useState(0);
  const arquivoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (aberto) {
      const inicial = produto ?? vazio;
      setForm({ ...inicial, fiscal: fiscalProdutoComPadrao(inicial.fiscal) });
      setQuantidadeAtual(daUnidadeInterna(inicial.estoqueCheio, inicial));
      setQuantidadeMinima(daUnidadeInterna(inicial.estoqueMinimo, inicial));
    }
  }, [aberto, produto]);

  const [novoCodigo, setNovoCodigo] = useState("");
  const adicionarCodigo = () => {
    const codigo = novoCodigo.trim();
    if (!codigo) return;
    const atuais = form.codigosBarras ?? [];
    if (atuais.includes(codigo)) { toast.error("Esse código já está cadastrado."); return; }
    set("codigosBarras", [...atuais, codigo]);
    setNovoCodigo("");
  };
  const set = <K extends keyof Produto>(k: K, v: Produto[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const modalidades = form.modalidades ?? [];
  const setModalidades = (lista: ModalidadeProduto[]) => set("modalidades", lista);
  const setModalidade = (id: string, dados: Partial<ModalidadeProduto>) =>
    setModalidades(modalidades.map((m) => (m.id === id ? { ...m, ...dados } : m)));
  // Produtos elegíveis para compor uma modalidade (nunca o próprio produto).
  const produtosComposicao = produtos;

  const upf = unidPorFardo(form);
  const usaEmbalagem = medidaPrincipal(form.unidade) === "fardo";
  const nomeMedida = usaEmbalagem ? nomeEmbalagem(form.unidade) : { singular: "unidade", plural: "unidades" };
  const totalAtual = paraUnidadesInternas(quantidadeAtual, form);
  const totalMinimo = paraUnidadesInternas(quantidadeMinima, form);
  const sugerido = precoSugerido(form.precoCusto, form.margemDesejada);
  const margem = margemReal(form.precoCusto, form.precoVenda);

  const escolherArquivo = async (file?: File | null) => {
    if (!file) return;
    try {
      const url = await arquivoParaMiniatura(file);
      set("imagemUrl", url);
      toast.success("Foto carregada!");
    } catch {
      toast.error("Não foi possível carregar essa imagem.");
    }
  };

  const submit = () => {
    const validacao = produtoSchema.safeParse({
      nome: form.nome,
      categoria: form.categoria,
      unidade: form.unidade ?? "",
      unidadesPorFardo: form.unidadesPorFardo,
      quantidadeAtual,
      quantidadeMinima,
    });
    if (!validacao.success) {
      toast.error(validacao.error.issues[0]?.message ?? "Revise os dados do produto.");
      return;
    }
    if (usaEmbalagem && upf <= 1) {
      toast.error(`Informe quantas unidades vêm em cada ${nomeMedida.singular}.`);
      return;
    }
    const modalidadesLimpa = modalidades.map((m) => ({
      ...m,
      // Linhas incompletas (produto não escolhido ou qtd inválida) são descartadas.
      composicao: m.composicao.filter((c) => c.produtoId && c.qtd > 0),
    }));
    for (const m of modalidadesLimpa) {
      if (!m.nome.trim()) {
        toast.error("Toda modalidade precisa de um nome.");
        return;
      }
    }
    salvar({
      ...form,
      id: form.id || `p${Date.now()}`,
      estoqueCheio: Math.round(totalAtual),
      estoqueMinimo: Math.round(totalMinimo),
      estoqueVazio: form.retornavel ? form.estoqueVazio : 0,
      modalidades: modalidadesLimpa,
    });
    toast.success(produto ? "Produto atualizado!" : "Produto cadastrado!");
    setAberto(false);
  };

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent data-mobile-fullscreen="" className="flex max-h-[92vh] w-[95vw] flex-col gap-0 p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <DialogTitle>{produto ? "Editar Produto" : "Novo Produto"}</DialogTitle>
          <DialogDescription>
            Preencha os dados do item e o controle de vasilhames retornáveis.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="gerais" className="flex min-h-0 flex-1 flex-col gap-0">
          <TabsList className="mx-6 mt-4 flex h-auto shrink-0 flex-wrap justify-start gap-1 p-1">
            <TabsTrigger value="gerais">Dados gerais</TabsTrigger>
            <TabsTrigger value="estoque">Estoque e embalagem</TabsTrigger>
            <TabsTrigger value="preco">Precificação</TabsTrigger>
            <TabsTrigger value="promo">Promoção / Atacado</TabsTrigger>
            <TabsTrigger value="modalidades">Modalidades</TabsTrigger>
            <TabsTrigger value="fiscal">Fiscal</TabsTrigger>
            <TabsTrigger value="barras">Códigos de barras</TabsTrigger>
          </TabsList>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 sm:min-h-[420px]">
          <TabsContent value="gerais" className="mt-0">
            <h3 className="mb-3 text-sm font-semibold">Dados gerais e identificação</h3>
            <div className="grid gap-4">
          <Campo label="Nome do produto" htmlFor="nome">
            <Input
              id="nome"
              value={form.nome}
              onChange={(e) => set("nome", e.target.value)}
              placeholder="Ex.: Galão Água Mineral 20L"
            />
          </Campo>

          <div className="flex items-center gap-3">
            <ProdutoFoto
              url={form.imagemUrl?.trim() || undefined}
              nome={form.nome || "produto"}
              className="size-14"
            />
            <Campo label="Foto do produto" htmlFor="imagem" className="flex-1">
              <div className="flex items-center gap-2">
                <Input
                  id="imagem"
                  value={form.imagemUrl?.startsWith("data:") ? "" : (form.imagemUrl ?? "")}
                  onChange={(e) => set("imagemUrl", e.target.value)}
                  placeholder={
                    form.imagemUrl?.startsWith("data:")
                      ? "Foto carregada do dispositivo"
                      : "Cole uma URL ou envie um arquivo"
                  }
                />
                <input
                  ref={arquivoRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void escolherArquivo(e.target.files?.[0])}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={() => arquivoRef.current?.click()}
                >
                  <Upload className="size-4" /> Enviar
                </Button>
              </div>
            </Campo>
          </div>

          <Campo label="Categoria">
            <SelectComCadastro
              tipo="categorias"
              valor={form.categoria}
              onChange={(v) => set("categoria", v)}
              opcoesExtras={CATEGORIAS_SUGERIDAS}
            />
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Marca">
              <SelectComCadastro
                tipo="marcas"
                valor={form.marca ?? ""}
                onChange={(v) => set("marca", v)}
              />
            </Campo>
            <Campo label="Unidade de medida">
              <SelectComCadastro
                tipo="unidades"
                valor={form.unidade ?? ""}
                onChange={(v) => set("unidade", v)}
              />
            </Campo>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 p-4">
            <div className="min-w-0 pr-4">
              <p className="text-sm font-medium">Ocultar da listagem principal do PDV</p>
              <p className="text-xs text-muted-foreground">
                O produto continua ativo para estoque, relatórios e CMV, mas não aparece como
                card na tela de vendas (útil para insumos e vasilhames avulsos).
              </p>
            </div>
            <Switch checked={!!form.ocultarPdv} onCheckedChange={(v) => set("ocultarPdv", v)} />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/5 p-4">
            <div className="min-w-0 pr-4">
              <p className="text-sm font-medium">Pertence à Sub-Loja / Setor Secundário</p>
              <p className="text-xs text-muted-foreground">
                As vendas deste item alimentam o caixa, as despesas e o DRE próprios da Sub-Loja.
              </p>
            </div>
            <Switch
              aria-label="Pertence à Sub-Loja / Setor Secundário"
              checked={!!form.subLoja}
              onCheckedChange={(v) => set("subLoja", v)}
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 p-4">
            <div className="min-w-0 pr-4">
              <p className="text-sm font-medium">Produto retornável</p>
              <p className="text-xs text-muted-foreground">
                Controla vasilhames cheios, vazios e patrimônio de cascos.
              </p>
            </div>
            <Switch checked={form.retornavel} onCheckedChange={(v) => set("retornavel", v)} />
          </div>

          {form.retornavel && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo label="Vazios no depósito" htmlFor="vazio">
                <InputNumero
                  id="vazio"
                  valor={form.estoqueVazio}
                  onValor={(n) => set("estoqueVazio", n)}
                />
              </Campo>
              <Campo label="Custo do casco (R$)" htmlFor="casco">
                <InputNumero
                  id="casco"
                  decimal
                  valor={form.custoCasco}
                  onValor={(n) => set("custoCasco", n)}
                />
              </Campo>
              <Campo label="Preço de venda do casco (R$)" htmlFor="venda-casco">
                <InputNumero
                  id="venda-casco"
                  decimal
                  valor={form.precoVendaCasco}
                  onValor={(n) => set("precoVendaCasco", n)}
                />
              </Campo>
              <Campo label="Custo do envase (R$)" htmlFor="envase">
                <InputNumero
                  id="envase"
                  decimal
                  valor={form.custoEnvase}
                  onValor={(n) => set("custoEnvase", n)}
                />
              </Campo>
            </div>
          )}
            </div>
          </TabsContent>
          <TabsContent value="estoque" className="mt-0">
            <h3 className="mb-3 text-sm font-semibold">Estoque e embalagem</h3>
            <div className="grid gap-4">
          <div>
            <p className="text-sm font-medium">Fardo / caixa</p>
            <p className="mb-3 text-xs text-muted-foreground">
              Informe quantas unidades vêm no fardo para o sistema converter as baixas de estoque
              automaticamente nas vendas avulsas e fechadas.
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Campo label="Unidades por fardo/caixa" htmlFor="upf">
                <InputNumero
                  id="upf"
                  min={1}
                  valor={form.unidadesPorFardo}
                  onValor={(n) => set("unidadesPorFardo", Math.max(1, n || 1))}
                />
              </Campo>
              <Campo label="Preço de Custo do Fardo (R$)" htmlFor="custo-fardo">
                <InputNumero
                  id="custo-fardo"
                  decimal
                  valor={form.precoCustoFardo}
                  onValor={(v) => {
                    setForm((f) => ({
                      ...f,
                      precoCustoFardo: v,
                      precoCusto: upf > 1 ? Math.round((v / upf) * 100) / 100 : f.precoCusto,
                    }));
                  }}
                />
              </Campo>
              <Campo label="Preço de Venda do Fardo (R$)" htmlFor="venda-fardo">
                <InputNumero
                  id="venda-fardo"
                  decimal
                  valor={form.precoFardo}
                  onValor={(n) => set("precoFardo", n)}
                />
              </Campo>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label={`Quantidade mínima (em ${nomeMedida.plural})`} htmlFor="min">
              <InputNumero
                id="min"
                min={0}
                valor={quantidadeMinima}
                onValor={(n) => setQuantidadeMinima(Math.max(0, n))}
              />
            </Campo>
            <Campo label={`Quantidade atual (em ${nomeMedida.plural})`} htmlFor="cheio">
              <InputNumero
                id="cheio"
                min={0}
                valor={quantidadeAtual}
                onValor={(n) => setQuantidadeAtual(Math.max(0, n))}
              />
            </Campo>
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Total no estoque: <strong>{totalAtual} {totalAtual === 1 ? "garrafa" : "garrafas"}</strong>{" "}
              ({quantidadeAtual} {quantidadeAtual === 1 ? nomeMedida.singular : nomeMedida.plural}).
            </p>
          </div>

            </div>
          </TabsContent>
          <TabsContent value="preco" className="mt-0">
            <h3 className="mb-3 text-sm font-semibold">Precificação inteligente</h3>
            <div className="grid gap-4">
          <div>
            
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo label="Preço de Custo Unitário (R$)" htmlFor="custo">
                <InputNumero
                  id="custo"
                  decimal
                  valor={form.precoCusto}
                  onValor={(n) => set("precoCusto", n)}
                />
              </Campo>
              <Campo label="Margem de Lucro Desejada (%)" htmlFor="margem">
                <InputNumero
                  id="margem"
                  decimal
                  valor={form.margemDesejada}
                  onValor={(n) => set("margemDesejada", n)}
                />
              </Campo>
              <Campo label="Valor do Lucro Previsto (R$)" htmlFor="lucro-prev">
                <Input id="lucro-prev" readOnly value={brl(sugerido - form.precoCusto)} />
              </Campo>
              <Campo label="Preço de Venda Sugerido (R$)" htmlFor="sugerido">
                <div className="flex items-center gap-2">
                  <Input id="sugerido" readOnly value={brl(sugerido)} />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => set("precoVenda", sugerido)}
                  >
                    Usar
                  </Button>
                </div>
              </Campo>
              <Campo
                label="Preço de Venda Praticado (R$)"
                htmlFor="venda"
                className="sm:col-span-2"
              >
                <InputNumero
                  id="venda"
                  decimal
                  valor={form.precoVenda}
                  onValor={(n) => set("precoVenda", n)}
                />
              </Campo>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={`rounded-lg border p-3 ${margem < 0 ? "border-destructive/40 bg-destructive/5" : "border-success/40 bg-success/5"}`}>
                <p className="text-xs text-muted-foreground">Margem real praticada</p>
                <p className={`text-2xl font-bold tabular-nums ${margem < 0 ? "text-destructive" : "text-success"}`}>{margem.toFixed(2)}%</p>
              </div>
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                <p className="text-xs text-muted-foreground">Lucro por unidade</p>
                <p className="text-2xl font-bold tabular-nums">{brl(form.precoVenda - form.precoCusto)}</p>
              </div>
            </div>
          </div>
          <Campo
            label="Desconto automático por unidade (R$)"
            htmlFor="desc-completa"
          >
            <InputNumero
              id="desc-completa"
              decimal
              valor={form.descontoCompleta}
              onValor={(n) => set("descontoCompleta", n)}
            />
          </Campo>
            </div>
          </TabsContent>
          <TabsContent value="promo" className="mt-0">
            <h3 className="mb-3 text-sm font-semibold">Promoção / Tabela de atacado</h3>
            <div className="grid gap-4">
          <div>
            
            <p className="mb-3 text-xs text-muted-foreground">
              Regra progressiva: a cada X unidades, o lote sai pelo preço do combo. As unidades
              restantes seguem no preço avulso.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo label="A cada quantas unidades" htmlFor="promo-qtd">
                <InputNumero
                  id="promo-qtd"
                  valor={form.promoQtd}
                  onValor={(n) => set("promoQtd", Math.max(0, n))}
                />
              </Campo>
              <Campo label="Preço do combo (R$)" htmlFor="promo-preco">
                <InputNumero
                  id="promo-preco"
                  decimal
                  valor={form.promoPreco}
                  onValor={(n) => set("promoPreco", n)}
                />
              </Campo>
            </div>
            {form.promoQtd > 1 && form.promoPreco > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">
                {form.promoQtd} un. por <strong>{brl(form.promoPreco)}</strong> · avulsa{" "}
                <strong>{brl(form.precoVenda)}</strong>
              </p>
            )}
          </div>
            </div>
          </TabsContent>
          <TabsContent value="fiscal" className="mt-0">
            <h3 className="mb-1 text-sm font-semibold">Cadastro fiscal</h3>
            <p className="mb-4 text-xs text-muted-foreground">Dados guardados para a futura emissão de nota fiscal. Confirme os códigos com seu contador.</p>
            <div className="grid gap-4 sm:grid-cols-3">
              {([
                ["ncm", "NCM", "Ex.: 2201.10.00"],
                ["cest", "CEST", "Ex.: 03.002.00"],
                ["cfop", "CFOP", "Ex.: 5102"],
                ["cstCsosn", "CST / CSOSN", "Ex.: 102"],
                ["ean", "Código de barras (EAN/GTIN)", "Ex.: 7891234567890"],
                ["unidadeComercial", "Unidade comercial", "Ex.: UN, CX, FD"],
              ] as const).map(([k, rotulo, ph]) => (
                <Campo key={k} label={rotulo} htmlFor={`fiscal-${k}`}>
                  <Input id={`fiscal-${k}`} value={form.fiscal?.[k] ?? ""} placeholder={ph} onChange={(e) => set("fiscal", { ...form.fiscal, [k]: e.target.value })} />
                </Campo>
              ))}
              <Campo label="Origem da mercadoria" htmlFor="fiscal-origem" className="sm:col-span-3">
                <Select value={form.fiscal?.origem ?? ""} onValueChange={(v) => set("fiscal", { ...form.fiscal, origem: v })}>
                  <SelectTrigger id="fiscal-origem"><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {["0 - Nacional", "1 - Estrangeira (importação direta)", "2 - Estrangeira (mercado interno)", "3 - Nacional com mais de 40% de conteúdo importado", "4 - Nacional (processos produtivos básicos)", "5 - Nacional com até 40% de conteúdo importado", "6 - Estrangeira sem similar nacional (importação direta)", "7 - Estrangeira sem similar nacional (mercado interno)", "8 - Nacional com mais de 70% de conteúdo importado"].map((o) => <SelectItem key={o} value={o.slice(0, 1)}>{o}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Campo>
            </div>
            <p className="mb-3 mt-5 text-sm font-medium">Alíquotas (%)</p>
            <div className="grid gap-4 sm:grid-cols-4">
              {([["aliquotaIcms", "ICMS"], ["aliquotaPis", "PIS"], ["aliquotaCofins", "COFINS"], ["aliquotaIpi", "IPI"]] as const).map(([k, rotulo]) => (
                <Campo key={k} label={rotulo} htmlFor={`fiscal-${k}`}>
                  <InputNumero id={`fiscal-${k}`} decimal valor={form.fiscal?.[k] ?? 0} onValor={(n) => set("fiscal", { ...form.fiscal, [k]: n })} />
                </Campo>
              ))}
            </div>
            <Campo label="Observações fiscais" htmlFor="fiscal-obs" className="mt-4">
              <Input id="fiscal-obs" value={form.fiscal?.observacoes ?? ""} onChange={(e) => set("fiscal", { ...form.fiscal, observacoes: e.target.value })} placeholder="Ex.: substituição tributária, benefício fiscal…" />
            </Campo>
          </TabsContent>
          <TabsContent value="barras" className="mt-0">
            <h3 className="mb-1 text-sm font-semibold">Códigos de barras</h3>
            <p className="mb-4 text-xs text-muted-foreground">Cadastre um ou mais códigos (ex.: da unidade e do fardo). Com o cursor no campo, você pode usar o leitor: ele digita o código e o Enter adiciona.</p>
            <div className="flex gap-2">
              <Input id="novo-codigo-barras" inputMode="numeric" value={novoCodigo} onChange={(e) => setNovoCodigo(e.target.value)} placeholder="Digite ou leia o código" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); adicionarCodigo(); } }} />
              <Button type="button" variant="outline" onClick={adicionarCodigo}><Plus className="size-4" />Adicionar</Button>
            </div>
            {(form.codigosBarras ?? []).length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Nenhum código cadastrado.</p> : (
              <ul className="mt-4 grid gap-2">
                {(form.codigosBarras ?? []).map((c) => (
                  <li key={c} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                    <span className="font-mono text-sm">{c}</span>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remover código ${c}`} onClick={() => set("codigosBarras", (form.codigosBarras ?? []).filter((x) => x !== c))}><Trash2 className="size-4 text-destructive" /></Button>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
          <TabsContent value="modalidades" className="mt-0">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">Modalidades / Opções do produto</p>
                <p className="text-xs text-muted-foreground">
                  Formas de venda com baixa composta no estoque (ex.: Troca de Refil, Venda
                  Completa). No PDV, o card mostra um seletor com estas opções.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() =>
                  setModalidades([
                    ...modalidades,
                    {
                      id: crypto.randomUUID(),
                      nome: "",
                      preco: form.precoVenda || 0,
                      composicao: [{ produtoId: "", qtd: 1 }],
                    },
                  ])
                }
              >
                <Plus className="size-4" /> Adicionar
              </Button>
            </div>
            {modalidades.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Nenhuma modalidade cadastrada — o produto é vendido apenas no formato padrão.
              </p>
            )}
            <div className="flex flex-col gap-3">
              {modalidades.map((m) => (
                <div key={m.id} className="rounded-lg border border-border bg-muted/30 p-3">
                  <div className="flex items-start gap-2">
                    <div className="grid flex-1 gap-3 sm:grid-cols-2">
                      <Campo label="Nome da modalidade">
                        <Input
                          value={m.nome}
                          onChange={(e) => setModalidade(m.id, { nome: e.target.value })}
                          placeholder="Ex.: Troca de Refil"
                        />
                      </Campo>
                      <Campo label="Preço de venda (R$)">
                        <InputNumero
                          decimal
                          valor={m.preco}
                          onValor={(n) => setModalidade(m.id, { preco: n })}
                        />
                      </Campo>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remover modalidade"
                      className="mt-5 shrink-0 text-destructive"
                      onClick={() => setModalidades(modalidades.filter((x) => x.id !== m.id))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  <p className="mb-2 mt-3 text-xs font-medium text-muted-foreground">
                    Composição de estoque (baixa por unidade vendida) — pode incluir o próprio
                    produto. Se ficar vazia, a modalidade consome 1 unidade dele por venda.
                  </p>
                  <div className="flex flex-col gap-2">
                    {m.composicao.map((c, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Select
                          value={c.produtoId}
                          onValueChange={(v) =>
                            setModalidade(m.id, {
                              composicao: m.composicao.map((x, i) =>
                                i === idx ? { ...x, produtoId: v } : x,
                              ),
                            })
                          }
                        >
                          <SelectTrigger className="flex-1">
                            <SelectValue placeholder="Selecione o produto" />
                          </SelectTrigger>
                          <SelectContent>
                            {produtosComposicao.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.nome}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <div className="w-24 shrink-0">
                          <InputNumero
                            min={1}
                            valor={c.qtd}
                            onValor={(n) =>
                              setModalidade(m.id, {
                                composicao: m.composicao.map((x, i) =>
                                  i === idx ? { ...x, qtd: Math.max(1, n || 1) } : x,
                                ),
                              })
                            }
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Remover item da composição"
                          className="shrink-0 text-destructive"
                          onClick={() =>
                            setModalidade(m.id, {
                              composicao: m.composicao.filter((_, i) => i !== idx),
                            })
                          }
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-fit"
                      onClick={() =>
                        setModalidade(m.id, {
                          composicao: [...m.composicao, { produtoId: "", qtd: 1 }],
                        })
                      }
                    >
                      <Plus className="size-4" /> Item da composição
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          </TabsContent>
        </div>
        </Tabs>

        <DialogFooter className="shrink-0 border-t border-border bg-background px-6 py-4">
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={submit}>{produto ? "Salvar alterações" : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
