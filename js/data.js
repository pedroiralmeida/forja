// Biblioteca de exercícios, programa, fases do muscle-up e conteúdo do guia

// kind: barbell | dumbbell | machine | weighted_bw (peso extra, pode ser 0) | bodyweight | band
// tier: main | secondary | accessory | skill  (define o descanso por defeito)
// Exercícios. kind diz o que se escreve em cada série; tier decide o descanso.
//   at     onde se faz: s = Supera, e = Estádio (para sugerir exercícios a meio do treino)
//   pt     palavras em português, só para procurar
//   hard   zonas que carrega mais: se marcaste dor numa delas há pouco, não aparece nos sugeridos
//   why    para que serve: aparece como motivo nos sugeridos
//   add    séries e reps quando é juntado à mão e não está em nenhum treino do plano
export const EX = {
  bench: {
    name: 'Bench press', kind: 'barbell', tier: 'main', group: 'peito', at: 's', pt: 'supino barra', hard: ['pulso'],
    cues: [
      'Montagem por esta ordem: pés, mãos, arco. Pés no sítio, calcanhares no chão.',
      'Mãos: barra na base da palma, nós dos dedos para cima, aperta com força. A partir daqui as mãos não mexem.',
      'Arco: com as mãos presas, puxa-te para debaixo da barra. Omoplatas juntas e para baixo, peito para cima, pés a empurrar o chão para trás. O peito sobe pelas costas de cima, não por dobrar a lombar.',
      'Tira a barra sem os ombros subirem.',
      'Cotovelos por baixo da barra, a cerca de 45° do tronco. Ajuda tentar "partir a barra ao meio".',
      'Desce controlado, cerca de 1 s em todas as reps, e sobe com intenção.',
      'Pulso um pouco dobrado não faz mal: a barra tem de ficar por cima do antebraço.',
    ],
  },
  bench_paused: {
    name: 'Paused bench press', kind: 'barbell', tier: 'main', group: 'peito', at: 's', pt: 'supino com pausa', hard: ['pulso'],
    note: 'pausa de 2 s com a barra parada no peito',
    cues: [
      'A barra fica completamente parada no peito durante 2 segundos.',
      'Mantém a tensão nas costas durante a pausa: não "afundes" no banco.',
      'Mesmo arco do bench press (omoplatas, depois peito, depois pernas), e mantém-no durante a pausa.',
      'Constrói força a sair do peito, que é onde o 100 kg costuma falhar.',
    ],
  },
  bench_close: {
    name: 'Close-grip bench press', kind: 'barbell', tier: 'secondary', group: 'tríceps', at: 's', pt: 'supino pega fechada', why: 'Ajuda no bench press: tríceps para acabar a subida.', hard: ['pulso', 'cotovelo'], add: { mode: 'double', sets: 3, min: 6, max: 10, startPct: 0.65 },
    note: 'mãos à largura dos ombros',
    cues: ['Mãos à largura dos ombros, cotovelos mais junto ao corpo.', 'Reforça o tríceps para o bloqueio final do supino.'],
  },
  incline_db: {
    name: 'Incline dumbbell press', kind: 'dumbbell', tier: 'accessory', group: 'peito', at: 's', pt: 'supino inclinado halteres', why: 'Ajuda no bench press: parte de cima do peito.',
    note: 'peso de cada halter',
    cues: ['Banco a 30°.', 'Desce até sentires alongamento no peito; sobe sem bater os halteres.'],
  },
  ohp_db: {
    name: 'Dumbbell shoulder press', kind: 'dumbbell', tier: 'accessory', group: 'ombros', at: 's', pt: 'press de ombros halteres', hard: ['ombro'],
    note: 'peso de cada halter',
    cues: ['Sentado ou de pé, abdominais contraídos.', 'Sobe até aos braços quase estendidos, sem arquear a lombar.'],
  },
  weighted_pullup: {
    name: 'Weighted pull-ups', kind: 'weighted_bw', tier: 'secondary', group: 'costas', at: 'se', pt: 'elevações com peso lastro', hard: ['cotovelo'], add: { mode: 'double', sets: 3, min: 3, max: 6, startAdded: 0 },
    note: 'regista só o peso extra: 0 sem peso; depois cinto de lastro ou mochila com peso',
    cues: ['Começa com os braços estendidos e omoplatas ativas.', 'Queixo acima da barra em todas as reps; nada de meias reps.'],
  },
  pullup_slow: {
    name: 'Slow eccentric pull-ups', kind: 'bodyweight', tier: 'secondary', group: 'costas', at: 'e', pt: 'elevações lentas excêntrica', hard: ['cotovelo'], alts: ['archer_pull', 'pullup'],
    note: 'só o peso do corpo; 3 segundos a descer',
    cues: ['Mesma forma das pull-ups: braços esticados em baixo, ombros puxados para baixo antes de subir, corpo firme sem balanço. Cotovelos a descer junto ao corpo até ao lado das costelas, não abertos como asas.', 'Sobe normal, queixo acima da barra.', 'Desce devagar, a contar "mil e um, mil e dois, mil e três", até os braços ficarem totalmente esticados.', 'Esforço: RPE 8, contado pela subida. A descida lenta é fácil, por isso não te guies por ela: para quando a subida já estiver lenta e só conseguirias mais 1 ou 2 pull-ups. Se assim só saírem 3 ou 4 reps, está certo.', 'Nunca subas até já não conseguires mais nenhuma: cansa demasiado para o resto do treino e carrega os cotovelos.', 'Quando fizeres 8 reps em todas as séries, passa para archer pull-ups (troca o exercício).', 'Pernas sempre juntas.', 'Olha em frente e leva o peito à barra: não estiques o pescoço nem inclines a cabeça para trás para o queixo passar.'],
  },
  archer_pull: {
    name: 'Archer pull-ups', kind: 'bodyweight', tier: 'secondary', group: 'costas', at: 'e', pt: 'elevações arqueiro', hard: ['cotovelo'], alts: ['pullup_slow', 'pullup'],
    note: 'reps por cada lado',
    cues: ['Pega larga. Puxa para um lado, com o outro braço quase esticado a ajudar.', 'Alterna os lados; regista as reps de cada lado.', 'Dá força de um braço sem precisares de pesos.', 'Pernas sempre juntas.', 'Olha em frente e leva o peito à barra: não estiques o pescoço nem inclines a cabeça para trás para o queixo passar.'],
  },
  pullup: {
    name: 'Pull-ups', kind: 'bodyweight', tier: 'secondary', group: 'costas', at: 'se', pt: 'elevações barra', hard: ['cotovelo'], add: { mode: 'reps', sets: 3, min: 5, max: 10 },
    cues: [
      'Pegada por cima (palmas para a frente), um pouco mais aberta que os ombros, polegar à volta da barra.',
      'Começa pendurado com os braços totalmente esticados. Antes de puxar, puxa os ombros para baixo e para trás, sem dobrar os braços.',
      'Puxa os cotovelos para baixo, em direção às costelas, até o queixo passar a barra. Peito para a frente, olhar para a barra.',
      'Cotovelos: nas pull-ups normais não precisam de apontar para trás. Descem junto ao corpo, a apontar para o chão e um pouco para fora, e acabam ao lado das costelas. O que não pode acontecer é ficarem abertos para os lados à altura dos ombros, como asas. Cotovelos para trás é nas explosive pull-ups, nas chest-to-bar e no muscle-up (no fim da subida) e nos dips (no fundo).',
      'Pernas juntas e corpo firme, ligeiramente "côncavo" (abdominais apertados): nada de pontapés nem balanço.',
      'Desce controlado até aos braços totalmente esticados. Só conta a rep se o queixo passar a barra e voltares a esticar os braços.',
      'Olha em frente e leva o peito à barra: não estiques o pescoço nem inclines a cabeça para trás para o queixo passar.',
    ],
  },
  c2b: {
    name: 'Chest-to-bar pull-ups', kind: 'bodyweight', tier: 'skill', group: 'costas', at: 'e', pt: 'elevações peito à barra', hard: ['cotovelo'],
    note: 'o peito toca na barra',
    cues: ['Puxa os cotovelos para baixo e para trás, até junto às costelas.', 'O peito (não o queixo) tem de tocar na barra.', 'Cada rep explosiva e a puxar sem parar até o peito tocar; para quando deixar de tocar.', 'Pernas sempre juntas e um pouco à frente: corpo direito e ligeiramente inclinado para trás, nunca na vertical. A inclinação aumenta ao subir.', 'Olha em frente e leva o peito à barra: não estiques o pescoço nem inclines a cabeça para trás para o queixo passar.'],
  },
  explosive_pull: {
    name: 'Explosive pull-ups', kind: 'bodyweight', tier: 'skill', group: 'costas', at: 'e', pt: 'elevações explosivas', hard: ['cotovelo'], add: { mode: 'reps', sets: 3, min: 3, max: 3 },
    note: 'o mais alto possível, peito à barra, com meia pegada falsa',
    cues: [
      'Arranque com os braços quase esticados: não dobres logo os cotovelos. Primeiro empurra a barra para a frente e para baixo com as dorsais, como nos straight-arm pulldowns, até sentires o corpo a ir para trás. Só depois dobras os braços.',
      'Ombros e puxão num só estalo: as omoplatas descem e o puxão começa no mesmo instante, sem pausa entre os dois. É no início que se ganha a velocidade.',
      'Segundo puxão: quando a barra passa pelos olhos, muda de direção. Deixa de puxar para baixo e traz a barra ao corpo, como numa remada, com os cotovelos a passar da frente para trás das costelas. É aqui que a rep costuma morrer: acelera outra vez.',
      'No topo, ancas para a barra: não te sentes no ar. Glúteos apertados e corpo numa linha, do peito aos pés.',
      'Teste da explosão: no topo, as mãos devem ficar leves por um instante. Se ainda estás a fazer força para subir, foi uma rep de força e não de explosão.',
      'Cada rep como se fosse a primeira: larga a barra 10 a 15 s entre reps, seca as mãos e monta-te outra vez. Se mesmo assim uma sair mais baixa, acaba a série.',
      'Mede a altura: usa a t-shirt como régua (gola, meio do peito, fundo do peito) e escreve nas notas onde tocou a melhor rep. Se não passas da gola, põe uma banda leve nos dois pés e mantém o alvo.',
      'Filma de lado, em câmara lenta, e vê duas coisas no topo: os cotovelos passaram para trás das costas? A barra toca no corpo ou fica à frente da cara?',
      'Se o pulso ou o cotovelo doerem, volta à pegada normal nesse dia.',
    ],
  },
  waist_pull: {
    name: 'High pull-ups (bar to waist)', kind: 'bodyweight', tier: 'skill', group: 'costas', at: 'e', pt: 'elevações altas cintura', hard: ['cotovelo'], add: { mode: 'reps', sets: 3, min: 2, max: 3 },
    note: 'a barra chega à zona do umbigo',
    cues: ['Pequeno balanço controlado (kip) é permitido.', 'Puxa a barra em direção às ancas, inclinando o tronco para trás.', 'É esta altura que cria espaço para passares por cima da barra.', 'Pernas sempre juntas.'],
  },
  sbd: {
    name: 'Straight bar dips', kind: 'bodyweight', tier: 'secondary', group: 'tríceps', at: 'e', pt: 'fundos barra reta', hard: ['ombro'],
    note: 'fundos em cima da barra reta, só com o peso do corpo',
    cues: [
      'Mãos por cima da barra, à largura dos ombros ou um pouco mais.',
      'Ombros para baixo, longe das orelhas, a série toda.',
      'Cotovelos presos: junto ao corpo ou, no máximo, a 45°. Nunca abertos para os lados.',
      'Cabeça alinhada com o corpo, a olhar um pouco à frente.',
      'Abdominais e glúteos apertados, com a bacia encaixada (retroversão: o cóccix aponta para baixo e a lombar não arqueia).',
      'Pernas esticadas e juntas, ligeiramente à frente do corpo, para não perderes o equilíbrio.',
      'Ao descer, dobra os braços junto ao corpo e inclina o tronco para a frente, mas com o corpo perto da barra: a barra roça na barriga e depois no peito, e as ancas não fogem para trás. Ajuda no muscle-up, porque depois da passagem o dip começa com o peito colado à barra.',
      'Desce o mais que conseguires sem dor: a barra deve tocar na parte de baixo do peito. Depois sobe até os braços ficarem esticados.',
      'Se conseguires, faz uma pausa de 1 s em baixo e outra em cima.',
      'Inspira a descer (fase excêntrica) e expira a subir (fase concêntrica).',
      'Sair da barra: não desças pela passagem, porque isso é uma muscle-up negative e carrega os cotovelos. Em cima, com os braços esticados, leva as ancas para trás, empurra a barra e larga com as duas mãos. Cais de pé, virado para a barra, com os joelhos dobrados.',
      'Usa uma barra baixa, em que os pés fiquem a cerca de meio metro do chão quando estás em cima. Numa barra alta não saltes: põe um pé na escada do lado e desce por ela.',
      'É a parte de cima do muscle-up.',
    ],
  },
  dips: {
    name: 'Parallel bar dips', kind: 'weighted_bw', tier: 'secondary', group: 'tríceps', at: 'se', pt: 'fundos paralelas', hard: ['ombro'],
    note: 'peso extra se houver',
    cues: [
      'Em cima, braços esticados e ombros para baixo, longe das orelhas.',
      'Desce devagar, com os cotovelos para trás (não abertos para os lados) e o tronco um pouco inclinado para a frente.',
      'Desce até os ombros ficarem ao nível dos cotovelos.',
      'Sem dor no ombro: se doer, encurta a amplitude.',
      'Pernas sempre juntas.',
    ],
  },
  mu_negative: {
    name: 'Muscle-up negatives', kind: 'bodyweight', tier: 'skill', group: 'skill', at: 'e', pt: 'negativas muscle-up', hard: ['cotovelo', 'pulso'], add: { mode: 'reps', sets: 2, min: 1, max: 2 },
    note: 'começa por cima da barra e desce em 4–5 s',
    cues: ['Agarra em pegada falsa (pulso por cima da barra) antes de começares; se o pulso doer, usa a pegada normal ou a meia pegada falsa.', 'Sobe para cima da barra com um salto (ou com um apoio), não a puxar: guarda a força dos braços para as pull-ups.', 'Em cima, estabiliza 1 segundo com os braços esticados e começa logo a descer. Ficar 3 ou 4 segundos lá em cima cansa os tríceps antes da parte que interessa.', 'Transição com as costas (os dorsais, como no straight-arm pulldown): no fundo do dip fecha as axilas, cotovelos para trás junto às costelas. Ao passar para baixo da barra, puxa-a contra a barriga, como se a quisesses dobrar em direção aos pés: a barra vai roçando do peito para o esterno, sem se afastar do corpo.', 'Se a barra se afasta do corpo, os cotovelos abrem para os lados ou cais de repente, a tensão ficou só nos braços. Para aprender a sensação: numa barra baixa, com os pés no chão, passa devagar de cima para baixo dela.',
      'Desce devagar, em 4 a 5 segundos no total, a contar "mil e um, mil e dois…": cerca de 2 s até o peito chegar à barra (como num dip), 1 a 2 s na transição e o resto até aos braços esticados. Se a descida for fácil, podes descer mais devagar (até 8 s).',
      'A transição é a parte mais importante, porque é aí que o muscle-up costuma falhar: o peito passa de cima para baixo da barra com os cotovelos dobrados e junto ao corpo e o peito colado à barra. Se não a consegues travar e o corpo cai, usa as pontas dos pés no chão (numa barra baixa) para ajudar. Tira a ajuda aos poucos.',
      'Na transição é normal sentir que se vai cair: é o ponto mais fraco do movimento, porque os músculos do dip (peito e tríceps) deixam de conseguir segurar e os da pull-up (costas e bíceps) ainda não estão em posição de travar. Mantém a barra colada ao corpo e roda o tronco para trás à volta da barra, em vez de cair a direito: quanto mais longe da barra, mais pesado fica.',
      'Cotovelos junto ao corpo: no fundo do dip apontam para trás, não para os lados, e os braços roçam nas costelas, como se segurasses uma folha de papel debaixo de cada braço. Na transição continuam a roçar no corpo enquanto rodam de trás para a frente. Mãos à largura dos ombros: com a pegada mais aberta os cotovelos fogem para os lados.',
      'Para aprender a travar: negativas com 2 pausas, 2 s com o peito na barra por cima (fundo do dip) e 2 s com o peito na barra por baixo (topo da pull-up). Na primeira pausa, confirma que os cotovelos apontam para trás antes de passares para baixo. A transição é o caminho entre as duas, feito devagar e com a ajuda dos pés se for preciso.',
      'A pegada falsa torna a transição mais fácil de controlar, porque o pulso já está por cima da barra e não tem de rodar. Usa-a quando o pulso deixar.',
'No fim, trava até aos braços esticados. Não caias: o esticão faz mal aos cotovelos e aos ombros.', 'Sente onde os pulsos rodam por cima da barra.', 'Faz só as reps marcadas, mesmo que a descida esteja fácil: aqui o limite são os cotovelos e os pulsos, não a força. Se doerem, para.', 'RPE: escreve 10 se não conseguiste travar a descida e o corpo caiu na transição. Só as séries com RPE 9 ou menos contam como controladas para o marco.'],
  },
  mu_band: {
    name: 'Banded muscle-ups', kind: 'band', tier: 'skill', group: 'skill', at: 'e', pt: 'muscle-up com elástico banda', hard: ['cotovelo', 'pulso'], add: { mode: 'reps', sets: 3, min: 1, max: 3 },
    note: 'pegada normal, sem false grip; elástico na barra e os dois pés dentro dele',
    demo: { yt: 'YCUTqbI9sC4', start: 212, end: 240, credit: 'Level Up With Lydia, «Muscle-Up Guide | Complete TECHNIQUE BREAKDOWN with bands»' },
    cues: [
      'Pegada normal, sem false grip: mãos por cima da barra, nós dos dedos para cima, polegar à volta da barra e pulso direito. Na passagem, a mão roda por cima da barra até a palma ficar em cima, para o dip.',
      'Mãos secas: magnésio líquido antes de começares e outra vez entre séries.',
      'Elástico à volta da barra e os dois pés dentro dele, juntos (com um pé só, o corpo roda). Os pés ficam no elástico até ao fim, também na passagem e no dip.',
      'Marca dois pontos no chão: um um pouco atrás da barra, onde começas, e outro um pouco à frente, onde as pontas dos pés devem chegar no fim do balanço.',
      'Corpo direito, com glúteos e barriga apertados e pernas juntas. Empurra a barra para baixo e sai do chão com um pequeno salto, em hollow (pontas dos pés esticadas).',
      'À frente, fica o mais comprido possível, como se carregasses num botão com as pontas dos pés: braços, cabeça, barriga e pernas em linha com o elástico, com a cabeça entre os braços e não atrás deles.',
      'Logo a seguir, de braços esticados, empurra a barra para baixo e para longe, como nos hollow pulls, e quase ao mesmo tempo puxa-a para a cabeça, com os antebraços a ir para a frente.',
      'No ponto mais alto, puxa-te com força como numa remada e atira a cabeça e o peito por cima da barra, como uma cabeçada. Roda os cotovelos por cima das mãos, com a barra encostada ao peito, e estica os braços. Desce com controlo e filma de lado.',
    ],
  },
  australian_pull: {
    name: 'Australian pull-ups explosivas', kind: 'bodyweight', tier: 'secondary', group: 'costas', at: 'e', pt: 'remada invertida barra baixa', hard: ['cotovelo', 'pulso'], add: { mode: 'reps', sets: 3, min: 7, max: 7 },
    note: 'barra baixa, corpo por baixo dela, calcanhares no chão, pegada falsa se o pulso deixar',
    cues: [
      'Numa barra baixa (à altura da cintura ou do peito), põe-te por baixo dela e agarra com as mãos à largura dos ombros. Calcanhares no chão e corpo direito como uma prancha, das orelhas aos calcanhares.',
      'Pegada falsa (pulso por cima da barra), se o pulso não doeu no false grip hang do início do treino. Com os pés no chão a barra só leva parte do peso, por isso é a forma mais fácil de treinar a pegada falsa a mexer. Se o pulso doer, usa a meia pegada falsa (mão rodada por cima da barra, sem dobrar o pulso todo) ou a pegada normal.',
      'Cada série começa com 2 reps normais e controladas, para acertar a forma (corpo direito, cotovelos até às costelas, peito à barra). Logo a seguir, sem parar, 5 reps explosivas.',
      'Nas explosivas, sobe o mais depressa que conseguires: cotovelos para baixo e para trás até às costelas, e o peito (a parte de baixo) toca na barra.',
      'Axilas quase fechadas: os braços fazem um ângulo pequeno com o tronco (cerca de um palmo entre o braço e as costelas), nunca abertos em T, à altura dos ombros. No topo os cotovelos ficam atrás do corpo, ao lado das costelas. Não é preciso colar os braços ao corpo.',
      'Puxa sem parar até o peito tocar. É o mesmo gesto que falta nas explosive pull-ups, mas com menos peso, para o aprenderes rápido.',
      'Desce controlado, em cerca de 1 s, até aos braços esticados.',
      'A anca não desce nem sobe: corpo sempre direito e pernas juntas.',
      'Se uma rep explosiva sair lenta, se o peito não tocar ou se a pegada falsa escorregar para os dedos, a série acabou. Se as 5 explosivas saírem fáceis, põe os pés mais à frente (corpo mais deitado).',
    ],
  },
  mu_low_bar: {
    name: 'Low bar transitions', kind: 'bodyweight', tier: 'skill', group: 'skill', at: 'e', pt: 'transição barra baixa', hard: ['pulso'], add: { mode: 'reps', sets: 3, min: 5, max: 5 },
    note: 'barra à altura do peito, pés no chão',
    cues: ['Pegada falsa: pulso por cima da barra.', 'Usa as pernas para ajudar e foca-te só na rotação dos pulsos e cotovelos por cima da barra.'],
  },
  false_grip_hang: {
    name: 'False grip hang', kind: 'hold', tier: 'skill', group: 'pegada', at: 'e', pt: 'pegada falsa pendurado', hard: ['cotovelo', 'pulso'],
    note: 'pendurado em pegada falsa: pulso por cima da barra',
    cues: [
      'Põe a base da palma (a parte junto ao pulso) em cima da barra, com o pulso dobrado e os nós dos dedos virados para a frente.',
      'Polegar à volta da barra, por baixo, do lado oposto aos outros dedos: fecha a mão e a barra não foge. O pulso fica por cima da barra na mesma, porque quem apoia em cima é a base da palma.',
      'Agarra com força e pendura-te com os braços esticados e os ombros puxados um pouco para baixo.',
      'Quem agarra são o mindinho, o anelar e o médio, com um espaço entre a palma e a barra. Se escorregar, seca as mãos e a barra e usa magnésio.',
      'Se a pegada escorregar para os dedos, não é pegada falsa: para e volta a agarrar.',
      'Se ainda não consegues manter a pegada pendurado, começa numa barra baixa com os pés no chão (só parte do peso) ou usa a meia pegada falsa: mão rodada por cima da barra, sem dobrar o pulso todo.',
      'Começa com séries curtas. Se o pulso doer (ou a dor do bench press voltar), para por hoje.',
    ],
  },
  false_grip_incline: {
    name: 'False grip incline hold', kind: 'hold', tier: 'skill', group: 'pegada', at: 'se', pt: 'pegada falsa barra baixa', hard: ['pulso'],
    note: 'pegada falsa numa barra baixa, com os pés no chão',
    cues: [
      'Numa barra à altura da anca, com os pés no chão e o corpo inclinado para trás, braços esticados.',
      'Começa com a mão fechada e o pulso por cima da barra, dobrado para baixo. Quando isso ficar fácil, agarra a barra a toda a volta.',
      'A pegar a toda a volta: quem agarra são o mindinho, o anelar e o médio. Fica um espaço entre a palma e a barra, e o pulso dobrado ao máximo.',
      'Polegar à volta da barra, por baixo, do lado oposto aos outros dedos: fecha a mão e a barra não foge. O pulso fica por cima da barra na mesma, porque quem apoia em cima é a base da palma.',
      'Cotovelos esticados e ombros para baixo. Quanto mais grossa a barra, mais fácil.',
      'Desconforto no pulso é normal; dor aguda ou dor que fica depois da série, não.',
    ],
  },
  hollow_pull: {
    name: 'Straight-arm hollow pulls', kind: 'bodyweight', tier: 'skill', group: 'costas', at: 'e', pt: 'braços esticados elástico', hard: ['cotovelo'],
    note: 'braços sempre esticados, de arco a hollow',
    demo: { yt: 'Xm4xjGx4CBQ', start: 183, end: 186, credit: 'Simnett Nutrition, «The #1 muscle up tip that nobody talks about»' },
    cues: [
      'Pendurado, com os braços esticados do princípio ao fim: os cotovelos não dobram.',
      'Empurra a barra para baixo, em direção às ancas, como quem fecha com força a mala de um carro. O corpo vai para trás e acaba em hollow: barriga contraída, pernas juntas e à frente.',
      'Pausa de 1 s em cima e desce controlado.',
      'Para já, com elástico e sem balanço. Quando 3×8 saírem fáceis, junta um pequeno balanço (o corpo vai à frente em arco e volta para trás em hollow); depois tira o elástico.',
      'Se algum cotovelo doer, para por hoje.',
    ],
  },
  straight_arm_pulldown: {
    name: 'Straight-arm pulldown', kind: 'machine', tier: 'accessory', group: 'costas', at: 's', pt: 'puxada braços esticados polia',
    note: 'o movimento do hollow pull, na polia',
    cues: [
      'Polia alta, com a barra ou a corda. Braços esticados, só com os cotovelos um pouco dobrados, do princípio ao fim.',
      'Leva a barra até às coxas com as dorsais, como se empurrasses a barra das pull-ups para baixo, até às ancas.',
      'Ombros para baixo e corpo parado: não balances.',
      'Sobe devagar até os braços ficarem acima da cabeça.',
    ],
  },
  inverted_situp: {
    name: 'Inverted sit-ups', kind: 'bodyweight', tier: 'accessory', group: 'abdominais', at: 'e', pt: 'abdominais de cabeça para baixo', add: { mode: 'reps', sets: 3, min: 8, max: 12 },
    note: 'pendurado de cabeça para baixo, com os pés presos entre as barras empilhadas',
    cues: [
      'Prende bem os pés entre as duas barras: peito do pé por baixo da barra de cima e barriga da perna apoiada na de baixo. Testa o encaixe com as mãos ainda na barra antes de te largares.',
      'Confirma que, com o corpo esticado, a cabeça fica bem longe do chão.',
      'Em baixo, corpo todo esticado. Sobe a enrolar a coluna, queixo ao peito, até tocares nos pés ou nas canelas, e deita o ar fora ao subir.',
      'Desce devagar, em 2 s, até esticares o corpo todo outra vez, sem balançar.',
      'Para sair, agarra a barra com as mãos antes de soltares os pés. Se ficares tonto, para.',
    ],
  },
  hanging_leg_raise: {
    name: 'Hanging leg raises', kind: 'bodyweight', tier: 'accessory', group: 'abdominais', at: 'se', pt: 'elevação de pernas pendurado', alts: ['toes_to_bar', 'inverted_situp'],
    note: 'pendurado, pernas esticadas até 90°, a formar um L',
    cues: [
      'Pendura-te com os braços esticados e os ombros "ligados": puxa-os um pouco para baixo, sem dobrar os braços.',
      'Sobe as pernas juntas e esticadas até à altura da anca (90°), pausa 1 s e desce em 2 s, a contar "mil e um, mil e dois". Não deixes cair as pernas: é isso que faz o corpo balançar.',
      'Sem balançar: se o corpo começar a balançar, para um segundo entre reps.',
      'Deita o ar fora ao subir. Se ainda não chegas aos 90° com as pernas esticadas, dobra os joelhos e leva-os ao peito, a enrolar a bacia. Quando fizeres 3 séries de 12 assim, devagar, passa para as pernas esticadas.',
    ],
  },
  toes_to_bar: {
    name: 'Toes-to-bar', kind: 'bodyweight', tier: 'accessory', group: 'abdominais', at: 'e', pt: 'pés à barra', alts: ['hanging_leg_raise'],
    note: 'pendurado, levar os pés até à barra',
    cues: [
      'Começa pendurado com os ombros "ligados" e o corpo parado.',
      'Ao subir as pernas, empurra a barra para baixo com os braços esticados: ajuda a chegar lá acima.',
      'Toca na barra com os pés, com as pernas o mais esticadas possível, e desce controlado.',
      'Se ainda não chegas, faz knees-to-elbows (joelhos aos cotovelos) e vai esticando as pernas.',
      'É o mesmo controlo do corpo que segura o balanço do muscle-up.',
    ],
  },
  dead_hang: {
    name: 'Dead hang', kind: 'hold', tier: 'accessory', group: 'pegada', at: 'se', pt: 'pendurado na barra',
    note: 'pendurado na barra, braços esticados, ombros para baixo',
    cues: ['Pendura-te com os braços totalmente esticados e puxa os ombros para baixo, afastados das orelhas, sem dobrar os braços. É a posição de partida das pull-ups: assim treinas sempre essa posição.', 'Mantém os ombros em baixo o tempo todo. Se subirem para as orelhas, puxa-os outra vez para baixo.', 'Pernas juntas e corpo quieto. Respira devagar.', 'Com os ombros em baixo custa mais do que pendurado solto: se não aguentares o tempo todo, regista os segundos que fizeste.'],
  },
  muscle_up: {
    name: 'Muscle-up', kind: 'bodyweight', tier: 'skill', group: 'skill', at: 'e', pt: 'muscle-up', hard: ['cotovelo', 'pulso'], add: { mode: 'reps', sets: 3, min: 1, max: 1 },
    // 14/12: dicas do vídeo do Sam Nijland (pedido do Pedro), para quando chegar o muscle-up sem elástico
    demo: { yt: 'w-ZT18bu25w', start: 328, end: 368, credit: 'Sam Nijland, «The FASTEST Way to Learn The Muscle up» (resumo dos passos)' },
    cues: [
      'Pegada: meia pegada falsa e mãos mais juntas que nos pull-ups (à largura dos ombros ou um pouco menos). Com a mão mais por cima da barra, o pulso faz menos caminho na passagem; com as mãos juntas, os cotovelos ficam perto do corpo e a passagem sai mais fácil. Aquece os pulsos antes; se doerem, para por hoje.',
      'Balanço (swing): parte do dead hang e levanta as pernas esticadas para começares a balançar. Braços totalmente esticados e braços e costas soltos: o balanço vem das pernas. Para ganhar balanço logo, podes entrar na barra com um pequeno salto.',
      'Timing: no ponto mais atrás do balanço, levanta as pernas de forma explosiva, como se quisesses pisar o chão à tua frente com os dois pés (para a frente, não para baixo), e estica o corpo em hollow (barriga apertada, corpo ligeiramente côncavo).',
      'Depois disso não voltes a balançar para trás: mantém as pernas à frente e aperta bem a barriga e os músculos da frente da anca.',
      'O puxão é na diagonal, não na vertical: puxa a barra para a barriga com o corpo direito e a barriga apertada, e levanta as pernas ao mesmo tempo que puxas. É isto que dá a altura.',
      'Passagem: mergulha com a cabeça e o peito por cima da barra. Não passas através da barra, passas à volta dela.',
      'Olha para a barra o tempo todo, do balanço até ao dip (dica do Pedro, 15/12).',
      'Na passagem, as pernas ficam à frente do corpo e fazem de contrapeso. Se forem para trás, o corpo é atirado para longe da barra e não consegues passar.',
      'Dica do parque (15/12): no início do balanço, estica bem o peito para a frente; no regresso, puxa a levar os joelhos ao peito. Mantém os joelhos à frente até os cotovelos passarem por cima das mãos: nesse dia as pernas caíram antes e ficaste com o peito por cima da barra e os cotovelos ainda atrás.',
      'Acaba com um dip até aos braços esticados e passa os dois cotovelos ao mesmo tempo (não um de cada vez). Com a prática precisas de menos balanço e menos pernas.',
    ],
  },
  row: {
    name: 'Seated cable row', kind: 'machine', tier: 'accessory', group: 'costas', at: 's', pt: 'remada polia sentado',
    alts: ['row_db', 'row_chest'],
    cues: ['Peito para fora, puxa os cotovelos para trás.', 'Pausa curta com as omoplatas juntas.'],
  },
  row_db: { name: 'One-arm dumbbell row', kind: 'dumbbell', tier: 'accessory', group: 'costas', at: 's', pt: 'remada halter um braço serrote', alts: ['row', 'row_chest'], cues: ['Mão e joelho do lado livre no centro do banco: a mão debaixo do ombro e o joelho debaixo da anca.', 'O pé do lado do haltere, no chão, vai para onde te sentires mais equilibrado: mais para o lado, afastado do banco, sem medo de o abrir. Costumas levá-lo demasiado para trás; puxa-o mais para a frente, perto da linha do joelho que está no banco.', 'Costas direitas, quase paralelas ao chão.', 'Puxa o cotovelo em direção à anca.'] },
  row_chest: { name: 'Chest-supported row', kind: 'machine', tier: 'accessory', group: 'costas', at: 's', pt: 'remada máquina apoio no peito', alts: ['row', 'row_db'], cues: ['No Supera é a máquina de remada com apoio para o peito, que fazes um braço de cada vez. As reps contam por braço.', 'Peito encostado ao apoio; não balances.'] },
  pulldown: { name: 'Lat pulldown', kind: 'machine', tier: 'accessory', group: 'costas', at: 's', pt: 'puxada máquina costas', alts: ['pullup', 'row'], cues: ['Puxa a barra até ao peito, cotovelos para baixo.', 'Controla a subida.'] },
  face_pull: {
    name: 'Face pulls', kind: 'machine', tier: 'accessory', group: 'ombros', at: 's', pt: 'puxada à cara corda', why: 'Ombros: a parte de trás, para equilibrar o bench press.', note: 'corda puxada à altura dos olhos', alts: ['rear_delt'],
    cues: [
      'Polia à altura dos olhos ou um pouco acima. Puxa a corda em direção aos olhos.',
      'Agarra a corda com os polegares virados para ti logo desde o início.',
      'Cotovelos altos, à altura dos ombros ou acima.',
      'Pulsos direitos, na linha do antebraço, do início ao fim: puxa com os cotovelos (para trás e para fora) e as mãos só acompanham. Se os pulsos dobrarem para trás no fim, estás a puxar com as mãos. Se mesmo assim doerem, baixa um pouco o peso.',
      'No fim, os polegares apontam para trás e as mãos ficam ao lado das orelhas (como a pose de mostrar os bíceps). Pausa de 1 segundo.',
      'Se a corda for curta e as mãos não se conseguirem afastar, prende duas cordas no mesmo mosquetão, uma para cada mão.',
      'Na volta, os cotovelos é que se mexem primeiro: junta-os ao centro, à frente da cara, e só depois estica os braços. Volta devagar.',
      'Escolhe o peso que te deixa fazer todas as reps com o tronco parado e a pausa no fim. Se precisas de dar balanço ou inclinar para trás, baixa o peso. A progressão é a de sempre: primeiro mais reps (até 20), depois mais peso.',
    ],
  },
  lateral_raise: {
    name: 'Dumbbell lateral raises', kind: 'dumbbell', tier: 'accessory', group: 'ombros', at: 's', pt: 'elevações laterais halteres', why: 'Alarga os ombros.', note: 'peso de cada halter', alts: ['lateral_cable', 'lateral_machine'],
    cues: ['É o exercício que mais alarga os ombros (trabalha a parte lateral do deltoide).', 'Peso leve, sem balançar: sobe até à altura dos ombros, cotovelos ligeiramente fletidos, e desce devagar.', 'Leva as séries quase até à falha (1 a 2 reps de reserva).'],
  },
  lateral_cable: {
    name: 'Cable lateral raises', kind: 'machine', tier: 'accessory', group: 'ombros', at: 's', pt: 'elevações laterais polia', why: 'Alarga os ombros.', note: 'polia baixa, um braço de cada vez', alts: ['lateral_raise', 'lateral_machine'],
    cues: ['Polia em baixo, cabo a passar à frente do corpo.', 'A polia mantém o músculo em tensão em todo o movimento.', 'Faz as séries de um braço e depois do outro.'],
  },
  lateral_machine: {
    name: 'Machine lateral raises', kind: 'machine', tier: 'accessory', group: 'ombros', at: 's', pt: 'elevações laterais máquina', why: 'Alarga os ombros.', note: 'há esta máquina no Supera', alts: ['lateral_raise', 'lateral_cable'],
    cues: ['Ajusta o banco para os ombros ficarem alinhados com o eixo da máquina.', 'Sobe até à altura dos ombros, sem encolher os ombros, e desce devagar.', 'É a versão principal no plano: estável e fácil de progredir. Para variar, troca para halteres (o treino C já usa halteres).'],
  },
  rear_delt: { name: 'Rear delt flyes', kind: 'machine', tier: 'accessory', group: 'ombros', at: 's', pt: 'deltoide posterior voos', why: 'Ombros: a parte de trás, para equilibrar o bench press.', alts: ['face_pull'], cues: ['Máquina ou halteres; braços quase estendidos, abre para trás.'] },
  triceps_pushdown: { name: 'Triceps pushdown', kind: 'machine', tier: 'accessory', group: 'tríceps', at: 's', pt: 'tríceps polia corda', why: 'Ajuda no bench press: tríceps.', alts: ['triceps_overhead'], cues: ['Cotovelos colados ao corpo; estende até ao fim.'] },
  triceps_overhead: { name: 'Overhead triceps extension', kind: 'machine', tier: 'accessory', group: 'tríceps', at: 's', pt: 'tríceps atrás da cabeça', hard: ['cotovelo'], alts: ['triceps_pushdown'], cues: ['Cabo ou halter; alongamento total atrás da cabeça.'] },
  curl: { name: 'Dumbbell curls', kind: 'dumbbell', tier: 'accessory', group: 'bíceps', at: 's', pt: 'bíceps rosca halteres', hard: ['cotovelo'], note: 'peso de cada halter', alts: ['hammer_curl'], cues: ['Sem balançar o tronco; desce até ao fim.'] },
  hammer_curl: { name: 'Hammer curls', kind: 'dumbbell', tier: 'accessory', group: 'bíceps', at: 's', pt: 'bíceps martelo rosca', hard: ['cotovelo'], note: 'peso de cada halter', alts: ['curl'], cues: ['Palmas viradas uma para a outra.'] },
  // ---- Exercícios conhecidos que não estão no plano: servem para juntar a meio de um treino ----
  chinup: {
    name: 'Chin-ups', kind: 'bodyweight', tier: 'secondary', group: 'costas', at: 'se', pt: 'elevações supinadas bíceps', hard: ['cotovelo'], add: { mode: 'reps', sets: 3, min: 5, max: 10 },
    note: 'palmas viradas para ti',
    cues: ['Palmas viradas para ti, mãos à largura dos ombros.', 'Começa com os braços esticados e puxa os ombros para baixo antes de dobrar os braços.', 'Sobe até o queixo passar a barra e desce em 2 segundos até esticares os braços.', 'Puxa mais pelo bíceps do que as pull-ups. Se o cotovelo doer, deixa para outro dia.'],
  },
  scap_pull: {
    name: 'Scapular pull-ups', kind: 'bodyweight', tier: 'accessory', group: 'skill', at: 'se', pt: 'elevações de omoplatas ombros', why: 'Ajuda no muscle-up: os dois ombros a descer por igual.', add: { mode: 'reps', sets: 3, min: 8, max: 12 },
    note: 'braços sempre esticados, só mexem os ombros',
    cues: ['Pendurado na barra, com os braços esticados do princípio ao fim.', 'Só mexem os ombros: puxa-os para baixo, longe das orelhas, e o corpo sobe uns centímetros.', 'Pausa de 1 s em cima e desce devagar.', 'Os dois ombros descem ao mesmo tempo e o mesmo caminho.'],
  },
  pushup: {
    name: 'Push-ups', kind: 'bodyweight', tier: 'secondary', group: 'peito', at: 'se', pt: 'flexões', hard: ['pulso'], add: { mode: 'reps', sets: 3, min: 10, max: 20 },
    cues: ['Mãos um pouco mais abertas do que os ombros, à altura do peito.', 'Corpo em linha reta da cabeça aos calcanhares, com a barriga e os glúteos apertados.', 'Desce até o peito quase tocar no chão, com os cotovelos a cerca de 45° do corpo, e sobe até esticares os braços.', 'Se o pulso incomodar, agarra duas barras baixas ou dois halteres no chão: o pulso fica direito.', 'Para ficar mais difícil, põe os pés num banco.'],
  },
  pike_pushup: {
    name: 'Pike push-ups', kind: 'bodyweight', tier: 'secondary', group: 'ombros', at: 'se', pt: 'flexões ombros', hard: ['pulso', 'ombro'], add: { mode: 'reps', sets: 3, min: 6, max: 12 },
    note: 'ancas altas, corpo em V invertido',
    cues: ['Ancas bem altas, corpo em V invertido, braços e costas em linha.', 'Baixa a cabeça para um ponto um pouco à frente das mãos e empurra de volta.', 'Cotovelos a apontar para trás, não para os lados.', 'É o shoulder press sem pesos. Com os pés num banco fica mais difícil.'],
  },
  dip_support: {
    name: 'Parallel bar support hold', kind: 'hold', tier: 'accessory', group: 'tríceps', at: 'se', pt: 'apoio nas paralelas', why: 'Ajuda no muscle-up: firmeza em cima da barra.', add: { mode: 'hold', sets: 3, seconds: 20, note: 'Braços esticados e ombros longe das orelhas. Regista os segundos que aguentaste.' },
    note: 'em cima das paralelas, braços esticados',
    cues: ['Em cima das barras paralelas, com os braços esticados.', 'Empurra as barras para baixo: ombros longe das orelhas e peito aberto.', 'Pernas juntas e corpo firme, sem balançar.', 'Dá estabilidade para os dips e para o topo do muscle-up.'],
  },
  l_sit: {
    name: 'L-sit', kind: 'hold', tier: 'accessory', group: 'abdominais', at: 'se', pt: 'paralelas pernas esticadas', add: { mode: 'hold', sets: 3, seconds: 10, note: 'Nas barras paralelas. Regista os segundos que aguentaste.' },
    note: 'nas paralelas, pernas à altura da anca',
    cues: ['Nas barras paralelas, braços esticados e ombros longe das orelhas.', 'Levanta as pernas juntas e esticadas até ficarem à altura da anca.', 'Se não aguentas com as pernas esticadas, dobra os joelhos e vai esticando uma perna de cada vez.', 'Continua a respirar. Quando as pernas descerem, a série acabou.'],
  },
  knee_raise: {
    name: 'Hanging knee raises', kind: 'bodyweight', tier: 'accessory', group: 'abdominais', at: 'se', pt: 'joelhos ao peito pendurado', add: { mode: 'reps', sets: 3, min: 10, max: 15 },
    cues: ['Pendurado, com os ombros puxados um pouco para baixo.', 'Leva os joelhos ao peito, a enrolar a bacia para cima, e pausa 1 s.', 'Desce devagar, sem balançar.', 'É a versão mais fácil dos hanging leg raises.'],
  },
  hollow_hold: {
    name: 'Hollow body hold', kind: 'hold', tier: 'accessory', group: 'abdominais', at: 'se', pt: 'prancha côncava chão', why: 'Ajuda no muscle-up: é a posição do corpo no balanço.', add: { mode: 'hold', sets: 3, seconds: 20, note: 'No chão, com a lombar sempre colada. Regista os segundos que aguentaste.' },
    note: 'deitado, lombar colada ao chão',
    cues: ['Deitado de costas, com a zona lombar colada ao chão o tempo todo.', 'Braços esticados atrás da cabeça e pernas juntas e esticadas, tudo uns centímetros acima do chão.', 'Se a lombar descolar, sobe um pouco as pernas.', 'É a posição do corpo no balanço do muscle-up.'],
  },
  plank: {
    name: 'Plank', kind: 'hold', tier: 'accessory', group: 'abdominais', at: 'se', pt: 'prancha', add: { mode: 'hold', sets: 3, seconds: 45, note: 'Corpo em linha reta. Regista os segundos que aguentaste.' },
    cues: ['Antebraços no chão, cotovelos por baixo dos ombros.', 'Corpo em linha reta, com a barriga e os glúteos apertados: a anca não sobe nem cai.', 'Continua a respirar. Quando a anca cair, a série acabou.'],
  },
  chest_press: { name: 'Machine chest press', kind: 'machine', tier: 'accessory', group: 'peito', at: 's', pt: 'máquina de peito press', cues: ['Ajusta o banco para as pegas ficarem à altura do meio do peito.', 'Omoplatas juntas e encostadas ao banco. Empurra até esticares os braços, sem os ombros irem à frente.', 'Volta devagar até sentires o peito a esticar.'] },
  pec_deck: { name: 'Pec deck', kind: 'machine', tier: 'accessory', group: 'peito', at: 's', pt: 'máquina de aberturas peito voador', add: { mode: 'double', sets: 3, min: 10, max: 15 }, cues: ['Ajusta o banco para os braços ficarem à altura do peito.', 'Cotovelos um pouco dobrados e sempre no mesmo ângulo.', 'Junta as mãos à frente, pausa 1 s e abre devagar.'] },
  cable_fly: { name: 'Cable flyes', kind: 'machine', tier: 'accessory', group: 'peito', at: 's', pt: 'aberturas polia cruzado', add: { mode: 'double', sets: 3, min: 10, max: 15 }, cues: ['Um pé à frente, para ficares estável.', 'Cotovelos um pouco dobrados: o movimento é só nos ombros, como um abraço.', 'Abre devagar até sentires o peito a esticar, sem as mãos passarem para trás dos ombros.'] },
  ohp_bar: { name: 'Overhead press', kind: 'barbell', tier: 'secondary', group: 'ombros', at: 's', pt: 'press militar barra ombros', hard: ['pulso', 'ombro'], add: { mode: 'double', sets: 3, min: 5, max: 8 }, cues: ['Barra à altura das clavículas, mãos um pouco mais abertas do que os ombros.', 'Barriga e glúteos apertados, sem arquear a lombar.', 'Empurra a barra a direito, rente à cara, até ficar por cima da cabeça.', 'Pulsos direitos, com a barra por cima do antebraço.'] },
  ohp_machine: { name: 'Machine shoulder press', kind: 'machine', tier: 'accessory', group: 'ombros', at: 's', pt: 'máquina de ombros press', hard: ['ombro'], cues: ['Ajusta o banco para as pegas ficarem à altura dos ombros.', 'Costas encostadas ao banco. Empurra até quase esticares os braços e desce devagar.'] },
  shrug: { name: 'Dumbbell shrugs', kind: 'dumbbell', tier: 'accessory', group: 'ombros', at: 's', pt: 'encolhimentos trapézio halteres', note: 'peso de cada halter', add: { mode: 'double', sets: 3, min: 10, max: 15 }, cues: ['Halteres ao lado do corpo, braços esticados.', 'Sobe os ombros em direção às orelhas, pausa 1 s e desce devagar. Não rodes os ombros.'] },
  cable_curl: { name: 'Cable curls', kind: 'machine', tier: 'accessory', group: 'bíceps', at: 's', pt: 'bíceps polia rosca', hard: ['cotovelo'], add: { mode: 'double', sets: 3, min: 10, max: 15 }, cues: ['Polia em baixo, cotovelos junto ao corpo e parados.', 'Sobe sem balançar o tronco e desce devagar até esticares os braços.'] },
  preacher_curl: { name: 'Preacher curls', kind: 'machine', tier: 'accessory', group: 'bíceps', at: 's', pt: 'bíceps banco scott máquina', hard: ['cotovelo'], cues: ['Braços bem apoiados no banco, da axila ao cotovelo.', 'Desce devagar e não deixes cair no fim.'] },
  cable_crunch: { name: 'Cable crunches', kind: 'machine', tier: 'accessory', group: 'abdominais', at: 's', pt: 'abdominais polia corda', add: { mode: 'double', sets: 3, min: 10, max: 15 }, cues: ['De joelhos, corda atrás da cabeça e ancas paradas.', 'Enrola a coluna a levar os cotovelos às coxas. Não é dobrar pela anca.', 'Volta devagar até sentires os abdominais a esticar.'] },
  back_ext: { name: 'Back extensions', kind: 'bodyweight', tier: 'accessory', group: 'costas', at: 's', pt: 'lombar hiperextensões', add: { mode: 'reps', sets: 3, min: 10, max: 15 }, cues: ['Apoio logo abaixo da anca, para o tronco poder dobrar.', 'Sobe até o corpo ficar em linha reta, sem arquear para trás.', 'Desce devagar, com as costas direitas.'] },
  lunge: { name: 'Walking lunges', kind: 'bodyweight', tier: 'accessory', group: 'pernas', at: 'se', pt: 'avanços passadas', note: 'reps de cada perna', add: { mode: 'reps', sets: 3, min: 8, max: 15 }, cues: ['Passo grande em frente e desce até o joelho de trás quase tocar no chão.', 'Tronco direito e joelho da frente na direção do pé.', 'Empurra com o pé da frente e segue com a outra perna.'] },
  squat: { name: 'Squat', kind: 'barbell', tier: 'secondary', group: 'pernas', at: 's', pt: 'agachamento barra', add: { mode: 'double', sets: 3, min: 5, max: 8 }, cues: ['Barra apoiada nos trapézios, pés à largura dos ombros.', 'Desce com o peito para cima e os joelhos na direção dos pés, até a coxa ficar paralela ao chão.', 'Sobe a empurrar o chão com o pé todo. Usa as barras de segurança.'] },
  rdl: { name: 'Romanian deadlift', kind: 'barbell', tier: 'secondary', group: 'pernas', at: 's', pt: 'peso morto romeno', add: { mode: 'double', sets: 3, min: 6, max: 10 }, cues: ['Barra junto às pernas, joelhos só um pouco dobrados.', 'Leva a anca para trás com as costas direitas, até sentires a parte de trás das coxas a esticar.', 'Sobe a empurrar a anca para a frente.'] },
  leg_press: { name: 'Leg press', kind: 'machine', tier: 'accessory', group: 'pernas', at: 's', pt: 'prensa pernas', cues: ['Pés à largura dos ombros, a meio da plataforma.', 'Desce até os joelhos fazerem 90°, sem a lombar descolar do banco.', 'Empurra com o pé todo e não trances os joelhos em cima.'] },
  leg_curl: { name: 'Leg curl', kind: 'machine', tier: 'accessory', group: 'pernas', at: 's', pt: 'isquiotibiais máquina', add: { mode: 'double', sets: 3, min: 10, max: 15 }, cues: ['Ajusta a máquina para o joelho ficar alinhado com o eixo.', 'Dobra até ao fim e volta em 2 a 3 segundos.'] },
  leg_ext: { name: 'Leg extension', kind: 'machine', tier: 'accessory', group: 'pernas', at: 's', pt: 'quadríceps máquina', add: { mode: 'double', sets: 3, min: 10, max: 15 }, cues: ['Ajusta a máquina para o joelho ficar alinhado com o eixo.', 'Estica as pernas, pausa 1 s em cima e desce devagar.'] },
  calf_raise: { name: 'Calf raises', kind: 'machine', tier: 'accessory', group: 'pernas', at: 's', pt: 'gémeos', add: { mode: 'double', sets: 3, min: 10, max: 20 }, cues: ['Pontas dos pés no degrau da máquina.', 'Sobe o mais alto que conseguires, pausa 1 s e desce até o calcanhar ficar abaixo do degrau.'] },
};

