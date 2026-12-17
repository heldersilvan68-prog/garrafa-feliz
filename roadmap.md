# Sub-Loja / Módulo Interno
- [x] Criar vínculo histórico dos itens, despesas exclusivas e fechamentos diários isolados no banco
- [x] Marcar produtos e preservar vínculo e CMV na criação/edição de vendas
- [x] Criar caixa diário, histórico de fechamentos, despesas e DRE por período
- [x] Testar rateio de vendas mistas, custos, cancelamentos e a tela com dados reais

# Segurança do Enter
- [x] Auditar atalhos, formulários e janelas em todo o sistema
- [x] Impedir fallback quando confirmação está bloqueada e impedir fechamento por Enter em botões de cancelar/fechar
- [x] Remover confirmação duplicada em cadastro rápido e preservar texto do assistente quando envio indisponível
- [x] Validar testes e fluxo de venda incompleta na tela

# Performance
- [x] Adicionar exclusão definitiva de venda com confirmação, reversão atômica e testes sem apagar vendas reais
- [x] Liberar texto literal no cupom e tags atômicas sem estrutura automática
- [x] Compartilhar estilos inline entre prévia e impressão e adicionar guia
- [x] Testar substituições, preservação de espaços e HTML de impressão com pedido real; saída física depende da impressora
- [x] Ajustar chegada da carga: avarias por motivo, quantidade automática de vazios e contraste do histórico; validar regras e tela
- [x] Endurecer cleanup e reduzir rajadas do Realtime
- [x] Paginar histórico de vasilhames no banco
- [x] Limitar renderização inicial de vendas e clientes com carregamento sob demanda
- [x] Eliminar junções quadráticas nos mapeamentos
- [x] Memorizar cálculos críticos e listas
- [x] Estabilizar cache e validar comportamento

# Precificação de fardos e caixas
- [x] Registrar quantidade e preço exatos da embalagem no item
- [x] Usar multiplicação direta no PDV, pedidos e comprovantes
- [x] Corrigir faturamento e lucro em Produtos & Reposição
- [x] Preservar compatibilidade com vendas antigas

# Endereço de entrega por pedido
- [x] Criar campo específico no banco sem alterar o cadastro do cliente
- [x] Preencher e permitir editar o endereço no PDV
- [x] Usar o endereço específico no pedido e no comprovante

# Controle integrado de vasilhames
- [x] Corrigir saldo líquido e estorno entre PDV, cliente e estoque
- [x] Adicionar saldo, histórico e devolução manual ao perfil do cliente
- [x] Adicionar detalhamento clicável de clientes com cascos na rua

# Tesouraria
- [x] Separar DRE e Saldos em Caixa no Financeiro
- [x] Adicionar conferência, ajustes e extrato por conta
- [x] Validar a nova organização em desktop e celular

# Contas a pagar e categorias
- [x] Filtrar lista e total por vencimento no período, incluindo todo o mês ativo
- [x] Diferenciar cores e sincronizar destaque entre gráfico e legenda
- [x] Verificar cálculos e interação no aplicativo
- [x] Modalidades: liberar o próprio produto no seletor de composição + fallback 1 un. do produto quando composição vazia
- [x] Modalidades: relatório Produtos & Reposição — Vendido soma unidades consumidas por produto; rateio de faturamento/custo na composição
- [x] PDV: ocultar o seletor antigo de modo de vasilhames quando o produto tiver modalidades ativas (manter só "Formato padrão" + modalidades)

# Filtro de período na equipe de entregas
- [x] Adicionar o seletor de período padrão ao topo da tela de Entregadores
- [x] Conectar a conferência de vasilhames e financeiro ao período escolhido
- [x] Validar os números em Hoje, Mês atual, 30 dias e Todo o período

