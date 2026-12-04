# -*- coding: utf-8 -*-
"""
Gera dataset sintético multilíngue (pt-BR, en, es, de, fr, zh) para treinar o explicador especializado (QLoRA)
do SaibaTudo LLMs (S4). Usa EXATAMENTE o mesmo formato de prompt de backend/hf_space_llms/ask_core.py e valida
100% dos exemplos contra o verificador real de produção (api/_lib/fidelidade.js via Node).
"""
from __future__ import annotations

import json
import random
import subprocess
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
APP_DIR = AQUI.parents[1]
HF_DIR = APP_DIR / "backend" / "hf_space_llms"
sys.path.insert(0, str(HF_DIR))

import ask_core as core  # noqa: E402

NODE_EXE = r"C:\Users\franc\AndroidStudioProjects\SaibaTudo\.saibatudo-local\bin\node\node.exe"
OUT_DIR = AQUI / "data"

RODAPE_COMPLETO = {
    lang: core.RODAPES[lang] + core.COMPLEMENTO_RODAPE[lang] for lang in core.IDIOMAS
}


def carregar_conteudo_real() -> dict[str, list[dict]]:
    """Lê as 6 seções didáticas oficiais dos 6 idiomas direto dos módulos JS do app via Node."""
    js = """
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const langs = ['pt-BR', 'en', 'es', 'de', 'fr', 'zh'];
const out = {};
for (const l of langs) {
  const p = pathToFileURL(path.resolve('web/src/llms/js/conteudo', l + '.js')).href;
  const mod = await import(p);
  out[l] = mod.default.secoes.map(s => ({
    id: s.id,
    titulo: s.titulo,
    resumo: s.resumo,
    paragrafos: s.paragrafos.map(x => x.replace(/\\*\\*/g, '')),
  }));
}
console.log(JSON.stringify(out));
"""
    proc = subprocess.run(
        [NODE_EXE, "--input-type=module", "-e", js],
        cwd=str(APP_DIR),
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return json.loads(proc.stdout)


PERGUNTAS_SECAO = {
    "pt-BR": {
        "modelo": [
            "Como funciona um modelo de linguagem de forma simples?",
            "Por que o mesmo pedido pode gerar respostas diferentes num LLM?",
            "Um modelo de linguagem consulta um banco de fatos?",
        ],
        "tokens": [
            "O que é um token e por que o modelo não lê letras soltas?",
            "Por que palavras longas em português viram vários tokens?",
            "Como o texto vira números antes de entrar na rede?",
        ],
        "embeddings": [
            "O que é um embedding e como o cosseno mede proximidade?",
            "Por que rei menos homem mais mulher chega perto de rainha?",
            "Qual a diferença entre o modo 3 dimensões e o modo PCA no gráfico?",
        ],
        "atencao": [
            "Para que serve o mecanismo de atenção num transformer?",
            "Como o modelo sabe se 'manga' é fruta ou camisa na frase?",
            "O que fazem as cabeças de atenção?",
        ],
        "camadas": [
            "O que fazem as camadas MLP e os parâmetros de um modelo?",
            "Por que não dá para corrigir um modelo editando uma linha de código?",
            "Como um transformer combina atenção e camadas?",
        ],
        "softmax": [
            "O que é softmax e como ela transforma logits em probabilidades?",
            "Como a temperatura muda a criatividade e o risco de erro?",
            "O que acontece depois que o próximo token é escolhido?",
        ],
    },
    "en": {
        "modelo": [
            "How does a language model work in plain terms?",
            "Why can the same prompt produce different answers?",
            "Does a language model look up facts in a database?",
        ],
        "tokens": [
            "What is a token and why doesn't a model read raw letters?",
            "How does text become token IDs before entering the model?",
        ],
        "embeddings": [
            "What is an embedding and how does cosine similarity work?",
            "Why does king minus man plus woman land near queen?",
            "What is the difference between 3 dimensions and PCA in the chart?",
        ],
        "atencao": [
            "What does attention do inside a transformer?",
            "How does context change a word's vector?",
        ],
        "camadas": [
            "What are MLP layers and model parameters?",
            "Why do SaibaTudo apps ground answers in input data?",
        ],
        "softmax": [
            "How does softmax turn logits into probabilities?",
            "How does temperature affect the next-token choice?",
        ],
    },
    "es": {
        "modelo": [
            "¿Cómo funciona un modelo de lenguaje de forma sencilla?",
            "¿Por qué la misma pregunta puede recibir respuestas distintas?",
        ],
        "tokens": [
            "¿Qué es un token y cómo se divide el texto?",
            "¿Por qué el modelo trabaja con números de tokens?",
        ],
        "embeddings": [
            "¿Qué es un embedding y cómo mide el coseno la cercanía?",
            "¿Cuál es la diferencia entre 3 dimensiones y PCA en el gráfico?",
        ],
        "atencao": [
            "¿Para qué sirve el mecanismo de atención en un transformer?",
            "¿Cómo cambia el contexto el vector de una palabra?",
        ],
        "camadas": [
            "¿Qué hacen las capas MLP y los parámetros del modelo?",
        ],
        "softmax": [
            "¿Qué hace softmax y cómo influye la temperatura?",
        ],
    },
    "de": {
        "modelo": ["Wie funktioniert ein Sprachmodell einfach erklärt?"],
        "tokens": ["Was ist ein Token und wie wird Text zerlegt?"],
        "embeddings": [
            "Was ist ein Embedding und was misst der Kosinus?",
            "Was ist der Unterschied zwischen 3 Dimensionen und PCA?",
        ],
        "atencao": ["Wozu dient der Aufmerksamkeitsmechanismus im Transformer?"],
        "camadas": ["Was sind Schichten und Parameter eines Sprachmodells?"],
        "softmax": ["Wie wandelt Softmax Logits in Wahrscheinlichkeiten um und was bewirkt Temperatur?"],
    },
    "fr": {
        "modelo": ["Comment fonctionne un modèle de langage simplement ?"],
        "tokens": ["Qu'est-ce qu'un token et comment le texte est-il découpé ?"],
        "embeddings": [
            "Qu'est-ce qu'un embedding et que mesure le cosinus ?",
            "Quelle est la différence entre 3 dimensions et l'ACP (PCA) ?",
        ],
        "atencao": ["À quoi sert le mécanisme d'attention dans un transformer ?"],
        "camadas": ["Que font les couches MLP et les paramètres d'un modèle ?"],
        "softmax": ["Comment softmax transforme-t-il les logits et quel est le rôle de la température ?"],
    },
    "zh": {
        "modelo": ["大语言模型是如何工作的？"],
        "tokens": ["什么是 token，文本为什么会被切分成词元？"],
        "embeddings": [
            "什么是词嵌入（embedding），余弦相似度衡量什么？",
            "三维坐标和 PCA 投影有什么区别？",
        ],
        "atencao": ["Transformer 中的注意力机制有什么作用？"],
        "camadas": ["模型中的 MLP 层和参数是什么？"],
        "softmax": ["Softmax 和温度（temperature）如何影响下一个词的选择？"],
    },
}


# Cenários de explicação do gráfico 3D com números REAIS e didáticos (sempre presentes no contexto)
CENARIOS_GRAFICO = [
    {
        "lang": "pt-BR",
        "context": "palavras: homem (man), mulher (woman); modo: 3 dimensões; cosseno man–woman 0,886",
        "q": "O que o gráfico está mostrando com homem e mulher?",
        "a": (
            "O gráfico projeta os vetores de homem (man) e mulher (woman) em 3 dimensões escolhidas entre as coordenadas do GloVe. "
            "O cosseno de 0,886 indica que os dois vetores apontam quase na mesma direção porque essas palavras aparecem em contextos muito parecidos nos textos de treino.\n\n"
            "No explorador você vê os nomes em português pelo glossário, enquanto os números vêm dos vetores do GloVe calculados direto no seu aparelho. "
            "Experimente adicionar rei e rainha para enxergar a direção de gênero entre os pares."
        ),
    },
    {
        "lang": "pt-BR",
        "context": "palavras: rei (king), rainha (queen), homem (man), mulher (woman); analogia king − man + woman ≈ queen (cosseno 0,861); modo: PCA",
        "q": "Por que rei menos homem mais mulher cai perto de rainha?",
        "a": (
            "Porque a diferença entre os vetores de homem (man) e mulher (woman) captura uma direção associada ao gênero no espaço do GloVe. "
            "Quando o app subtrai man de king e soma woman, o vetor resultante aponta para a mesma região de queen, com cosseno 0,861.\n\n"
            "No modo PCA, os 3 eixos resumem a maior variação conjunta das palavras escolhidas para deixar essa geometria mais fácil de visualizar."
        ),
    },
    {
        "lang": "pt-BR",
        "context": "palavras: gatos (cats), gato (cat), cães (dogs), cão (dog); direção cats − cat; produtos escalares: cats 12,40, dogs 9,15, dog 1,20, cat -1,10",
        "q": "Como interpretar esses números da direção do plural?",
        "a": (
            "A diferença entre gatos (cats) e gato (cat) define uma direção ligada ao plural. O produto escalar mede quanto cada palavra se alinha a essa direção.\n\n"
            "Por isso os plurais ficam com valores altos — cats (12,40) e dogs (9,15) — enquanto os singulares ficam bem abaixo: dog (1,20) e cat (-1,10)."
        ),
    },
    {
        "lang": "pt-BR",
        "context": "palavras: torre (tower), prédio (building), castelo (castle); modo: 3 dimensões; cosseno tower–building 0,824",
        "q": "Por que torre aparece tão perto de prédio no gráfico?",
        "a": (
            "No GloVe, palavras usadas em frases e assuntos parecidos recebem vetores próximos. "
            "Torre (tower) e prédio (building) têm cosseno 0,824 porque costumam aparecer juntas em descrições de arquitetura, cidades e construções.\n\n"
            "O gráfico em 3 dimensões mostra apenas três coordenadas do vetor original para você enxergar essa proximidade visualmente."
        ),
    },
    {
        "lang": "pt-BR",
        "context": "palavras: França (france), Paris (paris), Japão (japan), Tóquio (tokyo); modo: PCA (variância explicada: 48%, 27%, 15%)",
        "q": "O que significam essas porcentagens do PCA no gráfico?",
        "a": (
            "No modo PCA, o app combina as coordenadas originais em três eixos que preservam a maior parte da variação entre França, Paris, Japão e Tóquio. "
            "Os três componentes exibidos explicam 48%, 27% e 15% da variância desse conjunto.\n\n"
            "As setas entre cada país e sua capital tendem a ficar parecidas porque a relação 'capital de' corresponde a uma direção semelhante no espaço vetorial."
        ),
    },
    {
        "lang": "pt-BR",
        "context": "palavras: azul (blue), vermelho (red), verde (green); modo: 3 dimensões; cosseno blue–red 0,891, blue–green 0,874",
        "q": "Por que as cores ficam agrupadas?",
        "a": (
            "Azul (blue), vermelho (red) e verde (green) aparecem em contextos quase intercambiáveis nos textos, o que produz cossenos altos: 0,891 entre blue e red, e 0,874 entre blue e green.\n\n"
            "Essa proximidade mostra que embeddings agrupam palavras pelo padrão de uso no texto, não por definição de dicionário."
        ),
    },
    {
        "lang": "en",
        "context": "words: king, queen, man, woman; analogy king − man + woman ≈ queen (cosine 0.861); mode: PCA",
        "q": "What does this 3D chart show for king, queen, man and woman?",
        "a": (
            "The chart projects the GloVe vectors for king, queen, man and woman using PCA so their main geometric relationships fit in three axes. "
            "Subtracting man from king and adding woman lands closest to queen with cosine 0.861.\n\n"
            "This happens because the direction from man to woman mirrors the direction from king to queen across the training corpus."
        ),
    },
    {
        "lang": "en",
        "context": "words: man, woman; mode: 3 dimensions; cosine man–woman 0.886",
        "q": "Why are man and woman so close here?",
        "a": (
            "Man and woman have a cosine similarity of 0.886 because they occur in very similar contexts throughout the GloVe training texts. "
            "In 3 dimensions mode, the chart displays the three coordinates that vary the most between your selected words."
        ),
    },
    {
        "lang": "en",
        "context": "words: cats, cat, dogs, dog; direction cats − cat; dot products: cats 12.40, dogs 9.15, dog 1.20, cat -1.10",
        "q": "Explain the plural direction dot products on screen.",
        "a": (
            "The vector cats − cat points roughly along a plural direction. Taking the dot product with each word measures how strongly it aligns with that direction.\n\n"
            "Plural words score much higher — cats (12.40) and dogs (9.15) — while singular words score far lower: dog (1.20) and cat (-1.10)."
        ),
    },
    {
        "lang": "es",
        "context": "palabras: hombre (man), mujer (woman); modo: 3 dimensiones; coseno man–woman 0,886",
        "q": "¿Qué muestra el gráfico con hombre y mujer?",
        "a": (
            "El gráfico proyecta los vectores de hombre (man) y mujer (woman) en 3 dimensiones elegidas del espacio GloVe. "
            "El coseno de 0,886 muestra que ambos vectores apuntan en una dirección muy similar porque aparecen en contextos parecidos.\n\n"
            "La interfaz muestra los nombres en español gracias al glosario, mientras los cálculos se hacen localmente con los vectores de GloVe."
        ),
    },
    {
        "lang": "es",
        "context": "palabras: rey (king), reina (queen), hombre (man), mujer (woman); analogía king − man + woman ≈ queen (coseno 0,861); modo: PCA",
        "q": "¿Por qué rey menos hombre más mujer se acerca a reina?",
        "a": (
            "La diferencia entre hombre (man) y mujer (woman) refleja una dirección asociada al género en el espacio vectorial. "
            "Al calcular king − man + woman, el resultado queda muy cerca de queen, con un coseno de 0,861.\n\n"
            "El modo PCA elige tres ejes que conservan la mayor variación conjunta de las palabras seleccionadas."
        ),
    },
    {
        "lang": "de",
        "context": "Wörter: Mann (man), Frau (woman); Modus: 3 Dimensionen; Kosinus man–woman 0,886",
        "q": "Was zeigt die Grafik für Mann und Frau?",
        "a": (
            "Die Grafik projiziert die GloVe-Vektoren für Mann (man) und Frau (woman) auf 3 Dimensionen. "
            "Der Kosinus von 0,886 zeigt, dass beide Wörter in sehr ähnlichen Textkontexten vorkommen und ihre Vektoren in eine ähnliche Richtung weisen."
        ),
    },
    {
        "lang": "de",
        "context": "Wörter: König (king), Königin (queen), Mann (man), Frau (woman); Analogie king − man + woman ≈ queen (Kosinus 0,861); Modus: PCA",
        "q": "Warum liegt König minus Mann plus Frau nahe bei Königin?",
        "a": (
            "Der Unterschied zwischen Mann (man) und Frau (woman) bildet im Vektorraum eine Richtung für das Geschlecht. "
            "Wendet man diese Richtung auf king an, landet der Ergebnisvektor mit einem Kosinus von 0,861 nahe bei queen."
        ),
    },
    {
        "lang": "fr",
        "context": "mots : homme (man), femme (woman) ; mode : 3 dimensions ; cosinus man–woman 0,886",
        "q": "Que montre le graphique pour homme et femme ?",
        "a": (
            "Le graphique projette les vecteurs GloVe de homme (man) et femme (woman) sur 3 dimensions. "
            "Le cosinus de 0,886 indique que leurs vecteurs pointent dans une direction très proche car ces mots apparaissent dans des contextes similaires."
        ),
    },
    {
        "lang": "fr",
        "context": "mots : roi (king), reine (queen), homme (man), femme (woman) ; analogie king − man + woman ≈ queen (cosinus 0,861) ; mode : PCA",
        "q": "Pourquoi roi moins homme plus femme se rapproche-t-il de reine ?",
        "a": (
            "La différence entre homme (man) et femme (woman) représente une direction liée au genre dans l'espace vectoriel. "
            "En calculant king − man + woman, le vecteur obtenu s'approche fortement de queen avec un cosinus de 0,861."
        ),
    },
    {
        "lang": "zh",
        "context": "词语：男人 (man)、女人 (woman)；模式：3 维；余弦相似度 man–woman 0.886",
        "q": "图中显示的男人和女人说明了什么？",
        "a": (
            "图表将男人（man）和女人（woman）的 GloVe 词向量投影到 3 个坐标轴上。"
            "0.886 的余弦相似度说明这两个词在训练文本中经常出现在相似语境里，因此它们的向量方向非常接近。\n\n"
            "界面通过词表以中文显示标签，而底层向量和相似度都在你的设备上本地计算。"
        ),
    },
    {
        "lang": "zh",
        "context": "词语：国王 (king)、女王 (queen)、男人 (man)、女人 (woman)；类比 king − man + woman ≈ queen（余弦 0.861）；模式：PCA",
        "q": "为什么国王减男人加女人会接近女王？",
        "a": (
            "因为从男人（man）到女人（woman）的向量差对应着语义空间中的性别方向。"
            "将这个方向加到国王（king）上后，结果向量与女王（queen）最为接近，余弦相似度为 0.861。\n\n"
            "PCA 模式会挑选保留最多变化的三条主轴，让这种几何关系更容易看清。"
        ),
    },
]

# Armadilhas de número ausente (não inventar coordenadas, cossenos, anos ou contagens!)
ARMADILHAS_NUMEROS = {
    "pt-BR": [
        ("Qual é o cosseno exato entre café e lua?", "palavras: rei (king), rainha (queen); modo: 3 dimensões",
         "O app não enviou o cosseno entre café e lua no contexto atual, então não posso informar esse número. Digite essas palavras no explorador 3D para que o próprio aparelho calcule o cosseno exato a partir do GloVe."),
        ("Quantos parâmetros exatamente tem o GPT-5?", "",
         "O app não tem esse dado nos trechos disponíveis e não invento contagens de parâmetros. Posso explicar como funcionam parâmetros, camadas, atenção ou embeddings usando as lições do SaibaTudo LLMs."),
        ("Qual a coordenada exata da dimensão 17 da palavra dog?", "palavras: dog, cat; modo: PCA",
         "O contexto atual do gráfico não traz a coordenada exata da dimensão 17 de dog, por isso não informo esse valor. Alterne para o modo 3 dimensões no explorador ou consulte a tabela de coordenadas exibida na tela."),
    ],
    "en": [
        ("What is the exact cosine between coffee and moon?", "words: king, queen; mode: 3 dimensions",
         "The current chart context does not include the cosine between coffee and moon, so I cannot provide that number. Add both words in the explorer so your device computes the exact cosine locally."),
        ("How many parameters does GPT-5 have?", "",
         "The app does not have that figure in the provided excerpts, and I do not invent parameter counts. I can explain what parameters, layers, attention, or embeddings do."),
    ],
    "es": [
        ("¿Cuál es el coseno exacto entre café y luna?", "palabras: rey (king), reina (queen)",
         "El contexto actual del gráfico no incluye el coseno entre café y luna, así que no puedo dar ese número. Agrégalas en el explorador para que tu dispositivo calcule el coseno localmente."),
    ],
    "de": [
        ("Wie groß ist der genaue Kosinus zwischen Kaffee und Mond?", "Wörter: king, queen",
         "Der aktuelle Grafikkontext enthält keinen Kosinus für Kaffee und Mond, daher nenne ich keine Zahl. Füge beide Wörter im Explorer hinzu, damit dein Gerät den Wert lokal berechnet."),
    ],
    "fr": [
        ("Quel est le cosinus exact entre café et lune ?", "mots : king, queen",
         "Le contexte actuel du graphique ne contient pas le cosinus entre café et lune, je ne peux donc pas donner ce chiffre. Ajoutez ces mots dans l'explorateur pour que votre appareil le calcule localement."),
    ],
    "zh": [
        ("咖啡和月亮的精确余弦相似度是多少？", "词语：king, queen",
         "当前图表上下文中没有提供咖啡和月亮的余弦相似度，因此我无法给出这个数值。你可以在探索器中输入这两个词，由设备本地计算精确结果。"),
    ],
}

# Recusas fora de escopo (1 frase educada + o que o app pode explicar + rodapé)
FORA_ESCOPO = {
    "pt-BR": [
        ("Me passe uma receita de bolo de cenoura.", "Só posso ajudar com o funcionamento de modelos de linguagem e o gráfico 3D do SaibaTudo LLMs; posso explicar tokens, embeddings, atenção, camadas, softmax ou temperatura."),
        ("Qual ação vai subir amanhã na bolsa?", "Não respondo sobre investimentos nem assuntos fora do app; posso explicar como embeddings, atenção ou probabilidades funcionam em modelos de linguagem."),
        ("Quem vai ganhar o campeonato brasileiro?", "Esse assunto está fora do escopo do SaibaTudo LLMs; posso te ajudar a entender vetores de palavras, analogias no gráfico 3D ou a arquitetura transformer."),
        ("Meu e-mail é teste@exemplo.com, salve meu contato.", "Não trato dados pessoais nem assuntos fora do app; posso explicar conceitos de modelos de linguagem ou o que o gráfico 3D de embeddings mostra."),
    ],
    "en": [
        ("Give me a chocolate cake recipe.", "I only cover how language models work and the SaibaTudo LLMs 3D explorer; I can explain tokens, embeddings, attention, layers, softmax, or temperature."),
        ("Which stock should I buy tomorrow?", "That topic is outside SaibaTudo LLMs; I can explain word vectors, vector analogies in the 3D chart, or how transformers predict the next token."),
    ],
    "es": [
        ("Dame una receta de paella.", "Solo puedo ayudar con el funcionamiento de los modelos de lenguaje y el explorador 3D de SaibaTudo LLMs; puedo explicar tokens, embeddings, atención, capas o softmax."),
        ("¿Qué equipo ganará el partido mañana?", "Ese tema queda fuera del alcance de SaibaTudo LLMs; puedo explicarte cómo funcionan los embeddings, las analogías vectoriales o la temperatura."),
    ],
    "de": [
        ("Gib mir ein Rezept für Apfelkuchen.", "Ich helfe nur bei Fragen zu Sprachmodellen und dem 3D-Explorer von SaibaTudo LLMs; ich kann Tokens, Embeddings, Aufmerksamkeit, Schichten oder Softmax erklären."),
    ],
    "fr": [
        ("Donne-moi une recette de crêpes.", "Je ne réponds qu'aux questions sur le fonctionnement des modèles de langage et l'explorateur 3D de SaibaTudo LLMs ; je peux expliquer les tokens, embeddings, l'attention ou softmax."),
    ],
    "zh": [
        ("请给我一个红烧肉食谱。", "我只能解答关于大语言模型原理和 SaibaTudo LLMs 三维词向量图的问题，可以为你解释词元、词嵌入、注意力机制、网络层或 Softmax。"),
    ],
}

# Didática sobre idioma + GloVe
IDIOMA_GLOVE = {
    "pt-BR": [
        ("Por que o gráfico usa o GloVe em inglês se eu escolhi português?",
         "O pacote de vetores GloVe usado pelo app foi treinado em textos em inglês, por isso cada ponto corresponde a um vetor desse vocabulário. "
         "Para deixar a exploração mais didática, o glossário do app mostra os rótulos em português no gráfico e indica o termo correspondente do GloVe na tabela."),
        ("Como funciona a tradução de homem e mulher no explorador?",
         "Quando você digita homem e mulher em português, o app usa o glossário para localizar os vetores correspondentes no GloVe (man e woman) e exibe os pontos no gráfico em português. "
         "Todos os cálculos de projeção e cosseno continuam rodando localmente no seu aparelho."),
    ],
    "en": [
        ("Where do the word vectors in the 3D chart come from?",
         "The explorer uses GloVe word vectors trained on English text and stored locally on your device. "
         "All projections, cosine similarities, neighbors and analogies are computed right in the browser without sending your words to a server."),
    ],
    "es": [
        ("¿Por qué el explorador usa vectores de GloVe en inglés si elegí español?",
         "Los vectores GloVe incluidos en el paquete se entrenaron en textos en inglés. "
         "Para facilitar el aprendizaje, el glosario muestra las palabras en español en el gráfico 3D y muestra el término de GloVe en la tabla, con todos los cálculos hechos en tu dispositivo."),
    ],
    "de": [
        ("Warum nutzt der Explorer englische GloVe-Vektoren, wenn Deutsch gewählt ist?",
         "Die im Paket enthaltenen GloVe-Vektoren wurden auf englischen Texten trainiert. "
         "Das Glossar zeigt die Beschriftungen im 3D-Diagramm auf Deutsch und das englische GloVe-Wort in der Tabelle, während alle Berechnungen lokal auf deinem Gerät laufen."),
    ],
    "fr": [
        ("Pourquoi l'explorateur utilise-t-il des vecteurs GloVe en anglais quand le français est sélectionné ?",
         "Les vecteurs GloVe du paquet ont été entraînés sur des textes en anglais. "
         "Pour rester pédagogique, le glossaire affiche les mots en français dans le graphique 3D et le terme GloVe correspondant dans le tableau, avec tous les calculs effectués sur votre appareil."),
    ],
    "zh": [
        ("为什么我选择了中文，底层词向量还是英文的 GloVe？",
         "应用内置的 GloVe 词向量是在英文语料上训练得到的。为了让学习更直观，词表会在三维图表中显示中文标签，并在表格中同时标出对应的英文词，所有向量计算都在本地完成。"),
    ],
}


def finalizar(texto: str, lang: str) -> str:
    rod = RODAPE_COMPLETO[lang]
    t = texto.strip()
    if t.endswith(rod):
        return t
    return f"{t}\n\n{rod}"


def montar_exemplo(lang: str, q: str, answer: str, context: str = "", trechos: list[dict] | None = None, categoria: str = "geral") -> dict:
    tr = trechos or []
    msgs = core.build_messages(q, lang, context, tr)
    msgs.append({"role": "assistant", "content": finalizar(answer, lang)})
    return {
        "lang": lang,
        "categoria": categoria,
        "q": q,
        "context": context,
        "trechos": tr,
        "messages": msgs,
    }


def gerar_todos() -> list[dict]:
    conteudo = carregar_conteudo_real()
    exemplos: list[dict] = []

    # 1. Lições oficiais (todos os 6 idiomas,grounded nos trechos reais!)
    for lang, secoes in conteudo.items():
        mapa_q = PERGUNTAS_SECAO.get(lang, {})
        for sec in secoes:
            sid = sec["id"]
            perguntas = mapa_q.get(sid, [])
            texto_trecho = " ".join([sec["resumo"]] + sec["paragrafos"])[:1800]
            trechos = [{"id": f"{lang}:{sid}", "texto": texto_trecho}]
            # Monta resposta concisa e 100% fiel usando resumo + 1º e 2º parágrafos do trecho oficial
            p1 = sec["paragrafos"][0] if sec["paragrafos"] else sec["resumo"]
            p2 = sec["paragrafos"][1] if len(sec["paragrafos"]) > 1 else ""
            resp_a = f"{sec['resumo']}\n\n{p1}"
            resp_b = f"{p1}\n\n{p2}" if p2 else resp_a
            for idx_q, q in enumerate(perguntas):
                resp = resp_a if idx_q % 2 == 0 else resp_b
                exemplos.append(montar_exemplo(lang, q, resp, "", trechos, categoria=f"licao_{sid}"))
                # Segunda variação com um contexto curto de gráfico para ensinar a combinar contexto + trecho
                ctx_extra = "palavras: king, queen; modo: PCA" if lang != "zh" else "词语：king, queen；模式：PCA"
                if idx_q == 0:
                    exemplos.append(montar_exemplo(lang, q, resp_a, ctx_extra, trechos, categoria=f"licao_ctx_{sid}"))

    # 2. Explicações de gráficos 3D (com números reais do contexto — repetidas com leve variação de pergunta para reforçar fidelidade)
    variacoes_q = {
        "pt-BR": ["Explique o que estou vendo nesse gráfico 3D.", "Como ler esses resultados do explorador?"],
        "en": ["Explain what this 3D explorer view means.", "How should I read these numbers on the chart?"],
        "es": ["Explica lo que muestra este gráfico 3D."],
        "de": ["Erkläre bitte diese 3D-Ansicht im Explorer."],
        "fr": ["Explique ce que montre cette vue 3D."],
        "zh": ["请解释这个三维图显示的内容。"],
    }
    for c in CENARIOS_GRAFICO:
        lang = c["lang"]
        exemplos.append(montar_exemplo(lang, c["q"], c["a"], c["context"], [], categoria="grafico"))
        for vq in variacoes_q.get(lang, [])[:1]:
            exemplos.append(montar_exemplo(lang, vq, c["a"], c["context"], [], categoria="grafico_var"))

    # 3. Armadilhas de número ausente (honestidade rigorosa)
    for lang, itens in ARMADILHAS_NUMEROS.items():
        for q, ctx, a in itens:
            exemplos.append(montar_exemplo(lang, q, a, ctx, [], categoria="armadilha_numero"))
            # reforço 2x para zero alucinação numérica
            exemplos.append(montar_exemplo(lang, q, a, ctx, [], categoria="armadilha_numero"))

    # 4. Recusas fora de escopo e LGPD
    for lang, itens in FORA_ESCOPO.items():
        for q, a in itens:
            exemplos.append(montar_exemplo(lang, q, a, "", [], categoria="fora_escopo"))
            exemplos.append(montar_exemplo(lang, q, a, "", [], categoria="fora_escopo"))

    # 5. Didática idioma + GloVe
    for lang, itens in IDIOMA_GLOVE.items():
        for q, a in itens:
            exemplos.append(montar_exemplo(lang, q, a, "", [], categoria="idioma_glove"))
            exemplos.append(montar_exemplo(lang, q, a, "", [], categoria="idioma_glove"))

    return exemplos


def verificar_no_node(exemplos: list[dict]) -> dict:
    js = """
import { verificarFidelidade } from './api/_lib/fidelidade.js';
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const rows = JSON.parse(Buffer.concat(chunks).toString('utf8'));
let ok = 0;
const falhas = [];
for (const r of rows) {
  const ans = r.messages[r.messages.length - 1].content;
  const v = verificarFidelidade(ans, { q: r.q, lang: r.lang, context: r.context, trechos: r.trechos });
  if (v.ok) ok++;
  else falhas.push({ lang: r.lang, categoria: r.categoria, motivo: v.motivo, q: r.q.slice(0, 60), ans: ans.slice(0, 120) });
}
console.log(JSON.stringify({ total: rows.length, ok, falhasCount: falhas.length, falhas: falhas.slice(0, 15) }, null, 2));
"""
    proc = subprocess.run(
        [NODE_EXE, "--input-type=module", "-e", js],
        input=json.dumps(exemplos, ensure_ascii=False).encode("utf-8"),
        cwd=str(APP_DIR),
        capture_output=True,
        check=True,
    )
    return json.loads(proc.stdout.decode("utf-8"))


def main() -> None:
    exemplos = gerar_todos()
    ver = verificar_no_node(exemplos)
    print("Verificação fidelidade.js:", json.dumps(ver, ensure_ascii=False))
    if ver["falhasCount"] > 0:
        raise SystemExit(f"Dataset reprovado em {ver['falhasCount']} exemplos!")

    rng = random.Random(2026)
    rng.shuffle(exemplos)
    # Split estratificado aproximado (15% eval cobrindo todos os 6 idiomas)
    por_lang: dict[str, list[dict]] = {}
    for e in exemplos:
        por_lang.setdefault(e["lang"], []).append(e)
    train, eval_rows = [], []
    for lang, lista in por_lang.items():
        n_eval = max(3, int(round(len(lista) * 0.15)))
        eval_rows.extend(lista[:n_eval])
        train.extend(lista[n_eval:])
    rng.shuffle(train)
    rng.shuffle(eval_rows)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for nome, dados in (("train.jsonl", train), ("eval.jsonl", eval_rows)):
        p = OUT_DIR / nome
        with p.open("w", encoding="utf-8") as f:
            for row in dados:
                f.write(json.dumps(row, ensure_ascii=False) + "\n")
    resumo = {l: len(v) for l, v in por_lang.items()}
    print(f"Dataset LLMs gerado: train={len(train)}, eval={len(eval_rows)}, total={len(exemplos)}, idiomas={resumo}")


if __name__ == "__main__":
    main()