export const BAND_LEVELS = ['forte', 'média', 'leve'];

// Programa. mode: top_backoff | double | reps | skill
// place: supera (supino e máquinas) | estadio (barras: muscle-up, elevações, dips)
export const DAYS = {
  A: {
    label: 'Supera A', title: 'Pesado', place: 'supera',
    blurb: 'Série pesada de bench press, costas e ombros.',
    slots: [
      { id: 'A_bench', ex: 'bench', mode: 'top_backoff', topReps: 3, topRPE: 8, backSets: 3, backReps: 5, backRPE: 7 },
      { id: 'A_row', ex: 'row', mode: 'double', sets: 4, min: 6, max: 10 },
      { id: 'A_pulldown', ex: 'pulldown', mode: 'double', sets: 3, min: 8, max: 12 },
      { id: 'A_lat', ex: 'lateral_machine', mode: 'double', sets: 3, min: 12, max: 20 },
      { id: 'A_face', ex: 'face_pull', mode: 'double', sets: 3, min: 12, max: 20 },
      { id: 'A_sapd', ex: 'straight_arm_pulldown', mode: 'double', sets: 2, min: 10, max: 15 },
      { id: 'A_fgi', ex: 'false_grip_incline', mode: 'hold', sets: 2, seconds: 15, note: 'Na barra do Smith ou numa barra no rack, à altura da anca. Treino de pegada para o muscle-up.' },
      { id: 'A_hang', ex: 'dead_hang', mode: 'hold', sets: 1, seconds: 60 },
    ],
  },
  B: {
    label: 'Supera B', title: 'Volume', place: 'supera',
    blurb: 'Mais reps no bench press para construir músculo.',
    slots: [
      { id: 'B_bench', ex: 'bench', mode: 'double', sets: 4, min: 6, max: 8, startPct: 0.76 },
      { id: 'B_dips', ex: 'dips', mode: 'double', sets: 3, min: 6, max: 12, startAdded: 0 },
      { id: 'B_rowdb', ex: 'row_db', mode: 'double', sets: 3, min: 8, max: 12 },
      { id: 'B_lat', ex: 'lateral_machine', mode: 'double', sets: 4, min: 12, max: 20 },
      { id: 'B_tri', ex: 'triceps_pushdown', mode: 'double', sets: 3, min: 10, max: 15 },
      { id: 'B_sapd', ex: 'straight_arm_pulldown', mode: 'double', sets: 2, min: 10, max: 15 },
      { id: 'B_fgi', ex: 'false_grip_incline', mode: 'hold', sets: 2, seconds: 15, note: 'Na barra do Smith ou numa barra no rack, à altura da anca. Treino de pegada para o muscle-up.' },
      { id: 'B_hang', ex: 'dead_hang', mode: 'hold', sets: 1, seconds: 60 },
    ],
  },
  C: {
    label: 'Supera C', title: 'Força e técnica', place: 'supera',
    blurb: 'Treino extra: paused bench press para ganhar força a sair do peito.',
    slots: [
      { id: 'C_pause', ex: 'bench_paused', mode: 'double', sets: 4, min: 3, max: 5, startPct: 0.78 },
      { id: 'C_incl', ex: 'incline_db', mode: 'double', sets: 3, min: 8, max: 12 },
      { id: 'C_pulldown', ex: 'pulldown', mode: 'double', sets: 3, min: 8, max: 12 },
      { id: 'C_lat', ex: 'lateral_raise', mode: 'double', sets: 3, min: 12, max: 20 },
      { id: 'C_rear', ex: 'rear_delt', mode: 'double', sets: 3, min: 12, max: 20 },
      { id: 'C_curl', ex: 'curl', mode: 'double', sets: 3, min: 8, max: 12 },
      { id: 'C_hang', ex: 'dead_hang', mode: 'hold', sets: 1, seconds: 60 },
    ],
  },
  T: {
    label: 'Teste de supino', title: 'Séries de 3 até RPE 9', place: 'supera', manual: true,
    blurb: 'Para veres onde estás no supino: séries de 3 a subir de peso, decididas pelo RPE, sem passar do RPE 9. Precisas de alguém a ajudar (spotter).',
    slots: [
      { id: 'T_bench', ex: 'bench', mode: 'rm_test', reps: 3 },
      { id: 'T_lat', ex: 'lateral_machine', mode: 'double', sets: 3, min: 12, max: 20 },
      { id: 'T_rear', ex: 'rear_delt', mode: 'double', sets: 3, min: 12, max: 20 },
    ],
  },
  E1: {
    label: 'Estádio 1', title: 'Muscle-up e força', place: 'estadio',
    blurb: 'Muscle-up primeiro, depois slow eccentric pull-ups, straight bar dips e hanging leg raises. Sem pesos: vais a pé.',
    slots: [
      { id: 'E1_fgi', ex: 'false_grip_incline', mode: 'hold', sets: 2, seconds: 15, note: 'Depois de aquecer, para acordar os pulsos e a pegada antes das puxadas. O false grip pendurado fica para o fim do treino, com as mãos quentes.' },
      { id: 'E1_skill', mode: 'skill', focus: 'main' },
      { id: 'E1_pull', ex: 'pullup_slow', mode: 'reps', sets: 3, min: 5, max: 8 },
      { id: 'E1_sbd', ex: 'sbd', mode: 'reps', sets: 3, min: 6, max: 12 },
      { id: 'E1_hollow', ex: 'hollow_pull', mode: 'reps', sets: 3, min: 5, max: 8, note: 'Com o elástico e sem balanço, para aprender o movimento. Tens o vídeo de exemplo no botão ▶.' },
      { id: 'E1_legs', ex: 'hanging_leg_raise', mode: 'reps', sets: 3, min: 8, max: 12 },
      { id: 'E1_fg', ex: 'false_grip_hang', mode: 'hold', sets: 2, seconds: 10, progress: { max: 30, step: 5 }, note: 'No fim do treino, com as mãos e os pulsos quentes. Ombros para baixo, longe das orelhas.' },
      { id: 'E1_hang', ex: 'dead_hang', mode: 'hold', sets: 1, seconds: 60 },
    ],
  },
  E2: {
    label: 'Estádio 2', title: 'Muscle-up e volume', place: 'estadio',
    blurb: 'Muscle-up primeiro, depois chest-to-bar pull-ups, straight bar dips e toes-to-bar.',
    slots: [
      { id: 'E2_fgi', ex: 'false_grip_incline', mode: 'hold', sets: 2, seconds: 15, note: 'Depois de aquecer, para acordar os pulsos e a pegada antes das puxadas. O false grip pendurado fica para o fim do treino, com as mãos quentes.' },
      { id: 'E2_skill', mode: 'skill', focus: 'main' },
      { id: 'E2_c2b', ex: 'c2b', mode: 'reps', sets: 3, min: 3, max: 6 },
      { id: 'E2_sbd', ex: 'sbd', mode: 'reps', sets: 3, min: 6, max: 12 },
      { id: 'E2_hollow', ex: 'hollow_pull', mode: 'reps', sets: 3, min: 5, max: 8, note: 'Com o elástico e sem balanço, para aprender o movimento. Tens o vídeo de exemplo no botão ▶.' },
      { id: 'E2_t2b', ex: 'toes_to_bar', mode: 'reps', sets: 3, min: 5, max: 10 },
      { id: 'E2_fg', ex: 'false_grip_hang', mode: 'hold', sets: 2, seconds: 10, progress: { max: 30, step: 5 }, note: 'No fim do treino, com as mãos e os pulsos quentes. Ombros para baixo, longe das orelhas.' },
      { id: 'E2_hang', ex: 'dead_hang', mode: 'hold', sets: 1, seconds: 60 },
    ],
  },
};

