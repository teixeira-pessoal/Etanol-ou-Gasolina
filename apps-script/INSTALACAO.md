# Ligar o app a uma planilha Google (uma vez, ~10 minutos)

A planilha é a cópia permanente dos seus dados. Se perder ou trocar de celular, você restaura tudo a partir dela.

## 1. Criar a planilha e colar o script
1. Em [sheets.new](https://sheets.new), crie uma planilha em branco e dê um nome, por exemplo **Etanol ou Gasolina – dados**.
2. Abra o menu **Extensões › Apps Script**.
3. Apague o conteúdo do arquivo `Código.gs` e cole todo o conteúdo de [`Code.gs`](Code.gs).
4. Na linha `const CHAVE = 'TROQUE-ESTA-CHAVE';`, troque o texto entre aspas por uma senha só sua, por exemplo `const CHAVE = 'onix-7Kq29x';`. Anote essa senha.
5. Clique em **Salvar** (ícone de disquete).

## 2. Preparar as abas
1. No topo do editor, escolha a função **setup** e clique em **Executar**.
2. O Google pede autorização: **Revisar permissões**, escolha sua conta, **Avançado** e depois **Acessar (não seguro)**. O aviso aparece porque o script é seu e não foi publicado; ele só acessa esta planilha.
3. Volte para a planilha. Devem aparecer as abas **Resumo**, **Trechos**, **Rotas** e **Config**.

## 3. Publicar como app da Web
1. No editor do Apps Script, clique em **Implantar › Nova implantação**.
2. Na engrenagem de "Selecionar tipo", escolha **App da Web**.
3. Preencha:
   - **Executar como:** Eu
   - **Quem pode acessar:** Qualquer pessoa
4. Clique em **Implantar** e copie o **URL do app da Web** (termina em `/exec`).

"Qualquer pessoa" só quer dizer que o endereço responde sem login do Google. Sem a sua chave, o script recusa ler ou gravar qualquer coisa. A planilha continua privada no seu Drive.

## 4. Conectar o app
1. No app, toque na engrenagem (**Configurações**) e vá até **Planilha Google**.
2. Cole o URL no campo **Endereço do app da Web** e digite a chave.
3. Toque em **Salvar e testar conexão**.
   - Se o celular já tem registros e a planilha está vazia, o app oferece enviar tudo.
   - Se a planilha já tem registros e o celular está vazio (celular novo), o app oferece restaurar.

O ponto no topo do app mostra o estado: verde quando a planilha está em dia, laranja quando há registros esperando internet e vermelho quando houve erro no envio (toque nele para ver o motivo).

## Celular novo ou perdido
Instale o app no aparelho novo, abra **Configurações › Planilha Google**, informe o mesmo URL e a mesma chave e toque em **Restaurar da planilha**.

## Se você alterar o script
Depois de editar o `Code.gs`, vá em **Implantar › Gerenciar implantações**, clique no lápis, escolha **Nova versão** e **Implantar**. O URL continua o mesmo.

## Atualizar da versão 1 (com abastecimentos) para a versão 2
1. Em **Extensões › Apps Script**, substitua todo o código pelo [`Code.gs`](Code.gs) novo e coloque de novo a **sua mesma chave** na linha `const CHAVE`.
2. Salve, escolha a função **setup** e clique em **Executar**. Ela converte a aba **Trechos** para o formato novo, copiando o combustível de cada trecho do abastecimento a que ele pertencia. Trechos de tanques com mistura ficam com `incluir = NAO`. A aba antiga é renomeada para **Abastecimentos (antigo)** e pode ser apagada depois.
3. **Implantar › Gerenciar implantações** › lápis › **Nova versão** › **Implantar**.
4. Abra o app. Ele converte os dados do celular sozinho e reenvia tudo.

Enquanto o script não for atualizado, o app não envia nada, mostra o aviso em vermelho no topo e guarda os registros para enviar depois. Nada se perde.

## Sobre a planilha
- **Trechos** tem uma linha por trecho. Editar um trecho no app atualiza a mesma linha. Excluir um trecho marca `excluido = SIM` e não apaga a linha.
- A coluna cinza à direita de **Trechos** (litros estimados) é calculada automaticamente.
- A aba **Resumo** mostra km/L por combustível e tipo de uso e a razão etanol/gasolina, só com fórmulas.
- Evite editar dados direto na planilha. O app é a fonte das alterações; a planilha é a cópia de segurança. Se editar mesmo assim, use **Restaurar da planilha** no app para trazer a mudança.
