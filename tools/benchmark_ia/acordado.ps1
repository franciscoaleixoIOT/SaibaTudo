# Mantém o Windows acordado (sem suspender) enquanto este processo viver. Encerre com Stop-Process ou apagando o arquivo-sinal.
# Uso: pwsh -NoProfile -File tools/benchmark_ia/acordado.ps1 -Sinal tools/benchmark_ia/out/acordado.on
param([string]$Sinal = "$PSScriptRoot\out\acordado.on", [int]$MaxHoras = 10, [switch]$ManterTela)

Add-Type -TypeDefinition @"
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

public static class TreinoAcordado {
    [DllImport("kernel32.dll")]
    private static extern uint SetThreadExecutionState(uint esFlags);

    public static void Aguardar(string sinal, int maxHoras, bool tela) {
        const uint continuous = 0x80000000;
        const uint systemRequired = 0x00000001;
        const uint displayRequired = 0x00000002;
        uint flags = continuous | systemRequired | (tela ? displayRequired : 0);
        if (SetThreadExecutionState(flags) == 0) {
            throw new InvalidOperationException("Windows recusou a solicitação de atividade.");
        }
        try {
            DateTime fim = DateTime.UtcNow.AddHours(maxHoras);
            while (File.Exists(sinal) && DateTime.UtcNow < fim) {
                Thread.Sleep(5000);
            }
        } finally {
            SetThreadExecutionState(continuous);
        }
    }
}
"@

$arquivo = New-Item -ItemType File -Force -Path $Sinal
[TreinoAcordado]::Aguardar($arquivo.FullName, $MaxHoras, $ManterTela.IsPresent)
