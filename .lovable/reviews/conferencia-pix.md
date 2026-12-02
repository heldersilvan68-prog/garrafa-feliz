# Conferência de PIX

Regra: o PIX mostrado na conferência deve ser o mesmo esperado na conta da sessão: vendas + recebimentos − despesas pagas em PIX.

## Locais conferidos
- Caixa: resumo e janela de fechamento, diferenças e confirmação (`src/routes/_authenticated/caixa.tsx`). Corrigido: a janela recebia só vendas, ignorando recebimentos e despesas. Agora recebe o mesmo valor do resumo.
- Cálculo por sessão/dia/período (`src/lib/financas.ts`): correto; inclui recebimentos e desconta saídas PIX. Testes concretos cobrem 47 − 7 = 40 e 40 + 7 = 47.
- Gravação do fechamento (`src/context/caixa.tsx`): correto; grava contado e diferença usando o esperado recebido. Há um único fluxo chamador para fechamento, agora corrigido. Nenhum fechamento real foi executado no teste.
- Leitura dos fechamentos (`src/lib/mapeadores.ts`): preserva contado e diferença armazenados; não reescreve registros históricos.
- Histórico em Caixa: mostra diferenças de dinheiro armazenadas, não outro cálculo de conferência PIX.
- Detalhes em Financeiro (`src/components/financeiro/historico-fechamentos.tsx`): a linha PIX bruto/líquido é de entradas de vendas (sem taxa de PIX), não saldo esperado após despesas. Usa o cálculo compartilhado para movimentos. Não alterado.
- Tesouraria (`src/components/financeiro/tesouraria.tsx`, `src/lib/saldos.ts`): resumo diário desconta despesas PIX e soma recebimentos; conta digital combina PIX e cartões liquidados e respeita seu próprio período. Correto, não é a conferência exclusiva de PIX da sessão.
- Lembrete automático (`src/components/caixa/alerta-fechamento.tsx`): somente avisa e direciona para Caixa; não calcula valores nem fecha sessões.
- `pixEsperado` legado em `src/lib/caixa.ts`: não tem consumidores no aplicativo e não é usado no fechamento.
- Migrações pesquisadas: campos contado/diferença de PIX são armazenados diretamente; não há outro fluxo de cálculo de fechamento nesses arquivos. Nenhuma alteração no banco, permissões ou configurações.

## Verificação
Reproduzido com sessão real: resumo R$ 40,00 e janela R$ 47,00 antes da correção. Após a correção, ambos R$ 40,00; informar R$ 40,00 gera diferença R$ 0,00, em Chromium desktop e WebKit mobile, sem erros de execução. Caixas fechados e demais registros permanecem intactos.