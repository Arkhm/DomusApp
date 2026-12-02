# Demonstração local do DomusApp

## Antes da apresentação

- Use no PC a versão que reúne as funcionalidades da entrega e este roteiro. Tenha o Docker Desktop com contêineres Linux, o PowerShell e o APK de demonstração.
- Na raiz, crie um `.env` local a partir de `.env.example`. Preserve qualquer configuração existente e use valores exclusivos da demo. Os valores abaixo são fictícios.

  ```dotenv
  DATABASE_HOST=db
  DATABASE_PORT=3306
  DATABASE_USER=root
  DATABASE_PASSWORD=senha-ficticia-so-da-demo
  DATABASE_NAME=domusapp_m5_demo_test
  DATABASE_URL=mysql://root:senha-ficticia-so-da-demo@db:3306/domusapp_m5_demo_test
  API_PORT=3333
  NODE_ENV=development
  FRONTEND_URL=http://localhost:5173
  ALLOWED_ORIGIN=http://localhost:5173
  VITE_API_URL=http://localhost:3333
  JWT_SECRET=exemplo-ficticio-acesso-local-domusapp
  JWT_REFRESH_SECRET=exemplo-ficticio-renovacao-local-domusapp
  MERCADO_PAGO_ACCESS_TOKEN=
  MERCADO_PAGO_SELLER_ID=
  MERCADO_PAGO_SANDBOX=true
  COOKIE_SECURE=false
  PUSH_ENABLED=false
  EXPO_ACCESS_TOKEN=
  ```

- Gere dois segredos JWT locais distintos no lugar dos exemplos. Use somente dados fictícios e deixe o pagamento externo desativado.
- Rode `./scripts/demo-local.ps1`. Na primeira preparação, carregue o seed com `docker exec domusapp-m5-demo-api-1 npx prisma db seed`. Para ensaiar do zero, `./scripts/demo-local.ps1 -Reset` apaga, recria e semeia o banco local exclusivo da demo. O MySQL fica na rede interna do Docker e o painel escuta somente no PC.

## No dia

1. Coloque o PC e o telefone na mesma rede local. Se o PC estiver no Wi-Fi, use a mesma rede Wi-Fi no telefone.
2. Inicie o Docker Desktop e rode `./scripts/demo-local.ps1`.
3. Abra o painel em [http://localhost:5173](http://localhost:5173).
4. Instale o `DomusApp-demo.apk` no Android. Na tela de login, abra **Configurar servidor** e informe o endereço com o IPv4 impresso pelo script, no formato `http://IP:3333`. O endereço pode mudar no local da apresentação.
5. Entre com as contas fictícias da seção de credenciais do [README](../README.md).

## Se o telefone perder o acesso

- Abra `http://IP:3333/api/status` no navegador do telefone para conferir a rede antes de testar o login. Use o IPv4 da interface conectada à mesma rede do telefone.
- Se a rede de convidados separar os dispositivos ou se eles estiverem em sub-redes diferentes, ative o ponto de acesso do telefone, conecte o PC a ele e rode o script novamente.
- Se o firewall bloquear a conexão, primeiro confira se a regra de entrada TCP do Docker Desktop está habilitada no perfil da rede atual. Se faltar uma regra, Juliano pode executar o comando abaixo em PowerShell **como administrador**. Ele limita a permissão à sub-rede local.

  ```powershell
  New-NetFirewallRule -DisplayName 'DomusApp demo TCP 3333' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3333 -RemoteAddress LocalSubnet -Profile Private,Public
  ```

## Push no Android

1. **Conta Expo de Juliano.** Em `mobile/`, rode `npx eas-cli login` e `npx eas-cli init`. Confira `expo.extra.eas.projectId` em `mobile/app.json`. Se o EAS pedir uma edição manual por detectar `app.config.ts`, adicione o ID a `mobile/app.json`. O arquivo TypeScript já preserva `config.extra`. Juliano deve versionar a configuração do ID do projeto. [Referência da CLI do EAS](https://docs.expo.dev/eas/cli/)
2. **Conta Google de Juliano com acesso ao Firebase e ao Google Cloud.** Registre o app Android com o identificador de `expo.android.package`. Baixe o `google-services.json` do app para `mobile/` e configure `expo.android.googleServicesFile` em `mobile/app.json`. Gere a chave JSON de uma conta de serviço com permissão de administração da API de mensagens do Firebase. Guarde essa chave fora do repositório. [Credenciais FCM V1](https://docs.expo.dev/push-notifications/fcm-credentials/)
3. **Conta Expo de Juliano.** Em `mobile/`, se ainda não houver `eas.json`, rode `npx eas-cli build:configure` e escolha Android para criar o perfil de produção. Rode `npx eas-cli credentials`. Escolha Android, o perfil de produção e a opção de conta de serviço do Google para notificações FCM V1. Envie a chave de serviço gerada no Google Cloud. [Credenciais FCM V1](https://docs.expo.dev/push-notifications/fcm-credentials/)
4. Recompile o APK com a configuração do Firebase, instale em um aparelho e permita notificações. Só depois defina `PUSH_ENABLED=true` no `.env` da raiz e rode o script novamente. Preencha `EXPO_ACCESS_TOKEN` apenas se o projeto Expo exigir autenticação para enviar push. Teste em um aparelho com Google Play Services. [Configuração de push no Expo](https://docs.expo.dev/push-notifications/push-notifications-setup/)

## APK de demonstração

Compile a partir de uma cópia de `mobile/` da versão integrada em uma pasta curta fora do repositório, como `D:\m5a`. Isso evita o limite de caminhos do Ninja no Windows. Use JDK 17, Node 22 e o Android SDK. Instale os pacotes `platforms;android-37.0`, `build-tools;37.0.0`, `ndk;27.1.12297006` e `cmake;3.22.1`. Use `npm ci`, defina `DOMUS_API_URL` para o endereço HTTP da API e rode `npx expo prebuild --platform android`.

No `android/app/build.gradle` gerado, adicione o trecho abaixo dentro de `android.defaultConfig` para manter os caminhos dos objetos C++ abaixo do limite do Windows. [Referência do CMake](https://cmake.org/cmake/help/latest/variable/CMAKE_OBJECT_PATH_MAX.html)

```groovy
externalNativeBuild {
    cmake {
        arguments '-DCMAKE_OBJECT_PATH_MAX=220'
    }
}
```

Em `android/`, rode `.\gradlew.bat assembleRelease`. O build local usa a assinatura de depuração de demonstração. Para distribuição pública, configure HTTPS e a assinatura de distribuição.