export const PLACE_DAYS = { supera: ['A', 'B', 'C', 'T'], estadio: ['E1', 'E2'] };
// Treinos base de cada sítio (alternam semana a semana). O C só entra como treino extra,
// quando o A e o B dessa semana já estão feitos.
export const CORE_DAYS = { supera: ['A', 'B'], estadio: ['E1', 'E2'] };
export const EXTRA_DAYS = ['C', 'T']; // o T (teste de supino) só se escolhe à mão

// Motivos para um treino falhado (ficam guardados no histórico)
export const MISS_REASONS = [
  { value: 'trabalho', label: 'Trabalho' },
  { value: 'cansaco', label: 'Cansaço ou sono' },
  { value: 'doente', label: 'Doente' },
  { value: 'dor', label: 'Dor ou lesão' },
  { value: 'compromisso', label: 'Compromisso' },
  { value: 'tempo', label: 'Chuva ou frio' },
  { value: 'vontade', label: 'Sem vontade' },
  { value: 'outro', label: 'Outro' },
];

export const PAIN_SPOTS = [
  { value: 'pulso', label: 'Pulso' },
  { value: 'cotovelo', label: 'Cotovelo' },
  { value: 'ombro', label: 'Ombro' },
  { value: 'costas', label: 'Costas' },
  { value: 'outro', label: 'Outro' },
];

