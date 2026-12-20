# SaibaTudo Acordes — Android TWA

Wrapper Trusted Web Activity (TWA) para `https://saibatudo.net/acordes/`, no mesmo padrão de `apps/llms/android`, `apps/reforma-tributaria/android` e `apps/quimica/android-twa`.

- **Pacote:** `net.saibatudo.acordes` (`versionCode = 1`, `versionName = "1.0.0"`).
- **Chave de upload local (fora do Git):** `../secrets/upload-keystore.p12` + `../keystore.properties`. **Faça backup seguro desse arquivo `.p12` e das senhas.**
- **Digital Asset Links:** o SHA-256 de upload está em `apps/eleicoes2026/web/src/.well-known/assetlinks.json`. Após criar o app na Google Play Console, confira também o SHA-256 do **Play App Signing** e adicione-o no mesmo arquivo.

## Gerar o `.aab` assinado

```powershell
$env:JAVA_HOME = "C:\Users\franc\AndroidStudioProjects\SaibaTudo\.saibatudo-local\bin\jdk-17\jdk-17.0.21.1+2"
$env:GRADLE_USER_HOME = "C:\Users\franc\AndroidStudioProjects\SaibaTudo\.saibatudo-local\gradle"
Set-Location apps\acordes\android
.\gradlew.bat bundleRelease --no-daemon
```

Saída: `app\build\outputs\bundle\release\app-release.aab`.
