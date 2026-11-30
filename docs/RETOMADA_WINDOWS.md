# Retomada do SaibaTudo no Windows

## Codex

A sessão local encontrada em 24/11/2026 é `01a2104c-cddf-71b2-a783-1028cb3fe671`, correspondente à conversa de migração. No terminal interativo, abra o repositório e execute:

```powershell
Set-Location C:\Users\franc\AndroidStudioProjects\SaibaTudo
codex resume --all
```

Se `codex` estiver disponível somente no terminal integrado do VS Code, execute os comandos ali. Caso o Codex peça autenticação, execute `codex login` e conclua o login no navegador com sua conta.

Para recuperar uma conversa anterior, obtenha a pasta `.codex\sessions` do perfil usado no computador antigo. Copie-a para um local privado fora do repositório. Feche as janelas do Codex antes da importação, exceto o terminal comum que vai executar estes comandos:

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\tools\restaurar-codex.ps1 -Backup 'D:\BackupCodex\sessions' -WhatIf
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\tools\restaurar-codex.ps1 -Backup 'D:\BackupCodex\sessions'
codex resume --cd "$PWD" UUID_DA_SESSAO
```

Use o UUID exibido pelo script. `-Sessao UUID_DA_SESSAO` limita a importação a uma conversa. O filtro aceita sessões gravadas na raiz SaibaTudo e nas suas worktrees sob `.claude\worktrees`. O script importa os registros JSONL completos, mantém o caminho antigo nos metadados e ignora UUIDs já presentes. Use `--all` para encontrar conversas gravadas em outro caminho. A importação não copia configuração, índices, credenciais nem dados de outros projetos. Preserve o backup original da transcrição.

Se o backup não estiver disponível, use o contexto do repositório. Leia [CLAUDE.md](../CLAUDE.md) e o `CLAUDE.md` e `docs/PROJECT_MEMORY.md` do app. Na verificação inicial, a `main` estava em `11cf7dc0`. Para continuar o bot de Química, abra a sessão na worktree já existente, cuja última revisão verificada era `76d509ff`.

```powershell
codex --cd "$PWD\.claude\worktrees\quimica-bot-telegram-f1"
```

O [plano do bot](superpowers/plans/2026-11-04-quimica-bot-telegram-f1.md) registra o trabalho dessa branch. O diretório irmão `SaibaTudo-llms` é outra worktree e o commit da sua branch já está na `main`.

## Preparar o desenvolvimento

Em um PowerShell no Windows x64, a partir da raiz do projeto:

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\tools\preparar-windows.ps1 -Modo Verificar
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\tools\preparar-windows.ps1 -Modo Dev
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\tools\preparar-windows.ps1 -Modo Shell
```

`Dev` instala Node 22, Python 3.12, ambientes dos três pipelines, dependências de teste, Modal em um venv próprio e Vercel em um prefixo npm dentro do repositório. O GitHub CLI é instalado pelo WinGet. Também instala as dependências do utilitário Google Play de Eleições e roda os contratos de rotas. É possível repetir o comando após uma falha. Use Git for Windows e mantenha a conta do Windows proprietária do checkout para executar o preparo.

`Shell` abre um terminal configurado para o SaibaTudo, com os CLIs de GitHub, Vercel e Modal no `PATH`. Execute builds, testes e treinos nele para aplicar os caminhos de cache privativos. Digite `exit` para sair. Os executáveis, ambientes Python e caches ficam em `.saibatudo-local`, ignorado pelo Git. As dependências npm ficam no pacote que as usa. O Git e o driver NVIDIA são pré-requisitos do computador. Cada worktree tem sua própria raiz, então rode o preparo nela se precisar de um ambiente instalado naquele checkout.

## GPU e modelos