export const CONDITIONS = [
  { value: 'seco', label: 'Seco' },
  { value: 'molhado', label: 'Barra molhada' },
  { value: 'frio', label: 'Frio' },
  { value: 'calor', label: 'Calor' },
  { value: 'escuro', label: 'Pouca luz' },
  { value: 'cheio', label: 'Cheio de gente' },
];

// Horários do Supera segundo o site (centrosupera.pt, nov. 2026). Índice = dia da semana JS (0 = domingo).
export const PLACES = {
  supera: {
    name: 'Supera Telheiras', short: 'Supera',
    hours: { 0: ['9:00', '14:00'], 1: ['6:30', '22:00'], 2: ['6:30', '22:00'], 3: ['6:30', '22:00'], 4: ['6:30', '22:00'], 5: ['6:30', '22:00'], 6: ['9:00', '20:30'] },
    holidaysAsSunday: true, // feriados: horário de domingo (site do Supera)
  },
  estadio: {
    name: 'Estádio Universitário', short: 'Estádio', always: true,
  },
};

export const PLAN_TYPES = [
  { value: 'supera', label: 'Supera' },
  { value: 'estadio', label: 'Estádio' },
  { value: 'livre', label: 'Reposição (se faltaste a algum treino; senão opcional)' },
  { value: 'livre-supera', label: 'Reposição só no Supera, à hora de almoço (se faltaste; senão opcional)' },
  { value: 'corrida', label: 'Corrida' },
  { value: 'descanso', label: 'Descanso' },
];

