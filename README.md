# Aviso sonoro de aprovação

Toca um sinal curto de duas notas sempre que uma tarefa do DeepSeek Harness começa a esperar por uma aprovação e repete o aviso a cada minuto enquanto o pedido continuar pendente. O plugin observa o evento de aprovação antes dos respondedores, mas não responde nem altera a decisão: aprovar, rejeitar e cancelar continuam funcionando exatamente como antes.

## Uso

Com o plugin ativo, não é preciso fazer nada: quando o Harness apresenta um pedido de aprovação para uma tarefa, o som toca imediatamente e depois a cada 60 segundos enquanto a aprovação estiver pendente. Assim que o pedido é aprovado, rejeitado ou cancelado, os lembretes param.

Na linha de status logo abaixo do campo de mensagem, no lado direito, há o botão de som, com ícone de alto-falante e o rótulo curto **Som**, logo depois do saldo. Clique nele para silenciar ou reativar o aviso sonoro; o alto-falante com um X indica que o som está desligado. A escolha é salva na configuração do plugin e permanece nas próximas aberturas. Se a configuração não puder ser lida ou salva, o próprio botão muda para **Tentar novamente** ou **Não salvo**, e o detalhe do erro aparece ao passar o mouse. Com o som desligado, nem o toque inicial nem os lembretes são reproduzidos. Para desligar o plugin inteiro, desative **Aviso sonoro de aprovação** na página **Plugins** do DeepSeek Harness. Para mudar o volume ou o dispositivo de saída, use o mixer de som do sistema operacional.

O aviso toca no computador que executa o host do Harness, não no navegador que mostra a interface. Ele não toca para rejeições automáticas da política `never` nem quando o pedido já terminou antes de aparecer. Não é possível detectar se a tela do pedido foi apenas vista: os lembretes continuam até a aprovação ser respondida ou cancelada. O botão de silenciar interrompe os lembretes imediatamente.

## Requisitos de áudio

- **Windows:** o Windows PowerShell 5.1 incluído no Windows e uma saída de áudio ativa. O plugin inicia `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe` sem janela e usa `System.Media.SoundPlayer`.
- **macOS:** `afplay`, incluído no sistema.
- **Linux:** pelo menos um dos reprodutores `pw-play`, `paplay`, `aplay` ou `canberra-gtk-play`.

O arquivo [approval-chime.wav](approval-chime.wav) é um chime original de duas notas (G5 e C6), PCM mono de 16 bits a 44,1 kHz, com 0,8 segundo. Se nenhum reprodutor estiver disponível ou o reprodutor falhar, o plugin mantém as aprovações funcionando e registra o diagnóstico somente no log do host; a interface não exibe esse erro de áudio.

## Compatibilidade e limites

- Requer DeepSeek Harness `^0.3.0-rc.5`.
- Opera apenas enquanto o host do Harness estiver em execução.
- O plugin não acessa a rede durante o uso. Ele inicia um reprodutor de áudio local para o WAV incluído e grava apenas a preferência de som ligado/desligado na configuração do perfil.
- O escopo é o host: pedidos encaminhados a clientes externos, como ACP ou SDK, também passam pelo mesmo evento e recebem o aviso quando ficam pendentes.

## Instalação local

Instale a pasta `plugins/dsh-approval-chime` pelo gerenciador de plugins ou por **Plugins > Adicionar plugin**. O pacote é um bundle de host e cliente, sem etapa de build; ele instala automaticamente a dependência `@deepseek-ai/schemastery`.

## Instalação pelo GitHub

O repositório oficial fica em [frib3iro/dsh-approval-chime](https://github.com/frib3iro/dsh-approval-chime). No DeepSeek Harness, abra **Plugins**, clique em **Adicionar plugin** e informe:

```text
https://github.com/frib3iro/dsh-approval-chime
```

O gerenciador baixa o repositório, instala a dependência e ativa o bundle na hora. Para atualizar depois, remova o plugin e adicione novamente o endereço acima.