A máquina reportou **RTX 4060 Laptop, 8.188 MiB de VRAM**, driver **610.91**, aproximadamente **796 GiB livres em C:** e **171 GiB em D:** durante a verificação. A consulta de RAM foi bloqueada nesse processo. Veja a RAM em **Gerenciador de Tarefas → Desempenho → Memória**.

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\tools\preparar-windows.ps1 -Modo GPU
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\tools\preparar-windows.ps1 -Modo Shell
$python = "$PWD\.saibatudo-local\venvs\treino-gpu\Scripts\python.exe"
& $python -I -m unittest discover -s ia/treino -p "test_*.py"
```

`GPU` prepara PyTorch CUDA 12.8, o ambiente de treino, os binários e o conversor llama.cpp b11575. O script verifica a GPU com uma operação PyTorch e consulta os dispositivos do llama.cpp. O CUDA do PyTorch e os binários do llama.cpp incluem seus runtimes. Se o Windows bloquear uma DLL ou executável, siga a orientação de WDAC em [ia/treino/README.md](../ia/treino/README.md).

1. A pasta de treino padrão fica ao lado do checkout, em `C:\Users\franc\AndroidStudioProjects\SaibaTudo-treino`. O modo `Verificar` lista as pastas e os arquivos do adaptador encontrados. Depois que a cópia terminar, confirme a presença de `ia\treino\out\nlu-v39-cont\final\adapter_config.json` e `adapter_model.safetensors`. O original de `adapter_model.safetensors` inspecionado tinha 67.327.104 bytes. `-TreinoDir` permite indicar outro local.
2. No modo `Shell`, use `$env:SAIBATUDO_TREINO_DIR` para montar os caminhos. Para continuar um LoRA, passe `--lora_init "$env:SAIBATUDO_TREINO_DIR\ia\treino\out\nlu-v39-cont\final"`, `--dataset` com o corpus escolhido e `--out "$env:SAIBATUDO_TREINO_DIR\ia\treino\out\nlu-continuacao-teste"` com um destino novo. Para retomar um treino interrompido com o mesmo corpus e os mesmos parâmetros, use `--resume` com a pasta `checkpoint-N` correspondente.
3. Faça o treino-teste documentado antes de um treino completo. Em uma GPU de 8 GiB, comece com lote 2 e acumulação 8, conforme [a receita do projeto](../ia/treino/README.md). Modelos e checkpoints são baixados ou lidos quando o trabalho é executado.
4. Para exportar GGUF com as ferramentas instaladas no ambiente local, passe `--conversor "$env:SAIBATUDO_LLAMA_SRC\convert_hf_to_gguf.py" --llama_bin "$env:LLAMA_BIN"` a `exportar_gguf.py`. Para o benchmark, confira os parâmetros de caminhos de `tools/benchmark_ia/baixar.py --help`.
5. Para modelos com acesso restrito, aceite os termos na página do modelo e autentique-se no terminal `Shell` com `& $python -I -c "from huggingface_hub import login; login(add_to_git_credential=False)"`. Assim o token fica no armazenamento local do SaibaTudo. Modelos públicos que não exigem autenticação podem ser usados diretamente.

### Checkpoints e runtime verificados em 25/11/2026

O adaptador NLU v3.9 completo e seu modelo mesclado estão em `C:/Users/franc/AndroidStudioProjects/SaibaTudo-treino/ia/treino/out/nlu-v39-cont`. Essa pasta corresponde ao diretório de treino padrão do preparo neste computador. A cópia no diretório irmão tem versões anteriores e também conserva o adaptador de eleições Explica v1.7 em `ia/treino/out/explica-ele-v1.7/treino/final`.

O Visual C++ Redistributable x64 foi atualizado para 14.52.37029.0 após falhas na DLL do PyTorch e do llama.cpp. Foram confirmadas uma operação PyTorch em CUDA, a detecção da RTX 4060 pelo llama.cpp e a instalação do conversor b11575. O instalador da Microsoft registrou pedido de reinicialização. O ambiente de treino funcionou na mesma sessão.

O Windows registrou erros no controlador do disco USB D: durante a leitura inicial. A cópia do v3.9 foi concluída e verificada no SSD C:. A receita do piloto do AchaVagaAI em `../SaibaTudoAchaVagaIA/model/README.md` usa o modelo v23 derivado do Qwen2.5-1.5B-Instruct no SSD C:. Os pesos e relatórios do piloto ficam na pasta irmã `SaibaTudo-treino/achavagaai`.

## Android e contas

Nesta máquina, o JDK portátil Temurin 17.0.21.1 foi instalado em `.saibatudo-local/bin/jdk-17/jdk-17.0.21.1+2`. Em 26/11/2026, o SDK foi instalado em `.saibatudo-local/android-sdk`, com licenças aceitas, Platform 37.0, Platform Tools e Build Tools 36.0.0 e 37.0.0. O SDK Manager do Google usa o identificador `platforms;android-37.0` para esse pacote. O `local.properties` do AchaVagaAI aponta para o SDK instalado. O build local de APK e AAB, incluindo o lint de release, concluiu com sucesso.

1. No Android Studio, instale **Android SDK Command-line Tools (latest)** pelo SDK Manager. Localize um JDK 17 e o caminho completo de `cmdline-tools\latest\bin\sdkmanager.bat`. O JDK pode ser lido de uma instalação existente.
2. Aceite as licenças interativamente para o SDK privativo e execute o preparo com os caminhos reais:

   ```powershell
   $jdk = 'C:\caminho\jdk-17'
   $sdkmanager = 'C:\caminho\cmdline-tools\latest\bin\sdkmanager.bat'
   $env:JAVA_HOME = $jdk
   $sdk = Join-Path $PWD '.saibatudo-local\android-sdk'
   New-Item -ItemType Directory -Force -Path $sdk | Out-Null
   & $sdkmanager "--sdk_root=$sdk" --licenses
   powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\tools\preparar-windows.ps1 -Modo Android -JavaHome $jdk -SdkManager $sdkmanager
   ```

   O modo Android instala a plataforma SDK 37 e configura o `local.properties` de ambos os apps. Para testar, abra `Shell` e rode `.\gradlew.bat assembleDebug` de dentro de cada app. Se abrir o app no Android Studio, configure o Gradle JDK desse projeto e o Gradle User Home em `.saibatudo-local\gradle` pelo IDE para manter o cache isolado também ali.

3. Para publicar uma atualização Android, recupere a chave de assinatura original e preencha o `keystore.properties` local conforme a documentação do app. Uma chave diferente pode impedir a atualização de instalações existentes. Configure dispositivo físico ou emulador apenas se for executar testes em dispositivo.
4. O GitHub CLI usa `gh auth login`. A Vercel usa `vercel login`. O Modal usa `modal setup`, que abre o navegador para vincular a conta e pode ser conferido com `modal token info`. Execute esses logins no terminal `Shell`. No GitHub, confirme o acesso ao remoto com `git ls-remote origin HEAD`. Na Vercel e no Modal, escolha o projeto ou ambiente do app em questão. Para o bot, siga o plano e a documentação da branch para configurar o webhook e os valores de teste. Guarde tokens nos locais de segredo do app ou no gerenciador do serviço. Confira a lista e os nomes em [CLAUDE.md](../CLAUDE.md). Exerça publicação, assinatura e registro de webhook separadamente do preparo da máquina.

`-Modo Todos` reúne Dev, GPU e Android depois que os caminhos do JDK e do SDK Manager estiverem disponíveis e as licenças aceitas.