// Recuperação ativa nos dias livres (26/12, combinada com o Pedro). Leve de propósito: não pode virar um quinto treino
export const RECOVERY = {
  perWeek: 2,
  rule: 'Num ou dois dias livres por semana. Esforço 3 em 10, sem pull-ups, hangs nem curls: tens de acabar mais fresco do que começaste.',
  options: [
    { id: 'casa', label: 'Em casa', items: ['Caminhada de 20 a 30 minutos.', 'Floor press (bench press deitado no chão): 5×10 com os dumbbells de 4 kg, palmas viradas uma para a outra.'] },
    { id: 'gym', label: 'No gym', items: ['20 a 30 minutos de bicicleta ou passadeira, devagar.', 'Se quiseres, máquinas muito leves, longe do limite.'] },
  ],
};

export const APP_VERSION = '1.55.4';

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

// Fases do muscle-up. Cada fase define os exercícios do bloco de skill.
// Exercícios em pausa (entre from e until, inclusive): a app não os receita.
export const PAUSED_EX = {
  // Semana de cuidado com os cotovelos (depois da dor de 19/11): sem dips nem slow eccentric pull-ups
  sbd: { from: '2026-11-23', until: '2026-11-29', reason: 'semana de cuidado com os cotovelos' },
  dips: { from: '2026-11-23', until: '2026-11-29', reason: 'semana de cuidado com os cotovelos' },
  pullup_slow: { from: '2026-11-23', until: '2026-11-29', reason: 'semana de cuidado com os cotovelos' },
  // 23/12: dor no cotovelo (parte de dentro). Combinado com o Pedro: as negatives só voltam depois de um treino do
  // Estádio sem dor no cotovelo (2 séries de 1), e as tentativas depois de as negatives saírem sem dor
  mu_negative: { from: '2026-12-24', elbow: 'clean', reason: 'até fazeres um treino no Estádio sem dor no cotovelo' },
  muscle_up: { from: '2026-12-24', elbow: 'negatives', reason: 'até as negatives saírem sem dor no cotovelo' },
};

