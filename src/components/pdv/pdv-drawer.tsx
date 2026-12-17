import { supabase } from "@/integrations/supabase/client";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useLeitorPdv } from "@/hooks/use-leitor-pdv";
import { ProdutoFoto } from "@/components/produto-foto";
import { ChevronDown, ChevronUp, Loader2, Plus, Printer, ShoppingCart, Ticket, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { InputNumero } from "@/components/ui/input-numero";
import { InputMoeda } from "@/components/ui/input-moeda";
import { Campo } from "@/components/ui/campo";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useCaixa } from "@/context/caixa";
import { useClientes } from "@/context/clientes";
import { useEstoque } from "@/context/estoque";
import { usePedidos } from "@/context/pedidos";
import { useEntregadores } from "@/context/entregadores";
import { useConfiguracoes } from "@/context/configuracoes";
import { useDespesas } from "@/context/despesas";
import { CATEGORIA_TAXA_CARTAO } from "@/lib/despesas";
import { calcularCmvItem } from "@/lib/sub-loja";

import { bairroDe, filtrarClientes, hojeISO, ordenarPorCodigo, rotuloCliente } from "@/lib/clientes";
import {
  brl,
  expandirComposicao,
  getDadosMedidaProduto,
  precoComDesconto,
  precoPorModo,
  totalComPromocao,
  unidPorFardo,
  rotuloEmbalagem,
  rotuloQuantidadeProduto,
  type ItemComposicao,
} from "@/lib/erp";
import { BALCAO } from "@/lib/entregadores";
import {
  resumoItens,
  totalItemPedido,
  type FormaPagamento,
  type ItemPedido,
  type Pedido,
} from "@/lib/pedidos";
import { ImprimirComprovante } from "@/components/pedidos/comprovante-pedido";
import { LABEL_MODO, saldoVasilhamesPedido, type ModoVenda } from "@/lib/vasilhames";
import { ajustarPagamentosVale, quantidadeValesResgatados } from "@/lib/vales";

type Parcela = { forma: FormaPagamento; valor: string };

/**
 * Linha do pedido: cada variação (produto + modo de venda + embalagem + preço)
 * é independente, permitindo o mesmo produto em "Venda completa" e "Troca de refil".
 */
type Linha = {
  key: string;
  produtoId: string;
  nome: string;
  modo: ModoVenda;
  embalagem: "un" | "fardo";
  qtd: number;
  preco: number;
  retornavel: boolean;
  /** Modalidade escolhida no card (quando o produto tem modalidades). */
  modalidadeId?: string;
  /** Baixa composta: produtos e quantidades por unidade vendida. */
  composicao?: ItemComposicao[];
};


/** Cliente padrão das vendas de balcão sem cadastro. */
const CONSUMIDOR_FINAL = "Consumidor Final / Balcão";

