# Etanol ou Gasolina?

App para celular que decide entre etanol e gasolina usando o **rendimento real do seu carro**, medido por você em trechos de **estrada** e de **cidade**, e não a regra genérica dos 70%.

## Como usar

**Rotina**
1. **Ao zerar o trip** (na troca entre estrada e cidade, ou quando quiser fechar um trecho): aba **Trecho**. Escolha o combustível que está no tanque (já vem o último usado), o tipo de uso (o app sugere o oposto do último) e informe os km do trip e a média km/L. Zere o trip.
2. **No posto:** aba **Posto**. Digite os dois preços e veja o diagnóstico:
   - **Estrada** e **Cidade**, cada um com o seu veredito, o limite em % e em R$ até onde o etanol compensa, o custo por km e a economia a cada 100 km.
   - No topo, o resumo: **Etanol** ou **Gasolina** quando os dois tipos de uso concordam (ou um deles dá "tanto faz"), **Tanto faz** quando os dois dão empate e **Depende do uso** quando estrada e cidade apontam para combustíveis diferentes.

Se o tanque estiver com mistura de combustíveis, simplesmente não registre esses trechos.

**Regras do cálculo**
- O rendimento de cada grupo (gasolina e etanol, estrada e cidade) é a média ponderada pela distância: km totais ÷ litros estimados.
- A razão etanol/gasolina é calculada separadamente para estrada e para cidade, sempre comparando o mesmo tipo de uso.
- Enquanto faltarem medições num grupo, o app usa o outro tipo de uso, depois a média geral do carro e por último 70%, sempre avisando.
- Um erro fixo do computador de bordo afeta os dois combustíveis igualmente, então a razão continua confiável mesmo que o km/L absoluto não seja exato.

## Dados e segurança
- Tudo é salvo no celular na hora, mesmo sem sinal.
- Com a planilha Google configurada, cada registro é enviado automaticamente para lá. Veja [apps-script/INSTALACAO.md](apps-script/INSTALACAO.md).
- **Configurações** também permite baixar CSV (abre no Excel) e um backup JSON completo.

## Publicar (para instalar no celular)
O app precisa de um endereço HTTPS. Opção gratuita com GitHub Pages:
1. Crie um repositório no GitHub e envie esta pasta inteira.
2. Em **Settings › Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.
3. Abra o endereço gerado no celular:
   - **Android (Chrome):** menu ⋮ › **Instalar app**.
   - **iPhone (Safari):** compartilhar › **Adicionar à Tela de Início**.

O site hospeda só o código. Seus dados ficam no celular e na sua planilha.

**Ao publicar uma nova versão do código**, troque `VERSAO` em [sw.js](sw.js) (por exemplo de `v2` para `v3`). O app guarda os arquivos para abrir offline, e a versão nova entra na abertura seguinte.

## Estrutura
| Arquivo | Função |
|---|---|
| `index.html`, `css/styles.css` | Telas e estilo |
| `js/calc.js` | Cálculos (funções puras, testadas) |
| `js/storage.js` | Dados locais com as mesmas colunas da planilha, fila de envio, CSV/JSON |
| `js/sync.js` | Envio para a planilha e restauração |
| `js/app.js` | Interface |
| `apps-script/Code.gs` | Script da planilha (gravar, ler, criar abas e Resumo) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Instalação e uso offline |

As colunas das abas estão definidas em `js/storage.js` (`COLUNAS`) e em `apps-script/Code.gs` (`ABAS`). Se mudar uma, mude a outra também.

## Testes
```
node --test tests/
```