// Objetivo intermédio do supino: 80 kg × 3. Quando a série principal do Supera A chegar a triggerW × 3 com RPE
// triggerRpe ou menos, o Supera A seguinte tem como série principal 80 × 3 (RPE 9, com spotter).
export const BENCH_TARGET = { slot: 'A_bench', w: 80, reps: 3, rpe: 9, triggerW: 77.5, triggerRpe: 8 };

// Série principal combinada para um Supera A, só uma vez: vale para o primeiro Supera A a partir de `from`
// (até `until`) e deixa de valer quando esse treino ficar registado. check: último aquecimento, que decide;
// fallback: peso se o aquecimento sair pesado ou o cotovelo doer.
// 08/12: depois dos 80 × 3, o Pedro quer subir já 2,5 kg no Supera A seguinte (82,5 × 3).
// 10/12: depois dos 70 × 8 rápidos (a 8.ª rep subiu em 1,2 s), o Pedro quer tentar 72,5 × 8 no Supera B seguinte.
// 31/12: o Pedro quer 75 × 8 no Supera B seguinte (depois dos 90 × 1 e dos 75 × 5 com RPE 8 a 8,5 de 29/12).
export const BENCH_NEXT_VOLUME = { slot: 'B_bench', from: '2026-12-31', until: '2027-01-14', w: 75, reps: 8,
  note: 'Hoje são 75 kg × 8, a teu pedido. Pede a alguém para te ver nas últimas reps da 1.ª série. Para quando achares que a rep seguinte já não sobe: se as séries seguintes ficarem em 6 ou 7, está ótimo. Regista o que fizeres e o RPE. Se o cotovelo ou o pulso passar de 3 em 10, baixa o peso.' };
// 15/12: o Pedro quer tentar 85 × 3 no Supera A da próxima semana (depois dos 82,5 × 3 com RPE 9 a 14/12)
// 21/12: 85 × 3 com RPE 9 feito. O Pedro quer tentar 90 kg × 1 num Supera A antes do fim do ano
// 26/12: regra do pulso, combinada com o Pedro: nos 82,5 kg × 1, desconforto até `wrist` em 10, faz os 90; acima disso não faz nesse
// dia, e a tentativa passa para o treino seguinte com bench press (o Supera B), se for até `until`
export const BENCH_NEXT_TOP = { slot: 'A_bench', from: '2026-12-22', until: '2026-12-31', w: 90, reps: 1, rpe: 9, check: 82.5, fallback: 87.5, wrist: 2 };

// Só no treino do Estádio de 25/11 (pedido do Pedro): 1 série de pull-ups no início (até ao limite, no máximo 10)
// e as explosive pull-ups com banda, para treinar a forma.
// 13/12: só hoje, inverted sit-ups no lugar dos hanging leg raises (pedido do Pedro)
export const ESTADIO_ONE_OFF = { date: '2026-12-13', swap: { from: 'hanging_leg_raise', to: 'inverted_situp', note: 'Só hoje, a teu pedido, no lugar dos hanging leg raises. 3 séries de 8 a 12 reps, devagar. Na próxima vez voltam os leg raises.' } };

export const MU_STAGES = [
  {
    n: 1, name: 'Fundação',
    goal: '5 chest-to-bar seguidos e 8 straight bar dips, com tentativas de muscle-up e negatives em todos os treinos do Estádio.',
    // 09/12: tentativas de muscle-up no início de todos os treinos do Estádio (pedido do Pedro), antes das explosive pull-ups
    // 13/12: 3 tentativas (antes eram 5), um puxão só por tentativa, para não cansar o resto do treino
    // 15/12: tentativas sem elástico (no parque já chegou com o peito por cima da barra) e muscle-up negatives a seguir (pedido do Pedro)
    main: [
      { ex: 'muscle_up', sets: 3, min: 1, max: 1, note: 'Sem elástico, um puxão por tentativa. Joelhos ao peito e à frente até os cotovelos passarem por cima das mãos.' },
      { ex: 'mu_negative', sets: 3, min: 2, max: 2, note: 'Logo a seguir às tentativas. Sobe para cima da barra com um salto e desce em 4 a 5 s, com os cotovelos para trás a roçar nas costelas (não abertos como asas).' },
      { ex: 'explosive_pull', sets: 3, min: 3, max: 3 },
    ],
    secondary: [{ ex: 'explosive_pull', sets: 4, min: 3, max: 3 }],
    light: [{ ex: 'mu_low_bar', sets: 3, min: 5, max: 5 }],
  },
  {
    n: 2, name: 'Explosão e transição',
    goal: '3 high pull-ups até à barriga e 3 muscle-up negatives controladas.',
    main: [
      { ex: 'muscle_up', sets: 3, min: 1, max: 1 },
      { ex: 'mu_negative', sets: 3, min: 2, max: 2 },
      { ex: 'waist_pull', sets: 4, min: 2, max: 3 },
    ],
    secondary: [{ ex: 'waist_pull', sets: 4, min: 2, max: 3 }],
    light: [{ ex: 'mu_negative', sets: 3, min: 2, max: 2 }],
  },
  {
    n: 3, name: 'Primeiras reps',
    goal: 'O primeiro muscle-up.',
    main: [
      { ex: 'muscle_up', sets: 6, min: 1, max: 1 },
      { ex: 'mu_negative', sets: 2, min: 2, max: 2 },
    ],
    secondary: [
      { ex: 'waist_pull', sets: 3, min: 3, max: 3 },
      { ex: 'mu_negative', sets: 2, min: 2, max: 2 },
    ],
    light: [{ ex: 'mu_band', sets: 3, min: 2, max: 3 }],
  },
  {
    n: 4, name: 'Consolidar',
    goal: '3 e depois 5 muscle-ups seguidos.',
    main: [{ ex: 'muscle_up', sets: 5, min: 1, max: 3 }],
    secondary: [{ ex: 'muscle_up', sets: 3, min: 1, max: 2 }],
    light: [{ ex: 'muscle_up', sets: 3, min: 1, max: 1 }],
  },
];

