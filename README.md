# Forja

App de treino para o muscle-up e para o supino (80 kg × 6 e 100 kg × 1): plano com pesos calculados automaticamente, registo de séries com temporizador de descanso, progresso, peso corporal, hábitos e corrida. Funciona no telemóvel e no PC, instala-se como app e funciona sem internet.

É uma página estática (HTML, CSS e JavaScript sem dependências), por isso aloja-se em qualquer lado. Abaixo está o caminho para o GitHub Pages, que é grátis.

## Publicar no GitHub Pages

### Pelo site do GitHub (sem terminal)

1. Em github.com carrega em **New repository**. Nome: `forja`. Visibilidade: **Public** (o GitHub Pages grátis precisa de repositório público; os teus dados de treino não ficam aqui). Cria o repositório.
2. Na página do repositório vazio, carrega em **uploading an existing file** e arrasta para lá **o conteúdo** desta pasta (o `index.html`, o `sw.js`, as pastas `css`, `js`, `fonts`, `icons`, etc.), não a pasta em si. Carrega em **Commit changes**.
3. Vai a **Settings → Pages**. Em "Build and deployment" escolhe **Deploy from a branch**, branch **main**, pasta **/ (root)** e carrega em **Save**.
4. Passado um ou dois minutos a app fica em `https://pedroiralmeida.github.io/forja/`.

### Pelo terminal (git + GitHub CLI)

```bash
cd forja
git init -b main
git add .
git commit -m "Forja: primeira versão"
gh repo create forja --public --source=. --push
gh api -X POST repos/pedroiralmeida/forja/pages -f "source[branch]=main" -f "source[path]=/"
```

## Instalar no telemóvel

- **Android (Chrome):** abre o link, menu ⋮ e depois **Instalar app** (ou "Adicionar ao ecrã principal").
- **iPhone (Safari):** abre o link, botão Partilhar e depois **Adicionar ao ecrã principal**. Usa sempre a app instalada: o Safari pode apagar os dados de sites não instalados ao fim de algumas semanas sem uso.

No PC, o Chrome e o Edge mostram um ícone de instalar na barra de endereço.

## Sincronizar PC e telemóvel

Na app: **Mais → Sincronização**, e segue os passos. A app guarda os dados num ficheiro (`forja-dados.json`) de um repositório **privado** do GitHub, só teu, com um token que só dá acesso a esse repositório. Repete no outro dispositivo com o mesmo token. As alterações dos vários dispositivos juntam-se sozinhas e o histórico do repositório permite recuar a qualquer dia. (A alternativa antiga, um gist secreto, continua a funcionar.)

Faz também um backup de vez em quando em **Mais → Backup e dados**.

## Atualizar a app

Depois de mudares ficheiros, sobe a versão nos dois sítios, `APP_VERSION` em `js/data.js` e `VERSION` em `sw.js` (por exemplo `1.50.1` e `forja-v1.50.1`), e faz push. A app atualiza-se sozinha da próxima vez que a abrires ou voltares a ela. Durante um treino mostra só um aviso, e se tiveres alguma coisa a meio (texto por guardar, uma janela aberta, um treino a ser corrigido) espera que acabes.

Se criares um ficheiro novo, junta-o à lista `CODE` (ou `FILES`, para letras e ícones) em `sw.js`; sem isso a app não abre sem internet. Se for preciso logo ao abrir, junta-o também aos `modulepreload` do `index.html`. Se trocares o conteúdo de uma letra ou de um ícone, sobe o número de `FIXED` em `sw.js`.

## Testar localmente

Os módulos JavaScript não funcionam a partir de `file://`, por isso serve a pasta:

```bash
python -m http.server 8000
```

e abre `http://localhost:8000`.

## Estrutura

- `js/data.js`: exercícios, programa (dias do Supera e do Estádio), fases e marcos do muscle-up, texto do guia, versão.
- `js/engine.js`: 1RM estimado (tabela de RPE), progressão automática, deload, objetivos, previsão, peso corporal.
- `js/store.js`: os dados em memória, junção entre dispositivos e sincronização com o GitHub. `js/db.js`: a base de dados do browser (IndexedDB).
- `js/view-*.js`: ecrãs. `js/protein.js` e `js/meals.js`: alimentos e refeições. `js/story.js`: imagem do dia. `js/chart-live.js`: o gráfico interativo do Progresso e dos exercícios. `js/charts.js` e `js/plates.js`: gráficos simples (Corpo) e barra com discos.
- `js/ui.js`: componentes partilhados e temporizador. `js/main.js`: arranque, navegação e atualizações.
- `sw.js`: cache para funcionar sem internet.

## Regras do código

