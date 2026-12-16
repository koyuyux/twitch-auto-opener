# Twitch Auto Opener (Extensão Firefox)

Extensão para Mozilla Firefox que verifica **a cada 1 minuto** se os streamers adicionados entraram ao vivo na Twitch e abre a transmissão automaticamente em uma nova aba.

## Funcionalidades

- Verificação automática a cada **1 minuto** via `alarms` API.
- **Adicionar e remover** quantos streamers quiser pelo popup (aceita apenas o nome, ex: `gaules`, ou o link completo, ex: `https://www.twitch.tv/gaules`).
- **Sem chave de API**: verifica diretamente a página pública do canal na Twitch.
- **Evita abas duplicadas**: só abre quando o streamer muda de *Offline* para *Ao vivo* e ainda não está aberto em outra aba.
- Botão de **Verificar agora**, chave para **pausar/retomar** o monitoramento e opção de **notificações**.

## Como instalar no Firefox (modo desenvolvedor / uso local)

1. Abra o Mozilla Firefox e acesse:
   ```
   about:debugging#/runtime/this-firefox
   ```
2. Clique em **"Carregar extensão temporária..."** (*Load Temporary Add-on...*).
3. Selecione o arquivo `manifest.json` dentro da pasta `twitch-auto-opener`.
4. Fixe o ícone da extensão na barra de ferramentas para abrir o popup facilmente.

> **Nota:** No Firefox, extensões carregadas via `about:debugging` permanecem ativas até o navegador ser fechado. Para uso permanente, você pode assinar o pacote `.xpi` gratuitamente no portal de desenvolvedores da Mozilla (AMO) como distribuição *unlisted* (privada) ou usar o **Firefox Developer Edition / Nightly** com `xpinstall.signatures.required` desativado em `about:config`.