// Marcos do muscle-up. Detetados automaticamente a partir dos registos.
export const MILESTONES = [
  { id: 'pull10', label: '10 pull-ups seguidos', ex: ['pullup', 'pullup_slow', 'weighted_pullup'], reps: 10, baseline: true },
  { id: 'c2b5', label: '5 chest-to-bar seguidos', ex: ['c2b', 'explosive_pull'], reps: 5 },
  { id: 'sbd8', label: '8 straight bar dips', ex: ['sbd'], reps: 8 },
  { id: 'neg3', label: '3 muscle-up negatives controladas', ex: ['mu_negative'], reps: 3, maxRpe: 9 },
  { id: 'waist3', label: '3 high pull-ups até à barriga', ex: ['waist_pull'], reps: 3 },
  { id: 'band3', label: '3 band-assisted muscle-ups', ex: ['mu_band'], reps: 3 },
  { id: 'mu1', label: 'Primeiro muscle-up', ex: ['muscle_up'], reps: 1, goal: true },
  { id: 'mu3', label: '3 muscle-ups seguidos', ex: ['muscle_up'], reps: 3, bonus: true },
  { id: 'mu5', label: '5 muscle-ups seguidos', ex: ['muscle_up'], reps: 5, bonus: true },
];

// Discos olímpicos (cores IWF) — para a calculadora e para o desenho da barra
export const PLATE_STYLE = {
  25: { color: '#D7263D', h: 1.0, w: 13 },
  20: { color: '#2F6BD8', h: 1.0, w: 11 },
  15: { color: '#E9B10A', h: 0.9, w: 10 },
  10: { color: '#2E9C57', h: 0.8, w: 9 },
  5: { color: '#E9E9E9', h: 0.6, w: 7 },
  2.5: { color: '#C2333F', h: 0.46, w: 6 },
  2: { color: '#2F6BD8', h: 0.42, w: 6 },
  1.25: { color: '#9AA3AD', h: 0.38, w: 5 },
  1: { color: '#2E9C57', h: 0.34, w: 5 },
  0.5: { color: '#E9E9E9', h: 0.3, w: 4 },
};

// Stock de suplementos e comida: dose em gramas e doses por dia (para estimar quando acaba)
export const STOCK_KINDS = {
  whey: { label: 'Whey', servingG: 30, perDay: 1 },
  creatine: { label: 'Creatina', servingG: 3.67, perDay: 1 },
  oats: { label: 'Aveia instantânea', servingG: 45, perDay: 1 },
  pb: { label: 'Manteiga de amendoim', servingG: 15, perDay: 1 },
  other: { label: 'Outro', servingG: 0, perDay: 0 },
};

// Refeições do dia (registo da proteína e guia de refeições)
export const MEAL_SLOTS = [
  { id: 'pa', name: 'Pequeno-almoço', short: 'Pequeno-almoço' },
  { id: 'almoco', name: 'Almoço', short: 'Almoço' },
  { id: 'lanche', name: 'Lanche', short: 'Lanche' },
  { id: 'jantar', name: 'Jantar', short: 'Jantar' },
];

export const PURCHASE_CATEGORIES = { comida: 'Comida', suplementos: 'Suplementos', material: 'Material', outro: 'Outro' };

export const ALL_PLATES = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];

export const DEFAULT_SETTINGS = {
  onboarded: false,
  daysPerWeek: 3,
  weekPlan: { 0: 'livre', 1: 'supera', 2: 'estadio', 3: 'supera', 4: 'estadio', 5: 'livre-supera', 6: 'livre' },
  bar: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25],
  dbStep: 2,
  machineStep: 2.5,
  rest: { main: 180, secondary: 150, accessory: 90, skill: 120 },
  sound: true,
  vibrate: true,
  lockScreenRest: true,
  hiddenFoods: [], // nome antigo de deletedFoods (alimentos que só se escondiam); conta como removido
  bands: [ // bandas elásticas que tens (ajuda em kg); juntam-se mais no treino ou em Definições
    { id: 'b10', label: '10 kg', kg: 10 },
    { id: 'b20', label: '20 kg', kg: 20 },
  ],
  deletedFoods: [], // alimentos removidos da lista de opções (os registos feitos e as sugestões ficam)
  wakeLock: true,
  theme: 'auto',
  baseline: { date: null, bench: { w: 80, reps: 2, rpe: 10 }, pullups: 10, bw: 64 },
  muStage: null,
  deloadEvery: 6,
  bwGoal: 'gain',
  proteinPerKg: 1.8,
  wheyProtein: 21,
  budgetMonthly: 0,
  creatineNote: '1 medida por dia',
};