# Módulo de Desempenho
- [x] Criar curvas ABC de clientes e produtos com período, gráfico, classificação e exportação
- [x] Testar cálculos ABC e verificar abas com dados reais
- [x] Consolidar resultados, evolução e rankings com os dados reais
- [x] Organizar saúde financeira, equilíbrio estimado e decisões em abas
- [x] Validar cálculos, filtros e navegação com dados reais
- [x] Cadastro fiscal e códigos de barras no produto

## Nota fiscal e leitor
- [x] Tela de nota fiscal com dados fiscais e impressão
- [x] Leitor de código de barras no PDV
- [x] NFC-e e NF-e: dados da empresa e XML em modo de testes
- [ ] Ligar a um serviço emissor (aguarda o usuário contratar)

# Experiência para celular
- [x] Menu recolhível e navegação inferior com PDV, Vendas, Vasilhames e Mais
- [x] Listas em cartões no celular sem alterar tabelas no computador
- [x] Janelas de venda, produto e carga em tela cheia com ações acessíveis
- [x] Campos de 16px, áreas de toque de 44px e validação em celular/computador

# Complementos fiscais de clientes
- [x] Indicador IE com opções 1, 2 e 9 e validação de inscrição estadual
- [x] Consulta BrasilAPI por CNPJ preenchendo dados fiscais e endereço existente
- [x] Validar consulta, erros e aplicação do indicador no XML de testes

# Nota automática a partir da venda
- [x] Selecionar NF-e para CNPJ fiscal e NFC-e para CPF ou cliente padrão
- [x] Carregar destinatário completo, itens, preços comerciais exatos e desconto
- [x] Testar regras e conferir o atalho em venda concluída e recarregamento da nota

# Vasilhames nos relatórios gerenciais
- [x] Somar componentes de vendas completas no ranking e ratear faturamento sem duplicação
- [x] Testar quantidades e conferir relatório e baixas reais de patrimônio sem alterar estoque

# Velocidade da tela de Vendas
- [x] Medir carregamento, pesquisa e abertura de vendas com dados reais
- [x] Reduzir trabalho de janelas fechadas e recálculos repetidos sem mudar regras financeiras
- [x] Validar ganho de desempenho, filtros e ações no computador e celular

# Correção de janela cortada no iPhone
- [x] Tornar DialogContent tela cheia por padrão e restringir centralização ao computador
- [x] Remover larguras mínimas e permitir redução dos campos e contêineres do PDV
- [x] Conferir abertura, inclusão de produto e campos no Safari e computador sem salvar vendas
- [x] Auditar a regra: janelas inteiras dentro da tela, sem deslocamento lateral no celular
  - Executado: Nova venda em Vendas e Dashboard, tela PDV, Novo produto, Novo cliente e Importar CSV; alinhados no Chromium e WebKit, sem gravação de vendas.
  - Código conferido: detalhes/edição/cancelamento/exclusão/baixa de venda; ficha/demonstrativo/crédito/débito/vales/devolução/listas de clientes; produto, reposição/carga/avaria; despesa/categoria/tesouraria/fechamento/caixa; comissão/adiantamento, entregadores, Sub-Loja, lista de vasilhames/relatório de vales, cadastro rápido e busca de comandos. Todos usam DialogContent e a proteção compartilhada de tela cheia até 768px.
  - Confirmações de exclusão: AlertDialogContent tinha a mesma centralização móvel; corrigido no componente base.
  - Menu lateral: SheetContent usa a geometria compartilhada até 768px; DrawerContent também mantém essa proteção, sem centralização de 50%.
  - Impressão: portal oculto fora da tela é intencional para o cupom, não é uma janela; preservado. Nenhuma tarefa de fundo ou função do banco posiciona janelas; sem alteração de registros, permissões ou configurações.

# Notas emitidas
- [x] Registrar cada nota gerada no banco com status e arquivo XML
- [x] Criar tela de Notas Emitidas com lista, status e download do arquivo
- [x] Testar registro, status e download com dados reais