export function PdvDrawer({
  children,
  telaCheia = false,
  onFechar,
}: {
  children?: ReactNode;
  /** Abre a venda ocupando a tela inteira (tela PDV); continua aberta após cada venda. */
  telaCheia?: boolean;
  onFechar?: () => void;
}) {
  const { produtos, baixaVenda } = useEstoque();
  const { clientes, registrarCompra, ajustarDivida, ajustarVasilhames, ajustarVales, ajustarCredito } =
    useClientes();
  const { criar } = usePedidos();
  const { caixaAberto } = useCaixa();
  const { opcoes } = useEntregadores();
  const { metodosAtivos, taxaDe } = useConfiguracoes();
  const { adicionarDespesa } = useDespesas();
  // Formas de pagamento vêm das Configurações (globais) e atualizam na hora.
  // "Vale" é sempre oferecido: é resgate de crédito já pago pelo cliente.
  const formasDisponiveis = [
    ...new Set([...(metodosAtivos as FormaPagamento[]), "Vale" as FormaPagamento]),
  ];

  const [aberto, setAberto] = useState(telaCheia);
  const [busca, setBusca] = useState("");
  const [codigoBarras, setCodigoBarras] = useState("");
  const clienteInput = useRef<HTMLInputElement>(null);
  const tituloPdv = useRef<HTMLHeadingElement>(null);
  const [clienteId, setClienteId] = useState("");
  const [endereco, setEndereco] = useState("");
  // Linhas do pedido (variações independentes) e quantidade pendente por card.
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [qtds, setQtds] = useState<Record<string, string>>({});
  const [precos, setPrecos] = useState<Record<string, string>>({});

  const [vazios, setVazios] = useState("0");
  const [vaziosEditado, setVaziosEditado] = useState(false);
  const [modos, setModos] = useState<Record<string, ModoVenda>>({});
  // Embalagem escolhida por produto: unidade avulsa ou fardo fechado.
  const [embalagens, setEmbalagens] = useState<Record<string, "un" | "fardo">>({});
  // Modalidade escolhida por produto ("" = formato padrão do cadastro).
  const [modalidadeSel, setModalidadeSel] = useState<Record<string, string>>({});
  const [parcelas, setParcelas] = useState<Parcela[]>([{ forma: "PIX", valor: "" }]);
  const [trocoPara, setTrocoPara] = useState("");
  // Desconto manual aplicado sobre o total da venda.
  const [desconto, setDesconto] = useState(0);
  const [usarCredito, setUsarCredito] = useState(true);
  const [listaAberta, setListaAberta] = useState(false);
  const [destaque, setDestaque] = useState(0);
  const [entregador, setEntregador] = useState<string>(BALCAO);
  // Pacote de vales: entrada financeira que gera crédito, sem baixa de estoque.
  const [pacoteQtd, setPacoteQtd] = useState("");
  const [pacoteValorUnit, setPacoteValorUnit] = useState("");
  const [pacoteAberto, setPacoteAberto] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Pedido recém-criado aguardando impressão automática do comprovante.
  const [pedidoImprimir, setPedidoImprimir] = useState<Pedido | null>(null);

  const cliente = clientes.find((c) => c.id === clienteId);

  /**
   * Embalagem em uso: escolha do usuário ou, por padrão, a unidade principal
   * cadastrada no produto (regra global de unidade de medida).
   */
  const embalagemDe = (id: string): "un" | "fardo" => {
    const escolha = embalagens[id];
    if (escolha) return escolha;
    const p = produtos.find((x) => x.id === id);
    return p ? getDadosMedidaProduto(p).principal : "un";
  };

  /** Modalidade ativa no card do produto (undefined = formato padrão). */
  const modalidadeDe = (id: string) => {
    const p = produtos.find((x) => x.id === id);
    const sel = modalidadeSel[id];
    return p?.modalidades?.find((m) => m.id === sel);
  };

  /** Passo de incremento no carrinho: 1 unidade ou o fardo inteiro. */
  const passoDe = (id: string) => {
    const p = produtos.find((x) => x.id === id);
    if (!p) return 1;
    if (modalidadeDe(id)) return 1;
    return embalagemDe(id) === "fardo" ? unidPorFardo(p) : 1;
  };

  /**
   * Preço da unidade de venda escolhida:
   * fardo fechado = preço cheio do fardo; retornável = preço do modo (refil,
   * casco avulso ou venda completa). O desconto automático por unidade
   * cadastrado no produto é deduzido do preço praticado (no fardo, o
   * desconto é multiplicado pelas unidades do fardo). Modalidades têm
   * preço fechado próprio e não sofrem o desconto.
   */
  const precoPadrao = (id: string) => {
    const p = produtos.find((x) => x.id === id);
    if (!p) return 0;
    const modalidade = modalidadeDe(id);
    if (modalidade) return modalidade.preco;
    if (embalagemDe(id) === "fardo") {
      const base =
        p.precoFardo > 0
          ? p.precoFardo
          : Math.round(p.precoVenda * unidPorFardo(p) * 100) / 100;
      return precoComDesconto(base, p, unidPorFardo(p));
    }
    if (p.retornavel) return precoComDesconto(precoPorModo(p, modos[id] ?? "refil"), p);
    return precoComDesconto(p.precoVenda, p);
  };

  /** Preço praticado (com edição manual) na unidade de venda escolhida. */
  const precoVenda = (id: string) =>
    Math.max(0, Number(precos[id] ?? precoPadrao(id)) || 0);

  /**
   * Total exato da linha (R$), cravado em centavos:
   * fardo fechado = nº de fardos × preço do fardo (sem dividir por unidade);
   * avulso = promoção progressiva (combos fechados) + unidades restantes.
   */
  const totalLinha = (
    l: Pick<Linha, "produtoId" | "qtd" | "embalagem" | "preco" | "composicao">,
  ) => {
    const p = produtos.find((x) => x.id === l.produtoId);
    if (!p || l.qtd <= 0) return 0;
    // Modalidade: preço fechado por unidade vendida, sem promoção/embalagem.
    if (l.composicao && l.composicao.length > 0)
      return Math.round(l.qtd * l.preco * 100) / 100;
    if (l.embalagem === "fardo") {
      const fardos = Math.max(1, Math.round(l.qtd / unidPorFardo(p)));
      return Math.round(fardos * l.preco * 100) / 100;
    }
    return (
      Math.round(
        totalComPromocao(l.qtd, l.preco, p.promoQtd || 0, p.promoPreco || 0) * 100,
      ) / 100
    );
  };

  /** Leitor de código de barras: busca pelo código cadastrado ou EAN e adiciona 1 ao carrinho. */
  const lerCodigo = (codigo: string) => {
    const c = codigo.trim();
    if (!c) return;
    const p = produtos.find((x) => (x.codigosBarras ?? []).includes(c) || x.fiscal?.ean === c);
    if (!p) {
      toast.error(`Nenhum produto com o código ${c}.`);
      return;
    }
    adicionarLinha(p.id, 1);
    toast.success(`${p.nome} adicionado.`);
  };

  useLeitorPdv(aberto && !isSubmitting, (codigo, doCampoCliente) => {
    if (doCampoCliente) {
      // Os dígitos ficaram visíveis durante a detecção; uma leitura confirmada não é busca de cliente.
      setBusca("");
      setClienteId("");
      setListaAberta(false);
    }
    setCodigoBarras(codigo);
    lerCodigo(codigo);
  });

  /** Prévia do total do card antes de adicionar (usa os seletores atuais). */
  const totalPrevia = (id: string, qtdUnidades: number) =>
    totalLinha({
      produtoId: id,
      qtd: qtdUnidades,
      embalagem: embalagemDe(id),
      preco: precoVenda(id),
    });

  /** Adiciona a variação escolhida como uma nova linha do pedido. */
  const adicionarLinha = (id: string, qtdForcada?: number) => {
    const p = produtos.find((x) => x.id === id);
    if (!p) return;
    const passo = passoDe(id);
    const bruto = qtdForcada ?? Math.max(0, Math.floor(Number((qtds[id] ?? "").replace(",", ".")) || 0));
    if (bruto <= 0) {
      toast.error("Informe a quantidade antes de adicionar.");
      return;
    }
    const modalidade = modalidadeDe(id);
    const embalagem = modalidade ? "un" : embalagemDe(id);
    const modo: ModoVenda = !modalidade && p.retornavel ? (modos[id] ?? "refil") : "refil";
    const preco = precoVenda(id);
    const qtd = bruto * passo;
    const nomeLinha = modalidade ? `${p.nome} (${modalidade.nome})` : p.nome;
    setLinhas((ls) => {
      // Mesma variação e mesmo preço somam na linha existente; o resto vira linha nova.
      const i = ls.findIndex(
        (l) =>
          l.produtoId === id &&
          l.modo === modo &&
          l.embalagem === embalagem &&
          l.modalidadeId === modalidade?.id &&
          Math.abs(l.preco - preco) < 0.005,
      );
      if (i >= 0)
        return ls.map((l, idx) => (idx === i ? { ...l, qtd: l.qtd + qtd } : l));
      return [
        ...ls,
        {
          key: `${id}-${modo}-${embalagem}-${modalidade?.id ?? "padrao"}-${Date.now()}-${ls.length}`,
          produtoId: id,
          nome: nomeLinha,
          modo,
          embalagem,
          qtd,
          preco,
          retornavel: modalidade ? false : p.retornavel,
          modalidadeId: modalidade?.id,
          composicao: modalidade?.composicao,
        },
      ];
    });
    setQtds((s) => ({ ...s, [id]: "" }));
    toast.success(
      `${nomeLinha} adicionado${!modalidade && p.retornavel ? ` · ${LABEL_MODO[modo]}` : ""}`,
    );
  };


  const filtrados = useMemo(() => {
    return ordenarPorCodigo(filtrarClientes(clientes, busca)).slice(0, 8);
  }, [busca, clientes]);

  // Cada linha vira um item independente do pedido (produto + modo + embalagem).
  const itensFisicos: ItemPedido[] = linhas.map((l) => {
    const produto = produtos.find((p) => p.id === l.produtoId);
    const item: ItemPedido = {
      produtoId: l.produtoId,
      nome: l.nome,
      qtd: l.qtd,
      // Preço negociado apenas nesta venda — não altera o cadastro do produto.
      // O rateio abaixo existe somente para compatibilidade com módulos antigos;
      // o total oficial do fardo usa quantidadeEmbalagens × precoEmbalagem.
      precoUnit: l.qtd > 0 ? totalLinha(l) / l.qtd : 0,
      embalagem: l.embalagem,
      quantidadeEmbalagens:
        l.embalagem === "fardo"
          ? Math.max(
              1,
              Math.round(
                l.qtd /
                  unidPorFardo(produtos.find((p) => p.id === l.produtoId) ?? ({} as never)),
              ),
            )
          : undefined,
      precoEmbalagem: l.embalagem === "fardo" ? l.preco : undefined,
      rotuloEmbalagem:
        l.embalagem === "fardo"
          ? rotuloEmbalagem(
              produtos.find((p) => p.id === l.produtoId)?.unidade,
            ).singular.replace(/^./, (c) => c.toUpperCase())
          : undefined,
      retornavel: l.retornavel,
      modo: l.modo,
      composicao: l.composicao,
      subLoja: produto?.subLoja ?? false,
    };
    return { ...item, cmv: calcularCmvItem(item, produtos) };
  });


  const valesVendidos = Math.max(0, Math.floor(Number(pacoteQtd) || 0));
  const valorValeUnit = Math.max(0, Number(pacoteValorUnit) || 0);
  const itemPacote: ItemPedido[] =
    valesVendidos > 0
      ? [
          {
            produtoId: "",
            nome: `Pacote de Vales (${valesVendidos} vales)`,
            qtd: valesVendidos,
            precoUnit: valorValeUnit,
            retornavel: false,
            modo: "refil",
          },
        ]
      : [];
  const itens: ItemPedido[] = [...itensFisicos, ...itemPacote];

  const subtotal = Math.round(itens.reduce((s, i) => s + totalItemPedido(i), 0) * 100) / 100;
  const descontoAplicado = Math.min(Math.max(0, desconto), subtotal);
  // Crédito em R$ do cliente (troco deixado em pedidos anteriores) abate o total.
  const saldoCredito = cliente?.saldoCredito ?? 0;
  const creditoAplicado =
    usarCredito && saldoCredito > 0
      ? Math.round(Math.min(saldoCredito, subtotal - descontoAplicado) * 100) / 100
      : 0;
  const total = Math.round((subtotal - descontoAplicado - creditoAplicado) * 100) / 100;
  // Só as trocas de refil geram devolução de vasilhame vazio.
  const qtdRetornavel = itensFisicos
    .filter((i) => i.retornavel && i.modo === "refil")
    .reduce((s, i) => s + i.qtd, 0);

  const pagamentosEfetivos = ajustarPagamentosVale(total, parcelas.map((x) => ({ forma: x.forma, valor: Number(x.valor) || 0 })));
  const informado = pagamentosEfetivos.reduce((s, x) => s + x.valor, 0);
  const restante = Math.round((total - informado) * 100) / 100;
  const valorFiado = parcelas
    .filter((x) => x.forma === "Fiado")
    .reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const valorVale = pagamentosEfetivos
    .filter((x) => x.forma === "Vale")
    .reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const valesResgatados = quantidadeValesResgatados(itensFisicos, pagamentosEfetivos);
  const saldoVales = cliente?.valesSaldo ?? 0;
  // Taxa de maquininha: percentual configurado sobre cada parcela em cartão.
  const taxaCartao =
    Math.round(
      parcelas
        .filter((x) => x.forma === "Débito" || x.forma === "Crédito")
        .reduce((s, x) => s + ((Number(x.valor) || 0) * taxaDe(x.forma)) / 100, 0) * 100,
    ) / 100;
  const valorDinheiro = parcelas
    .filter((x) => x.forma === "Dinheiro")
    .reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const pagamento: FormaPagamento =
    pagamentosEfetivos.reduce<(typeof pagamentosEfetivos)[number] | null>(
      (m, x) => (!m || x.valor > m.valor ? x : m),
      null,
    )?.forma ?? "PIX";
  // Pré-preenche com a soma de retornáveis do carrinho, mas segue editável.
  const vaziosValor = vaziosEditado ? vazios : String(qtdRetornavel);
  const troco = Math.max(0, (Number(trocoPara) || 0) - valorDinheiro);

  const limpar = () => {
    setLinhas([]);
    setQtds({});
    setPrecos({});

    setModos({});
    setEmbalagens({});
    setVazios("0");
    setVaziosEditado(false);
    setTrocoPara("");
    setDesconto(0);
    setUsarCredito(true);
    setListaAberta(false);
    setPacoteQtd("");
    setPacoteValorUnit("");
    setParcelas([{ forma: "PIX", valor: "" }]);
    setBusca("");
    setCodigoBarras("");
    setClienteId("");
    setEndereco("");
  };

  const selecionar = (id: string) => {
    const c = clientes.find((x) => x.id === id);
    setClienteId(id);
    const enderecoPadrao = c
      ? [c.endereco?.trim(), c.bairro?.trim()]
          .filter((parte, indice, partes) =>
            indice === 0 || !partes[0]?.toLocaleLowerCase("pt-BR").includes(parte?.toLocaleLowerCase("pt-BR") ?? ""),
          )
          .filter(Boolean)
          .join(", ")
      : "";
    setEndereco(enderecoPadrao);
    setBusca(c ? rotuloCliente(c) : "");
    setListaAberta(false);
    // Fluxo por teclado: após escolher o cliente, o foco vai para os produtos.
    setTimeout(() => {
      const grade = document.getElementById("pdv-produtos");
      const alvo = grade?.querySelector<HTMLElement>("button, input, [tabindex]");
      alvo?.focus();
    }, 0);
  };

  const finalizar = async (imprimirApos = false) => {
    if (!caixaAberto) {
      toast.error("Abra o caixa para realizar vendas");
      return;
    }
    if (itens.length === 0) {
      toast.error("Adicione pelo menos um produto ao carrinho.");
      return;
    }
    if ((valorVale > 0 || valesVendidos > 0) && !cliente) {
      toast.error("Vales exigem um cliente cadastrado.");
      return;
    }
    if (valorVale > 0 && valesResgatados > saldoVales) {
      toast.error(
        `Saldo de vales insuficiente: cliente tem ${saldoVales} e a venda precisa de ${valesResgatados}.`,
      );
      return;
    }
    if (valesVendidos > 0 && valorValeUnit <= 0) {
      toast.error("Informe o valor de cada vale do pacote.");
      return;
    }
    if (restante > 0.009) {
      toast.error(`Falta informar ${brl(restante)} em formas de pagamento.`);
      return;
    }
    // Pagamento acima do total: o excedente em dinheiro é troco e não entra no caixa.
    let excedente = Math.round(-restante * 100) / 100;
    if (excedente > 0.009 && valorDinheiro + 0.009 < excedente) {
      toast.error(`Pagamentos passam do total em ${brl(excedente)}. Ajuste os valores.`);
      return;
    }
    const pagamentosAjustados = pagamentosEfetivos
      .slice()
      .reverse()
      .map((x) => {
        if (excedente > 0 && x.forma === "Dinheiro") {
          const corte = Math.min(excedente, x.valor);
          excedente = Math.round((excedente - corte) * 100) / 100;
          return { ...x, valor: Math.round((x.valor - corte) * 100) / 100 };
        }
        return x;
      })
      .reverse()
      .filter((x) => x.valor > 0);
    const trocoInformado =
      restante < -0.009 ? Math.max(Number(trocoPara) || 0, valorDinheiro) : Number(trocoPara) || 0;
    if (valorFiado > 0 && !cliente) {
      toast.error("Vendas no fiado exigem um cliente cadastrado.");
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const nVazios = Math.max(0, Number(vaziosValor) || 0);
      const pedido = await criar({
      // Venda de balcão sem cadastro entra como consumidor final.
      clienteId: cliente?.id ?? "",
      clienteNome: cliente?.nome ?? CONSUMIDOR_FINAL,
      telefone: cliente?.telefone ?? "",
      // O endereço principal continua intacto; a edição vale somente para esta entrega.
      endereco: cliente?.endereco ?? endereco,
      enderecoEntrega: endereco.trim() || cliente?.endereco || "",
      bairro: cliente ? bairroDe(cliente) : "",
      itens,
      pagamentos: pagamentosAjustados,
      total,
      desconto: Math.round((descontoAplicado + creditoAplicado) * 100) / 100,
      pagamento,
      pago: valorFiado === 0,
      valorFiado,
      trocoPara: valorDinheiro > 0 ? trocoInformado || undefined : undefined,
      vaziosRecolhidos: nVazios,
      entregador: entregador || BALCAO,
      valesCredito: valesVendidos,
      valesResgatados,
      // Venda de balcão já sai concluída; entregas seguem em "pendente".
      status: (entregador || BALCAO) === BALCAO ? "concluido" : undefined,
      });

      // Pacote de vales não baixa estoque físico — só os itens de produto.
      await baixaVenda(
        itensFisicos.map((i) => ({
          produtoId: i.produtoId,
          qtd: i.qtd,
          modo: i.modo,
          composicao: i.composicao,
        })),
        nVazios,
        { clienteId: cliente?.id, pedidoId: pedido.id, numeroPedido: pedido.numero },
      );
      if (cliente) {
        if (creditoAplicado > 0) {
          await ajustarCredito(cliente.id, -creditoAplicado);
          await supabase.from("orders").update({ credito_usado: creditoAplicado }).eq("id", pedido.id);
        }
        if (valesVendidos > 0) await ajustarVales(cliente.id, valesVendidos);
        if (valesResgatados > 0) await ajustarVales(cliente.id, -valesResgatados);
        registrarCompra(cliente.id, resumoItens(itens), total, hojeISO(), pedido.id);
        // Débito lançado exatamente igual ao valor informado como fiado.
        if (valorFiado > 0) ajustarDivida(cliente.id, valorFiado);
        // Saldo líquido: uma devolução excedente também baixa empréstimos antigos.
        const deltaVasilhames = saldoVasilhamesPedido(
          expandirComposicao(itensFisicos, produtos),
          nVazios,
        );
        if (deltaVasilhames !== 0) await ajustarVasilhames(cliente.id, deltaVasilhames);
      }

      // Taxa da maquininha entra como despesa financeira do dia da venda.
      if (taxaCartao > 0) {
        adicionarDespesa({
          descricao: `Taxa de cartão — Pedido #${pedido.numero}`,
          categoria: CATEGORIA_TAXA_CARTAO,
          valor: taxaCartao,
          data: hojeISO(),
          forma: "Cartão",
          status: "Pago",
          observacoes: `Descontada automaticamente da venda de ${brl(total)}.`,
        });
      }

      toast.success(`Pedido #${pedido.numero} criado — ${brl(total)}`, {
        description: `${cliente?.nome ?? CONSUMIDOR_FINAL} · ${pagamento} · ${entregador}`,
      });
      if (imprimirApos) setPedidoImprimir(pedido);
      limpar();
      if (!telaCheia) setAberto(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível criar o pedido.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Dialog
      open={aberto}
      onOpenChange={(v) => {
        // Fechar por X, "Cancelar" ou clique fora zera o formulário por completo.
        if (!v) limpar();
        setAberto(v);
        if (!v) onFechar?.();
      }}
    >
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent
        data-mobile-fullscreen=""
        data-pdv-dialog=""
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          // No celular, não abrir o teclado virtual sem um toque do usuário.
          if (window.matchMedia("(max-width: 768px), (pointer: coarse)").matches) {
            tituloPdv.current?.focus({ preventScroll: true });
          } else {
            clienteInput.current?.focus({ preventScroll: true });
          }
        }}
        className={
          telaCheia
            ? "w-screen min-w-0 max-w-none sm:w-screen sm:max-w-none h-dvh sm:h-dvh max-h-dvh rounded-none sm:rounded-none p-0 overflow-hidden flex flex-col gap-0"
            : "min-w-0 sm:max-w-6xl sm:rounded-3xl p-0 shadow-2xl sm:max-h-[90vh] overflow-hidden flex flex-col gap-0"
        }
      >
        <DialogHeader className="p-6 pb-2 text-left">
          <DialogTitle ref={tituloPdv} tabIndex={-1} className="flex items-center gap-2">
            <ShoppingCart className="size-5 text-primary" />
            PDV
          </DialogTitle>
          <DialogDescription>
            Selecione o cliente, monte o carrinho e defina pagamento e entrega.
          </DialogDescription>
        </DialogHeader>

        {!caixaAberto && (
          <div className="mx-6 mb-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm font-medium text-destructive">
            Abra o caixa para realizar vendas — vá em “Caixa & Acerto” e abra a sessão do dia.
          </div>
        )}

        <ScrollArea className="w-full min-w-0 max-w-full min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-2">
          <div className="grid w-full min-w-0 max-w-full gap-6 pb-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            {/* Cliente + produtos */}
            <div className="flex w-full min-w-0 max-w-full flex-col gap-4">
              <Campo label="Código de barras (leitor)" htmlFor="pdv-codigo-barras">
                <Input
                  id="pdv-codigo-barras"
                  value={codigoBarras}
                  onChange={(e) => setCodigoBarras(e.target.value)}
                  placeholder="Passe o leitor ou digite o código e Enter"
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    e.stopPropagation();
                    lerCodigo(e.currentTarget.value);
                    setCodigoBarras("");
                  }}
                />
              </Campo>
              <div className="flex flex-col gap-2">
                <Campo
                  label="Cliente (opcional — nome, telefone ou código)"
                  htmlFor="pdv-cliente"
                >
                  <Popover open={listaAberta} onOpenChange={setListaAberta}>
                    <div className="relative flex items-center">
                      <PopoverTrigger asChild>
                        <span className="absolute inset-0 -z-10" aria-hidden />
                      </PopoverTrigger>
                      <Input
                        id="pdv-cliente"
                        ref={clienteInput}
                        className="pr-10"
                        placeholder={`Buscar cliente ou deixe vazio (${CONSUMIDOR_FINAL})`}
                        value={busca}
                        onChange={(e) => {
                          setBusca(e.target.value);
                          setClienteId("");
                          setListaAberta(true);
                          setDestaque(0);
                        }}
                        onClick={() => setListaAberta(true)}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                            e.preventDefault();
                            if (!listaAberta) {
                              setListaAberta(true);
                              setDestaque(0);
                              return;
                            }
                            if (filtrados.length === 0) return;
                            setDestaque((atual) => {
                              const proximo =
                                e.key === "ArrowDown"
                                  ? (atual + 1) % filtrados.length
                                  : (atual - 1 + filtrados.length) % filtrados.length;
                              document
                                .getElementById(`pdv-cliente-opcao-${filtrados[proximo].id}`)
                                ?.scrollIntoView({ block: "nearest" });
                              return proximo;
                            });
                          } else if (e.key === "Enter") {
                            if (listaAberta && filtrados.length > 0) {
                              e.preventDefault();
                              const alvo = filtrados[Math.min(destaque, filtrados.length - 1)];
                              selecionar(alvo.id);
                            }
                          } else if (e.key === "Escape") {
                            setListaAberta(false);
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={listaAberta ? "Fechar lista de clientes" : "Abrir lista de clientes"}
                        className="absolute right-0 size-9 text-muted-foreground"
                        onClick={() => setListaAberta((v) => !v)}
                      >
                        {listaAberta ? (
                          <ChevronUp className="size-4" />
                        ) : (
                          <ChevronDown className="size-4" />
                        )}
                      </Button>
                    </div>
                    <PopoverContent
                      align="start"
                      className="w-[var(--radix-popover-trigger-width)] min-w-0 max-w-[calc(100vw-1.5rem)] p-0"
                      onOpenAutoFocus={(e) => e.preventDefault()}
                    >
                      {filtrados.length === 0 ? (
                        <p className="px-3 py-2 text-sm text-muted-foreground">
                          Nenhum cliente encontrado.
                        </p>
                      ) : (
                        filtrados.map((c, indice) => (
                          <button
                            key={c.id}
                            id={`pdv-cliente-opcao-${c.id}`}
                            type="button"
                            onClick={() => selecionar(c.id)}
                            onMouseEnter={() => setDestaque(indice)}
                            className={`flex w-full flex-col items-start gap-0.5 border-b border-border px-3 py-2 text-left last:border-0 hover:bg-muted/60 ${
                              indice === destaque ? "bg-muted/60" : ""
                            }`}
                          >
                            <span className="text-sm font-medium">{rotuloCliente(c)}</span>
                            <span className="text-xs text-muted-foreground">
                              {bairroDe(c) || c.endereco} · {c.telefone}
                            </span>
                          </button>
                        ))
                      )}
                    </PopoverContent>
                  </Popover>
                </Campo>
                {cliente && (
                  <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{rotuloCliente(cliente)}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(cliente.divida ?? 0) > 0 && (
                          <Badge variant="destructive">Fiado: {brl(cliente.divida ?? 0)}</Badge>
                        )}
                        <Badge variant={saldoVales > 0 ? "default" : "secondary"}>
                          <Ticket className="mr-1 size-3" />
                          Saldo: {saldoVales} vales
                        </Badge>
                      </div>
                    </div>
                    <Campo label="Endereço de entrega" htmlFor="pdv-endereco">
                      <Input
                        id="pdv-endereco"
                        value={endereco}
                        onChange={(e) => setEndereco(e.target.value)}
                      />
                    </Campo>
                  </div>
                )}
              </div>

              <Separator />

              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium">Produtos</p>
                <div id="pdv-produtos" className="grid w-full min-w-0 max-w-full gap-3 sm:grid-cols-2">
                  {produtos.filter((p) => !p.ocultarPdv).map((p) => {
                    const upf = unidPorFardo(p);
                    const modalidadeAtiva = modalidadeDe(p.id);
                    // Produto com modalidades cadastradas: os modos antigos de
                    // vasilhame saem do card (as modalidades cobrem esses casos).
                    const temModalidades = (p.modalidades?.length ?? 0) > 0;
                    const medida = getDadosMedidaProduto(p);
                    const emFardo = embalagemDe(p.id) === "fardo";
                    const bruto = Math.max(
                      0,
                      Math.floor(Number((qtds[p.id] ?? "").replace(",", ".")) || 0),
                    );
                    const qUnidades = bruto * (emFardo ? upf : 1);
                    // Quantidade já adicionada ao pedido (todas as variações).
                    const noPedido = linhas
                      .filter((l) => l.produtoId === p.id)
                      .reduce((s, l) => s + l.qtd, 0);
                    const limparPreco = () =>
                      setPrecos((s2) => {
                        const next = { ...s2 };
                        delete next[p.id];
                        return next;
                      });
                    return (

                      <div
                        key={p.id}
                        className="relative flex w-full min-w-0 max-w-full flex-col gap-2 overflow-hidden rounded-xl border border-border bg-card p-4"
                      >
                        {/* Linha 1: foto + nome completo */}
                        <div className="flex min-w-0 items-start gap-3">
                          <ProdutoFoto
                            url={p.imagemUrl}
                            nome={p.nome}
                            className="size-[50px] shrink-0 rounded-lg"
                          />
                          <p className="min-w-0 flex-1 break-words text-sm font-semibold leading-snug">
                            {p.nome}
                          </p>
                        </div>


                        {/* Linha 2: preço base editável (R$ 00,00) */}
                        <div className="flex items-center gap-2">
                          <InputMoeda
                            id={`preco-${p.id}`}
                            className="h-9 w-full min-w-0 max-w-full rounded-lg text-sm font-semibold text-primary"
                            aria-label={`Preço de ${p.nome}`}
                            valor={precoVenda(p.id)}
                            onValor={(n) => setPrecos((s) => ({ ...s, [p.id]: String(n) }))}
                            onKeyDown={(e) => {
                              if (e.key !== "Enter") return;
                              e.preventDefault();
                              e.stopPropagation();
                              const q = document.getElementById(`qtd-${p.id}`) as HTMLInputElement | null;
                              q?.focus();
                              requestAnimationFrame(() => q?.select());
                            }}
                          />
                          <span className="shrink-0 text-xs font-normal text-muted-foreground">
                            {emFardo ? ` /${medida.rotulo.singular}` : " /un."}
                          </span>
                        </div>

                        {/* Linha 3: modalidades do produto (quando cadastradas) */}
                        {(p.modalidades?.length ?? 0) > 0 && (
                          <Select
                            value={modalidadeSel[p.id] ?? "padrao"}
                            onValueChange={(v) => {
                              setModalidadeSel((m) => ({
                                ...m,
                                [p.id]: v === "padrao" ? "" : v,
                              }));
                              limparPreco();
                            }}
                          >
                            <SelectTrigger className="h-9 w-full min-w-0 max-w-full text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="padrao">Água</SelectItem>
                              {p.modalidades!.map((m) => (
                                <SelectItem key={m.id} value={m.id}>
                                  {m.nome} — {brl(m.preco)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}

                        {/* Linha 3: seleção de embalagem e/ou modo do retornável */}
                        {!modalidadeAtiva && upf > 1 && (
                          <Select
                            value={embalagemDe(p.id)}
                            onValueChange={(v) => {
                              setEmbalagens((m) => ({
                                ...m,
                                [p.id]: v === "fardo" ? "fardo" : "un",
                              }));
                              limparPreco();
                            }}
                          >
                            <SelectTrigger className="h-9 w-full min-w-0 max-w-full text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="un">Unidade avulsa</SelectItem>
                              <SelectItem value="fardo">
                                {medida.rotulo.singular} fechada ({upf} un.)
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        )}

                        {!modalidadeAtiva && !temModalidades && p.retornavel && (
                          <Select
                            value={modos[p.id] ?? "refil"}
                            onValueChange={(v) => {
                              setModos((m) => ({ ...m, [p.id]: v as ModoVenda }));
                              // O preço acompanha o modo escolhido automaticamente.
                              limparPreco();
                            }}
                          >
                            <SelectTrigger className="h-9 w-full min-w-0 max-w-full text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {(Object.keys(LABEL_MODO) as ModoVenda[]).map((m) => (
                                <SelectItem key={m} value={m}>
                                  {LABEL_MODO[m]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}

                        {/* Rodapé: quantidade + adicionar (cada variação é uma linha) */}
                        <div data-pdv-quantity="" className="flex min-w-0 items-center gap-2 pt-1">
                          <Input
                            type="number"
                            min={0}
                            step={1}
                            inputMode="numeric"
                            className="h-9 w-full min-w-0 max-w-full sm:w-16 sm:shrink-0 text-center tabular-nums"
                            id={`qtd-${p.id}`}
                            aria-label={`Quantidade de ${p.nome}`}
                            placeholder="0"
                            value={qtds[p.id] ?? ""}
                            onChange={(e) =>
                              setQtds((s) => ({ ...s, [p.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                e.stopPropagation();
                                adicionarLinha(p.id);
                              }
                            }}
                          />
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {emFardo ? medida.rotulo.plural : "un."}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="ml-auto h-9 shrink-0"
                            onClick={() => adicionarLinha(p.id)}
                          >
                            <Plus className="size-4" />
                            {qUnidades > 0 ? brl(totalPrevia(p.id, qUnidades)) : "Adicionar"}
                          </Button>
                        </div>

                        {noPedido > 0 && (
                          <p className="text-[11px] text-muted-foreground">
                            No pedido: <strong>{rotuloQuantidadeProduto(noPedido, p)}</strong> em{" "}
                            {linhas.filter((l) => l.produtoId === p.id).length} linha(s)
                          </p>
                        )}
                      </div>

                    );
                  })}
                </div>
              </div>
            </div>

            {/* Resumo / pagamento */}
            <div className="flex w-full min-w-0 max-w-full flex-col gap-4">
              {qtdRetornavel > 0 && (
                <div className="flex flex-col gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                  <Campo
                    label={`Galões vazios recolhidos (${qtdRetornavel} retornáveis na venda)`}
                    htmlFor="pdv-vazios"
                  >
                    <Input
                      id="pdv-vazios"
                      type="number"
                      min={0}
                      value={vaziosValor}
                      onChange={(e) => {
                        setVaziosEditado(true);
                        setVazios(e.target.value);
                      }}
                    />
                  </Campo>
                  <p className="text-xs text-muted-foreground">
                    Preenchido automaticamente com os retornáveis do carrinho — edite se o cliente
                    não devolveu todos.
                  </p>
                </div>
              )}

              <div className="rounded-lg border border-primary/30 bg-primary/5">
                <button
                  type="button"
                  aria-expanded={pacoteAberto}
                  onClick={() => setPacoteAberto((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 p-3 text-left"
                >
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Ticket className="size-4 text-primary" /> Venda de pacote de vales
                    {valesVendidos > 0 && (
                      <span className="text-xs font-normal text-muted-foreground">
                        {valesVendidos} × {brl(valorValeUnit)}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`size-4 shrink-0 text-muted-foreground transition-transform ${
                      pacoteAberto ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {pacoteAberto && (
                  <div className="flex flex-col gap-2 px-3 pb-3">
                    <div className="flex items-center gap-2">
                      <Campo label="Qtd. de vales" htmlFor="pdv-vales-qtd">
                        <InputNumero
                          id="pdv-vales-qtd"
                          min={0}
                          valor={valesVendidos}
                          onValor={(n) => setPacoteQtd(String(Math.max(0, n)))}
                        />
                      </Campo>
                      <Campo label="Valor por vale (R$)" htmlFor="pdv-vales-valor">
                        <InputNumero
                          id="pdv-vales-valor"
                          decimal
                          min={0}
                          valor={valorValeUnit}
                          onValor={(n) => setPacoteValorUnit(String(Math.max(0, n)))}
                        />
                      </Campo>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {valesVendidos > 0
                        ? `${valesVendidos} vales × ${brl(valorValeUnit)} = ${brl(valesVendidos * valorValeUnit)} — entra no caixa e credita o saldo do cliente, sem baixar estoque.`
                        : "Venda de crédito antecipado: soma no caixa e credita vales ao cliente, sem baixa de estoque."}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:justify-between">
                  <p className="text-sm font-medium">Formas de pagamento</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setParcelas((ps) => [
                        ...ps,
                        { forma: "Dinheiro", valor: restante > 0 ? String(restante) : "" },
                      ])
                    }
                  >
                    <Plus className="size-4" /> Adicionar
                  </Button>
                </div>
                {parcelas.map((x, idx) => (
                  <div key={idx} data-pdv-payment="" className="flex w-full min-w-0 max-w-full items-center gap-2">
                    <Select
                      value={x.forma}
                      onValueChange={(v) =>
                        setParcelas((ps) =>
                          ps.map((y, i) => (i === idx ? { ...y, forma: v as FormaPagamento } : y)),
                        )
                      }
                    >
                      <SelectTrigger className="w-full min-w-0 max-w-full flex-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {formasDisponiveis.map((f) => (
                          <SelectItem key={f} value={f}>
                            {f === "Fiado" ? "Fiado / Caderneta" : f}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      className="w-full min-w-0 max-w-full sm:w-28"
                      placeholder="0,00"
                      value={x.forma === "Vale" ? String(pagamentosEfetivos[idx]?.valor ?? 0) : x.valor}
                      onChange={(e) =>
                        setParcelas((ps) =>
                          ps.map((y, i) => (i === idx ? { ...y, valor: e.target.value } : y)),
                        )
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9 shrink-0"
                      aria-label="Remover forma de pagamento"
                      disabled={parcelas.length === 1}
                      onClick={() => setParcelas((ps) => ps.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
                {valorVale > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Resgate em vale: <strong>{valesResgatados}</strong> galão(ões) ·{" "}
                    <strong>saldo do cliente: {saldoVales}</strong> · não entra como novo
                    faturamento no caixa.
                  </p>
                )}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <span className="text-muted-foreground">
                    Total: <strong className="tabular-nums">{brl(total)}</strong>
                  </span>
                  <span className="text-muted-foreground">
                    Informado: <strong className="tabular-nums">{brl(informado)}</strong>
                  </span>
                  <span className={restante > 0.009 ? "text-destructive" : "text-success"}>
                    Restante: <strong className="tabular-nums">{brl(Math.max(0, restante))}</strong>
                  </span>
                </div>
                {taxaCartao > 0 && (
                  <p className="rounded-md bg-muted/60 px-2 py-1.5 text-xs text-muted-foreground">
                    Taxa da maquininha: <strong>{brl(taxaCartao)}</strong> · receita líquida{" "}
                    <strong>{brl(total - taxaCartao)}</strong> — lançada como despesa
                    automaticamente.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setParcelas((ps) =>
                        ps.map((y, i) => (i === 0 ? { ...y, valor: String(total) } : y)),
                      )
                    }
                  >
                    Lançar total na 1ª forma
                  </Button>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">Desconto (R$)</span>
                    <InputNumero
                      id="pdv-desconto"
                      decimal
                      min={0}
                      className="h-8 w-full min-w-0 max-w-full sm:w-24"
                      aria-label="Desconto em reais"
                      valor={desconto}
                      onValor={setDesconto}
                    />
                  </div>
                  {saldoCredito > 0 && (
                    <label className="flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        className="accent-primary"
                        checked={usarCredito}
                        onChange={(e) => setUsarCredito(e.target.checked)}
                      />
                      Usar crédito do cliente ({brl(saldoCredito)})
                    </label>
                  )}
                </div>
              </div>

              {valorDinheiro > 0 && (
                <div className="flex flex-col gap-2">
                  <Campo label="Troco para R$" htmlFor="pdv-troco">
                    <Input
                      id="pdv-troco"
                      type="number"
                      min={0}
                      step="0.01"
                      value={trocoPara}
                      onChange={(e) => setTrocoPara(e.target.value)}
                      placeholder="0,00"
                    />
                  </Campo>
                  <p className="text-xs text-muted-foreground">
                    Recebido em dinheiro: <strong>{brl(valorDinheiro)}</strong> · Troco a devolver:{" "}
                    <strong>{brl(troco)}</strong>
                  </p>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium">Entregador</p>
                <Select value={entregador} onValueChange={setEntregador}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {opcoes.map((e) => (
                      <SelectItem key={e} value={e}>
                        {e}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="rounded-lg border border-border bg-muted/40 p-3">
                {linhas.length === 0 && valesVendidos === 0 ? (
                  <p className="text-sm text-muted-foreground">Carrinho vazio.</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {linhas.map((l) => {
                      const produto = produtos.find((p) => p.id === l.produtoId);
                      const medida = produto ? getDadosMedidaProduto(produto) : null;
                      const qtdRotulo = rotuloQuantidadeProduto(l.qtd, produto);
                      return (
                        <li key={l.key} className="flex items-start gap-2 text-sm">
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{l.nome}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {qtdRotulo}
                              {l.retornavel ? ` · ${LABEL_MODO[l.modo]}` : ""} ·{" "}
                              {brl(l.preco)}
                              {l.embalagem === "fardo"
                                ? `/${medida?.rotulo.singular ?? "fardo"}`
                                : "/un."}
                            </p>
                          </div>
                          <span className="shrink-0 tabular-nums">{brl(totalLinha(l))}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7 shrink-0"
                            aria-label={`Remover ${l.nome}`}
                            onClick={() =>
                              setLinhas((ls) => ls.filter((x) => x.key !== l.key))
                            }
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </li>
                      );
                    })}
                    {valesVendidos > 0 && (
                      <li className="flex items-center justify-between text-sm">
                        <span className="truncate pr-2">
                          {valesVendidos}x Pacote de Vales
                        </span>
                        <span className="tabular-nums">
                          {brl(valesVendidos * valorValeUnit)}
                        </span>
                      </li>
                    )}
                  </ul>
                )}

                <Separator className="my-2" />
                {descontoAplicado > 0 && (
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      Subtotal {brl(subtotal)} · desconto
                    </span>
                    <span className="tabular-nums text-destructive">
                      − {brl(descontoAplicado)}
                    </span>
                  </div>
                )}
                {creditoAplicado > 0 && (
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Crédito do cliente</span>
                    <span className="tabular-nums text-success">− {brl(creditoAplicado)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Total</span>
                  <span className="text-xl font-semibold tabular-nums">{brl(total)}</span>
                </div>
              </div>
            </div>
          </div>
        </ScrollArea>

        <DialogFooter className="shrink-0 flex-row justify-end gap-2 border-t bg-background p-6 pt-2">
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button
            variant="secondary"
            onClick={() => finalizar(true)}
            disabled={!caixaAberto || restante > 0.009 || isSubmitting}
          >
            <Printer className="size-4" /> Imprimir
          </Button>
          <Button
            onClick={() => finalizar()}
            disabled={!caixaAberto || restante > 0.009 || isSubmitting}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Criando pedido...
              </>
            ) : caixaAberto ? (
              `Criar pedido · ${brl(total)}`
            ) : (
              "Caixa fechado"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

      {pedidoImprimir ? (
        <ImprimirComprovante
          pedido={pedidoImprimir}
          autoImprimir
          className="hidden"
          onPrinted={() => setPedidoImprimir(null)}
        />
      ) : null}
    </>
  );
}