// Guia: texto curto e prático
export const GUIDE = [
  {
    id: 'plano',
    title: 'Como funciona o plano',
    body: `
<p>Há dois sítios. No <strong>Supera</strong> fazes o bench press e o resto com máquinas e halteres. No <strong>Estádio Universitário</strong> fazes tudo o que precisa de barra: muscle-up, pull-ups e straight bar dips reta. O plano semanal (que mudas em Mais → Definições) diz-te onde treinas em cada dia.</p>
<p><strong>A semana tem 4 treinos obrigatórios:</strong> Supera à segunda e à quarta, Estádio à terça e à quinta. À sexta não dá ao fim do dia (há o grupo de jovens), mas podes ir ao Supera à hora de almoço: é dia de reposição só no Supera.</p>
<p><strong>O treino que falta vem sempre primeiro.</strong> Se falhares um dia, a app pede-te esse mesmo treino no dia seguinte, e não outro; os que vinham a seguir andam um dia para a frente. Só passa outro à frente se nesse dia não puder ser: chuva prevista no Estádio, Supera fechado, ou se ontem já treinaste nesse sítio. O que não couber até quinta fica para a sexta (só no Supera, à hora de almoço), o sábado ou o domingo, e a app diz-te qual é e quando. Se a semana acabar com um por fazer, a seguinte começa por ele, mas continua a ter 4 treinos.</p>
<p><strong>Se já fizeste os 4</strong>, a sexta e o fim de semana são opcionais: descansas, ou treinas se te apetecer. A app sugere o Supera C, que não junta mais trabalho de barra e poupa os cotovelos. Ao sábado o Supera abre das 9h às 20h30; ao domingo e nos feriados só das 9h às 14h.</p>
<p><strong>Quando faltares</strong>, regista o motivo quando a app perguntar; fica no histórico. Nunca faças dois treinos no mesmo dia para compensar. Depois de uma pausa longa, a app baixa um pouco os pesos do supino.</p>
<p><strong>Ordem dos treinos.</strong> No Supera alternas o A (pesado) e o B (volume); no Estádio, o 1 e o 2. A ordem nunca salta: segue sempre do último que fizeste em cada sítio. O C (paused bench press) é o treino extra: a app só o sugere quando já não te falta nenhum dos 4 da semana.</p>
<p><strong>Juntar um exercício a meio do treino:</strong> carrega no + no topo do treino, ou nos botões do fim. A app sugere primeiro o que dá para fazer nesse sítio e o que falta ao treino desse dia: por exemplo, os parallel bar dips no Estádio, quando quase só tens séries a puxar. Não sugere o que está em pausa nem o que carrega uma zona em que marcaste dor nos últimos 7 dias, mas podes juntá-lo na mesma: estão lá todos, por músculo, e há uma pesquisa. O que fizeres conta para a progressão; se acabares por não o fazer, não fica por fazer.</p>
<p><strong>Dias com pouco tempo:</strong> se só tiveres 20 minutos, vai ao Estádio fazer apenas o bloco de muscle-up. É melhor do que saltar o treino.</p>
<p><strong>Supera A, pesado.</strong> Uma série principal de bench press de 3 reps a RPE 8 e depois 3 séries de 5, mais leves. As séries seguintes ajustam-se ao que fizeste na principal.</p>
<p><strong>Supera B, volume.</strong> 4 séries de 6 a 8 reps. Quando fizeres 8 reps em todas, a app sobe 2,5 kg.</p>
<p><strong>Supera C, força e técnica (extra).</strong> Paused bench press: 2 segundos de pausa no peito, para ganhar força a sair do peito.</p>
<p><strong>Progressão (progressive overload).</strong> Sim, em todos os exercícios. No bench press os pesos vêm da série principal e do RPE (o esforço que marcas). Nos outros exercícios com peso a app usa a progressão dupla: cada exercício tem uma gama de reps, por exemplo 4 séries de 6 a 10. Na primeira vez escolhes um peso com que faças entre 6 e 10 e ainda te sobrem 2. Nos treinos seguintes, com o mesmo peso, tentas mais 1 rep por série (a app já preenche o alvo). Quando fizeres 10 em todas as séries, a app sobe o peso e recomeças perto das 6. Nos exercícios sem peso (Estádio) progrides em reps e, depois, em variantes mais difíceis.</p>
<p>Todos os treinos acabam com 1 minuto de dead hang (pendurado na barra), para alongar e melhorar a pegada.</p>
<p><strong>Estádio 1 e 2.</strong> Só com o peso do corpo: como vais a pé, não levas pesos. A força vem de reps mais difíceis (slow eccentric pull-ups, depois archer pull-ups) e não de peso extra. Começam sempre pelo muscle-up, enquanto estás fresco. Os exercícios mudam sozinhos à medida que cumpres os marcos. Se correres no mesmo dia, corre depois, nunca antes.</p>`,
  },
  {
    id: 'supino',
    title: 'Técnica de supino',
    body: `
<p>A técnica dá quilos sem precisares de ganhar força. Antes de tirar a barra, monta o arco por esta ordem: omoplatas juntas e puxadas para baixo, depois o peito para cima, e só no fim os pés para trás e a força nas pernas. O arco vem do peito a subir, e não da barriga.</p>
<p>A pegada deve deixar os antebraços na vertical quando a barra está no peito. A barra desce em direção à parte de baixo do peito e sobe ligeiramente para trás, até ficar por cima dos ombros.</p>
<p>O <strong>leg drive</strong> é empurrar o chão com os pés durante a subida, sem levantar o rabo. Transmite força das pernas para o tronco. Calcanhares sempre no chão: os pés vão para trás só até onde os calcanhares ainda assentam, e empurras o chão para trás (em direção à cabeça), não para cima.</p>
<p>Filma-te de lado de vez em quando. Nas séries pesadas pede a alguém que te ajude (spotter).</p>`,
  },
  {
    id: 'ombros',
    title: 'Ombros largos',
    body: `
<p>O que faz os ombros parecerem largos é sobretudo a parte <strong>lateral do deltoide</strong> (o músculo redondo do ombro), mais as costas largas e uma cintura que não cresce. A parte da frente do ombro já trabalha muito com o supino e os dips, por isso não precisas de mais press de ombros.</p>
<p><strong>No plano:</strong> machine lateral raises no Supera no A (3 séries) e no B (4 séries), e dumbbell lateral raises no C (3 séries) quando o fizeres. Para variar, troca entre máquina, halteres e polia em "trocar exercício". Os face pulls (A) e os rear delt flyes (C) trabalham a parte de trás do ombro. Os pull-ups no Estádio e o lat pulldown no Supera alargam as costas.</p>
<p><strong>Como fazer as lateral raises:</strong> peso leve, 12 a 20 reps, sem balançar, e quase até à falha. Sobe o peso só quando fizeres 20 reps em todas as séries. A máquina mantém o movimento estável e é mais fácil de progredir; os halteres e a polia servem para variar.</p>
<p><strong>Medir:</strong> uma vez por mês, mede o perímetro dos ombros com a fita: de pé, braços relaxados ao lado do corpo, a fita à volta da parte mais larga dos ombros, sem encher o peito. A app mostra a evolução e a relação entre ombros e cintura (quanto maior, mais em V).</p>
<p><strong>Expectativas:</strong> a largura dos ossos (clavículas) não muda. O músculo cresce devagar: meio centímetro a um centímetro de perímetro por mês já é bom progresso.</p>`,
  },
  {
    id: 'muscleup',
    title: 'Muscle-up na barra',
    body: `
<p>Com cerca de 10 pull-ups seguidos já tens a força de base. O que falta é altura (puxar a barra até à barriga) e a transição (rodar os pulsos e passar os cotovelos por cima da barra).</p>
<p><strong>Pegada falsa (false grip):</strong> em vez de agarrares a barra com os dedos, pões a base da palma (a parte junto ao pulso) em cima da barra, com o pulso dobrado. Assim o pulso já começa por cima da barra e a transição fica muito mais curta: não precisas de rodar a mão a meio do movimento. Custa um pouco de força a puxar (fazes menos pull-ups assim) e cansa os antebraços e os pulsos, por isso treina-se aos poucos.</p>
<p><strong>Como treinar:</strong> no início de cada treino no Estádio, depois de aquecer, 2 séries de false grip hang (começas com 10 s e a app sobe 5 s quando aguentares tudo, até 30 s). Depois usa a mesma pegada nas australian pull-ups (com os pés no chão a barra só leva parte do peso, por isso é a forma mais fácil de treinar a pegada falsa a mexer), nas negatives, nas transições na barra baixa e nos band-assisted muscle-ups. Nas explosive pull-ups usa a meia pegada falsa (a mão mais por cima da barra, sem o pulso todo dobrado): quanto mais perto da pegada falsa, mais fácil fica a passagem para o dip. Mãos mais juntas que nos pull-ups também ajudam, porque mantêm os cotovelos perto do corpo.</p>
<p><strong>Pulsos:</strong> aquece-os antes (rodar os pulsos e apoiar o peso nas palmas, no chão). Se doer, faz séries mais curtas ou para por hoje. Magnésio líquido ajuda a pegada a não escorregar.</p>
<p><strong>A pegada falsa ajuda, mas não chega sozinha.</strong> O que mais decide o muscle-up na barra é a altura do puxão (a barra tem de chegar ao peito ou à barriga). Por isso as explosive pull-ups continuam a ser o centro do plano.</p>
<p><strong>Balanço:</strong> um balanço curto e controlado (kip) é legítimo para aprender. Balança com as pernas e os braços esticados; no ponto mais atrás, levanta as pernas de forma explosiva para a frente e puxa na diagonal ao mesmo tempo. Na passagem, as pernas ficam à frente do corpo, como contrapeso. Os passos estão nas dicas do muscle-up.</p>
<p><strong>Direção:</strong> puxa a barra para as ancas, para trás e à volta, não em linha reta para cima. Quando a barra passar o peito, inclina o tronco à frente e passa os cotovelos por cima depressa.</p>
<p>Evita passar um braço de cada vez (chicken wing): carrega o ombro e o cotovelo de forma desigual. Se o cotovelo ou o ombro doerem, para e reduz o volume.</p>`,
  },
  {
    id: 'comida',
    title: 'Alimentação sem contar calorias',
    body: `
<p>O objetivo é comer um pouco mais do que gastas. Em vez de contar calorias, usas a balança como contador.</p>
<p><strong>Pesa-te 3 a 4 manhãs por semana</strong>, depois da casa de banho e antes de comer, e regista aqui. A app calcula a média de 7 dias, que é o número que interessa. O alvo é subir 0,1 a 0,25 kg por semana.</p>
<p>Se a média não subir durante duas semanas, acrescenta algo fixo ao teu dia: um copo de leite com uma banana, ou mais uma mão cheia de arroz ou massa ao almoço e ao jantar. Se subir muito depressa e a barriga crescer, tira um pouco.</p>
<p><strong>Proteína:</strong> cerca de 1,6 a 2,2 g por kg de peso. Na prática, 4 refeições com uma porção do tamanho da palma da mão (frango, peru, carne, peixe, atum, 3–4 ovos, skyr, queijo fresco), mais um batido de whey se faltar.</p>
<p><strong>Para ganhar peso sem liquidificadora:</strong> no shaker, 300 ml de leite, 1 medida de whey e 40 a 50 g de aveia instantânea (a aveia em pó dissolve-se no shaker). Com uma banana e uma colher de manteiga de amendoim à parte, dá cerca de 650 kcal.</p>
<p><strong>Treinar às 19h:</strong> entre o almoço e o fim do treino passam muitas horas. Come um lanche por volta das 17h, antes de saíres do trabalho: por exemplo uma sandes com fiambre ou queijo e um iogurte, ou uma banana com skyr. Depois do treino janta com uma boa porção de proteína; se o jantar for muito tarde, bebe o batido de whey logo a seguir ao treino.</p>
<p><strong>Se ficas sonolento depois de comer:</strong> em vez de duas refeições enormes, come mais vezes e em porções médias. Um almoço com menos arroz ou massa de uma vez, mais um lanche a meio da tarde, dá as mesmas calorias com menos sono. As calorias líquidas (o batido) pesam menos. Uma volta de 10 minutos a pé depois do almoço também ajuda.</p>
<p><strong>Um dia-tipo, sem contar calorias:</strong> pequeno-almoço sempre (aveia com leite e whey, ou skyr com fruta e pão com pasta de amendoim); almoço normal com uma palma de proteína; lanche às 17h (sandes e iogurte); jantar depois do treino com proteína e hidratos. Se quiseres, um iogurte ou um copo de leite antes de dormir.</p>
<p><strong>Dias de corrida:</strong> correr gasta muito. Conta com cerca de 1 kcal por kg de peso por km, ou seja, uns 640 kcal em 10 km. Nesses dias come claramente mais.</p>`,
  },
  {
    id: 'suplementos',
    title: 'Suplementos',
    body: `
<p><strong>Whey</strong> (proteína de soro de leite): conveniência, conta como comida. 1 a 2 doses por dia conforme o que já comes. Se o leite te cair mal, escolhe whey isolada.</p>
<p><strong>Creatina monohidratada</strong>: o suplemento com mais evidência para a força. 3 a 5 g por dia, todos os dias (também nos de descanso), a qualquer hora. Não precisas de fase de carga. Pode subir 1 a 2 kg na balança nas primeiras semanas: é água dentro do músculo, não gordura.</p>
<p><strong>Cafeína</strong> antes do treino: opcional.</p>
<p>Dispensáveis: BCAA, glutamina, "boosters" de testosterona e ganhadores de peso comerciais.</p>`,
  },
  {
    id: 'recuperar',
    title: 'Recuperação e deload',
    body: `
<p>Dormir 7 a 9 horas pesa tanto como o treino. É a dormir que recuperas e ficas mais forte.</p>
<p>Um <strong>deload</strong> é uma semana mais leve: menos séries e cerca de 10% menos peso, com a mesma técnica. A app sugere um a cada 6 semanas, ou mais cedo se o teu supino estagnar. Depois do deload costumas voltar mais forte. Nos gráficos do Progresso os treinos de deload aparecem assinalados, mas não contam para o 1RM estimado nem fazem descer a linha.</p>
<p><strong>Recuperação ativa:</strong> num ou dois dias livres por semana, mexe-te um pouco em vez de ficares parado. Põe o sangue a circular e tira a rigidez, sem cansar. Em casa, uma caminhada de 20 a 30 minutos e floor press (bench press deitado no chão) com os dumbbells de 4 kg, 5×10. No gym, bicicleta ou passadeira devagar e máquinas muito leves. Sempre a esforço 3 em 10 e sem pull-ups, hangs nem curls, para os cotovelos e os pulsos descansarem. Se acabares cansado, foi demais. Aparece no Hoje nos dias livres e não conta como treino.</p>
<p>Corrida: compatível com o plano, mas evita correr forte na véspera do dia A e, se a balança não subir, reduz primeiro a corrida.</p>`,
  },
  {
    id: 'glossario',
    title: 'Glossário',
    body: `
<dl class="gloss">
<dt>1RM</dt><dd>O máximo que levantas numa única repetição.</dd>
<dt>1RM estimado</dt><dd>O teu 1RM calculado a partir de uma série com mais reps, sem teres de o testar. Por exemplo, 80 kg × 2 a esforço máximo dá cerca de 84 kg.</dd>
<dt>RPE</dt><dd>Escala de esforço de 1 a 10. RPE 10 é falha total; RPE 8 quer dizer que ainda conseguias fazer mais 2 reps; RPE 7, mais 3.</dd>
<dt>RIR</dt><dd>Reps in reserve: quantas reps ficavam por fazer. RIR 2 é o mesmo que RPE 8.</dd>
<dt>Série principal</dt><dd>A série mais pesada do dia (em inglês, top set).</dd>
<dt>Back-off</dt><dd>Séries mais leves feitas depois da série principal.</dd>
<dt>Progressão dupla</dt><dd>Primeiro aumentas as reps dentro de uma gama; quando chegas ao topo em todas as séries, sobes o peso e voltas ao fundo da gama.</dd>
<dt>Deload</dt><dd>Semana mais leve para recuperar.</dd>
<dt>Chest-to-bar</dt><dd>Elevação em que o peito toca na barra.</dd>
<dt>Straight bar dips</dt><dd>Fundos feitos em cima de uma barra reta; é a parte de cima do muscle-up.</dd>
<dt>Caminho para o muscle-up</dt><dd>A percentagem do gráfico do muscle-up: a média dos 7 marcos, contando as reps que já fizeste em cada um. Se um marco pede 5 reps e já fazes 3, conta 60%. Os 100% são o primeiro muscle-up.</dd>
<dt>Negativa</dt><dd>Fazer só a descida de um exercício, devagar.</dd>
<dt>Kip</dt><dd>Balanço do corpo para ganhar impulso nos pull-ups e no muscle-up.</dd>
<dt>Face pull</dt><dd>Puxar uma corda na polia em direção à cara; trabalha a parte de trás do ombro.</dd>
<dt>Leg drive</dt><dd>Empurrar o chão com os pés durante o supino.</dd>
<dt>Excedente calórico</dt><dd>Comer mais energia do que gastas, o que é necessário para ganhar peso.</dd>
</dl>`,
  },
];