# Foco e leitor automático do PDV
- [x] Focar Cliente no computador sem abrir teclado sozinho no celular
- [x] Detectar scanner fora dos campos sem interferir no Enter ou digitação manual
- [x] Testar detecção e inclusão no carrinho sem salvar vendas

# Produtos da Sub-Loja
- [x] Listar todos os produtos vinculados com resultados do período e reposição pelo mínimo cadastrado
- [x] Confirmar que vendidos, faturamento, CMV, lucro bruto e margem seguem o período selecionado
- [x] Testar cálculos e conferir a aba no computador e celular

# Conferência do custo de reposição
- [x] Remover a coluna Custo cadastrado
- [x] Testar cálculo de reposição e identificar a causa do valor zerado nos produtos vinculados

# Quantidade enviada à fonte
- [x] Reproduzir o campo zerado após o envio real de 50 vazios
- [x] Impedir compras e chegadas antigas de consumirem os novos envios
- [x] Testar o cálculo e conferir os 50 vazios na chegada da carga no computador e Safari mobile, sem gravar movimentações

# Conferência de PIX no fechamento
- [x] Reproduzir R$ 40 no resumo e R$ 47 na janela de fechamento
- [x] Usar o mesmo PIX esperado da conta na conferência e no registro da diferença
- [x] Testar saídas e recebimentos PIX e conferir R$ 40 nas duas telas e diferença zero no computador e Safari mobile, sem fechar o caixa real
- [x] Auditar cálculo compartilhado, gravação, histórico e Tesouraria; preservar caixas já fechados

# Acerto de entregadores sem Sub-Loja
- [x] Usar somente itens e pagamentos da loja principal na conferência e na lista de entregas
- [x] Testar pedidos mistos, exclusivos da Sub-Loja e conferir o acerto com dados reais
- [x] Exibir o horário em que cada venda foi feita nas listas de vendas e de entregas

# Conferência de cheios e vazios
- [x] Cruzar as 158 águas e os 155 vazios de 10/12 com o histórico de baixas
- [x] Corrigir edição de vendas e impedir sobrescrita de saldos desatualizados
- [x] Testar 226 − 158 = 68 e 56 + 155 = 211 e conferir venda, edição e cancelamento na conta de teste
- [x] Ajustar para 68 cheios e 211 vazios, conforme conferência física confirmada pelo usuário; confirmar os valores gravados e preservar patrimônio 610

# Edição de água e venda completa
- [x] Reproduzir perda de linha na venda de teste #1204 sem alterá-la
- [x] Separar linhas históricas e permitir editar preço e quantidade independentemente
- [x] Testar remoções, preços, composição e gravação em venda temporária; conferir reabertura e estoque, remover registros temporários e preservar venda #1204

# Chegada da carga em abas
- [x] Várias avarias por carga, cada uma gravada com seu motivo; novos motivos e funcionário responsável
- [x] Bonificação automática de 6 envases por quebra na fonte, editável e registrada no histórico
- [x] Janela em 4 abas com contadores e resumo fixo
- [x] Confirmado: descarrego abate a fonte; funcionário baixa um cheio

# Bonificação, boia e controle de quebras
- [x] Bonificação da fonte desconta do pagamento da carga (valor por água editável)
- [x] Motivo "Boia": não entra como cheio, perde o garrafão e paga só a água
- [x] Área de controle de quebras e cargas por período em Vasilhames
- [x] Confirmado pelo usuário: 6 águas por garrafão quebrado na fonte × R$ 3,24, descontado do pagamento final

# Cheios faltando na carga (ficaram com o frete)
- [x] Mostrar apenas saldo atual no quadro de pendentes e identificar entregas posteriores como Retorno do frete, preservando o histórico
- [x] Lançar faltantes na chegada: não entram no estoque e ficam pendentes com o frete
- [x] Receber os faltantes depois sem cobrar de novo quando já foram pagos
- [x] Mostrar faltantes do período e pendentes no controle de quebras e cargas
- [x] Confirmado pelo usuário: faltantes são pagos junto com a carga
