# SaibaTudo Química — Android TWA (base única com Web / iOS PWA)

Wrapper Trusted Web Activity (TWA) para `https://saibatudo.net/quimica/`, no mesmo padrão de `apps/llms/android` e `apps/reforma-tributaria/android`.

- **Projeto nativo preservado:** o módulo Kotlin/Compose original em `../app/` permanece intacto como fallback caso seja necessário voltar ao app nativo.
- **Mesmo `applicationId` e mesma chave:** usa `net.saibatudo.quimica` e `../keystore.properties`, permitindo atualizar a faixa de teste fechado (`alpha`) a partir da versão `1.0.4` (`versionCode = 5`) → `1.0.5` (`versionCode = 6`).
- **Digital Asset Links:** o SHA-256 de upload está em `apps/eleicoes2026/web/src/.well-known/assetlinks.json`. Se o Play App Signing usar um certificado diferente na Play Console (*Configuração → Integridade do app*), adicione também o SHA-256 dele naquele arquivo e republique `saibatudo.net`.

## Gerar o `.aab` assinado

```powershell
$env:JAVA_HOME = "C:\Users\franc\AndroidStudioProjects\SaibaTudo\.saibatudo-local\bin\jdk-17\jdk-17.0.21.1+2"
$env:GRADLE_USER_HOME = "C:\Users\franc\AndroidStudioProjects\SaibaTudo\.saibatudo-local\gradle"
Set-Location apps\quimica\android-twa
.\gradlew.bat bundleRelease --no-daemon
```

Saída: `app\build\outputs\bundle\release\app-release.aab`.