- **Um registo nunca se altera no sítio.** Faz-se uma cópia, muda-se a cópia e grava-se com `put()`. É o `put()` que grava no dispositivo, marca a alteração para a sincronização e faz subir `rev`, que diz às contas guardadas que têm de ser refeitas.
- **O que sai de `cached` e `cachedAll` (em `engine.js`) lê-se, mas não se altera.** Antes de um `sort` ou `push`, faz uma cópia (`[...lista]`). `cached` serve para contas que só dependem dos treinos, do plano e do peso; se a conta olhar para hábitos, stock, compras ou lembretes, usa `cachedAll`. Uma função que use `planToday()` não se guarda, a não ser que o dia faça parte da chave.
- **Onde estão os dados no dispositivo:** na IndexedDB `forja` (`resumo`, com tudo, e `diario`, com o que mudou desde o último resumo). No `localStorage` ficam as coisas do dispositivo (`forja.local.v1`: treino em curso, sincronização) e uma cópia de segurança dos dados (`forja.state.v1`), refeita ao sair da app enquanto for pequena.
- **Para testar com dados:** num perfil novo do browser, grava o JSON em `localStorage['forja.state.v1']` e recarrega. Num perfil que já tenha dados, junta-se aos que lá estão em vez de os substituir.
- **Ao corrigir `forja-dados.json` à mão**, põe um `updatedAt` atual (em milissegundos) no registo que mudares.

## Dados enviados pelo Claude

O ficheiro `claude/inbox.json` tem registos (compras, stock e outros) que o Claude escreve no repositório. A app vai buscá-lo sempre que abre e junta-o aos teus dados com a mesma regra da sincronização: ganha a versão mais recente de cada registo. Por isso, o que alterares ou apagares na app não volta atrás.

Como o repositório é público, este ficheiro também é. Não tem moradas, números de encomenda nem dados de pagamento.

## Plano e histórico

- Semana base com 4 treinos (Supera à segunda e quarta, Estádio à terça e quinta), feitos por esta ordem. Muda-se em Mais → Definições.
- **O treino que falta vem sempre primeiro.** Se um dia falha, o dia seguinte pede esse mesmo treino e os outros andam um dia para a frente. Só passa outro à frente se nesse dia não puder ser: chuva provável no Estádio, Supera fechado, sexta (só dá no Supera, à hora de almoço), ou se ontem já se treinou nesse sítio.
- O que não couber nos dias de treino vai para a sexta, o sábado ou o domingo. Se a semana acaba com um por fazer, a seguinte começa por ele (e continua a ter 4 treinos). Com os 4 feitos, esses dias são opcionais; só aí a app sugere o Supera C.
- Contam-se 2 treinos em cada sítio: um Supera a mais é extra e não tapa a falta de um Estádio.
- Sem faltas, a app só troca dias do Supera com dias do Estádio, mantendo quantos há em cada sítio: para não treinar no mesmo sítio dois dias seguidos (por exemplo, Supera no domingo e na segunda), para fugir à chuva no Estádio entre as 17h e as 21h (previsão da Open-Meteo, vista no máximo de 3 em 3 horas) e para não marcar o Supera num dia em que está fechado. O ecrã Hoje explica cada troca e deixa escolher o sítio à mão.
- **Juntar exercícios a meio do treino** (o + no topo): as sugestões vêm de `exerciseIdeas()`, em `js/engine.js`, conforme o sítio, o que o treino já tem, o que costumas fazer, as dores marcadas há pouco e o que está em pausa. O sítio, as palavras para procurar, as zonas que carrega e o motivo de cada exercício estão no catálogo `EX`, em `js/data.js`. Um exercício juntado fica com `added: true` e com um `slotId` que começa por `X_`; a receita é a do plano, se lá estiver.
- **Tentativa combinada no bench press** (`BENCH_NEXT_TOP`, em `js/data.js`): uma série pesada marcada para um Supera A entre duas datas. A seguir ao último aquecimento a app pergunta pelo pulso; se a resposta passar do limite (`wrist`), a série sai desse treino e passa para o Supera seguinte. A entrada do treino guarda `attempt` (o que estava marcado) e `wrist` (`ok` ou `stop`).
- **Recuperação ativa** (`RECOVERY`, em `js/data.js`): aparece no Hoje nos dias livres e guarda-se em `habits[dia].recovery` (`casa` ou `gym`). Não conta como treino nem mexe na ordem dos treinos.
- **Gráficos do Progresso**: cada vista (1RM estimado, peso na barra, caminho para o muscle-up, cada exercício) é uma função em `js/view-progress.js` que diz ao `liveChart()` o que desenhar e o que escrever para cada treino. As contas vêm de `benchCurve()`, `benchLoads()`, `repsCurve()` e `muPath()`, em `js/engine.js`. Os treinos de deload nunca entram nas linhas: aparecem só assinalados.
- Um treino só conta como falhado se não foi reposto na mesma semana (`weekStatus().missed`); o motivo fica registado. A rotação (A e B, Estádio 1 e 2) nunca salta.
- No código, tudo isto está em `weekAhead()` e `nextWorkout()`, em `js/engine.js`.
- A app guarda o máximo de histórico: contexto de cada treino (o que foi sugerido, reposição ou extra, peso corporal, 1RM estimado), o que foi receitado, as séries por fazer, o esforço, a energia, as dores, as condições no parque, todas as pesagens do dia, as versões do plano e as versões anteriores de treinos editados ou apagados. Tudo vai no backup JSON e na sincronização.


## Créditos

Os emojis da imagem do dia (pasta `icons/emoji/`) são do [Twemoji](https://github.com/jdecked/twemoji), © Twitter, Inc. e contribuidores, com a licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
