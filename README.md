# Etanol ou Gasolina?

App para celular que decide entre etanol e gasolina usando o **rendimento real do seu carro**, medido por você em trechos de **estrada** e de **cidade**, e não a regra genérica dos 70%.

## Como usar

**Rotina**
1. **Ao abastecer:** aba **Abastecer**. Anote o trecho em andamento (km do trip e média do painel), depois o combustível, o preço e os litros. Zere o trip.
2. **Ao trocar entre estrada e cidade:** aba **Trecho**. Escolha o tipo (o app sugere o oposto do último), informe os km do trip e a média km/L. Zere o trip.
3. **No posto:** aba **Posto**. Digite os dois preços e o app responde **Etanol**, **Gasolina** ou **Tanto faz**, com o preço máximo em que o etanol compensa, o veredito para estrada e para cidade e a economia por tanque.

**Regras do cálculo**
- Cada trecho pertence ao tanque vigente na data dele e herda o combustível desse tanque.
- O tanque que troca de combustível fica fora do cálculo, por ter mistura. A exceção é quando você marca que o tanque estava na reserva.
- O rendimento de cada grupo (gasolina e etanol, estrada e cidade) é a média ponderada pela distância: km totais ÷ litros estimados.
- A razão etanol/gasolina é calculada separadamente para estrada e para cidade. A razão do seu uso combina as duas pela proporção de km em estrada dos últimos 90 dias (média harmônica).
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

**Ao publicar uma nova versão do código**, troque `VERSAO` em [sw.js](sw.js) (por exemplo `v2`). O app guarda os arquivos para abrir offline, e a versão nova entra na abertura seguinte.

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
