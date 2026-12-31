# Meu Rumo

Meu Rumo é um planejador pessoal que funciona no navegador. Ele reúne o que costuma ficar espalhado entre agenda, bloco de notas e aplicativo de hábitos: o que fazer hoje, como está a semana, suas tarefas, metas, hábitos e o trabalho.

**Para usar:** https://xstremenx.github.io/Planejamento/

Não precisa instalar nem criar conta.

## Para que serve

Serve para tirar as coisas da cabeça e colocar em um lugar confiável. Com tudo anotado, fica mais fácil decidir o que merece o seu tempo.

Na prática, ele ajuda a responder quatro perguntas:

- O que preciso fazer hoje?
- Como está a minha semana?
- Onde quero chegar nos próximos meses?
- Estou mantendo os hábitos que escolhi?

## Uma rotina que funciona

1. **Lembrou de algo?** Escreva no campo **Anotar**, no alto da tela. Depois você organiza.
2. **De manhã:** escolha até três prioridades.
3. **Durante o dia:** ligue o **Foco** e trabalhe em uma coisa de cada vez.
4. **À noite:** registre como foi o dia e por onde começar amanhã.
5. **Uma vez por semana:** faça a **Revisão semanal** e ajuste os planos.

Não é preciso usar tudo. Comece pela tela **Hoje** e acrescente o resto quando sentir falta.

## O que tem em cada tela

| Tela | O que você faz nela |
|---|---|
| **Hoje** | Escreve as 3 prioridades, vê o que vence ou atrasou e os compromissos, guarda na **lista de espera** o que depende de alguém (e transforma em prioridade quando chegar a hora), marca os hábitos e fecha o dia. |
| **Semana** | Olha 7 ou 3 dias, reserva horários, faz a revisão semanal e vê para onde vai o tempo reservado. |
| **Tarefas** | Separa o que anotou em quatro grupos: fazer agora, agendar, delegar ou eliminar. Aceita prazo, projeto e etiqueta. |
| **Metas** | Marca como estão as áreas da sua vida, cria metas da semana, de 90 dias ou do ano e acompanha se está no ritmo. |
| **Hábitos** | Marca cada dia em um calendário e conta os dias seguidos. |
| **Trabalho** | Cria uma aba para cada projeto, cliente ou setor, com reuniões, prazos, passo a passo e anotações da semana. |
| **Configurações** | Escolhe tema claro, escuro ou automático, o tipo de menu e cuida do backup. |

O **Foco**, no relógio do topo, é um cronômetro no método Pomodoro: um período de concentração seguido de uma pausa curta. Começa em 25 e 5 minutos, e você pode mudar.

## Dois jeitos de navegar

Na primeira vez, o aplicativo pergunta se você quer a versão clara ou a escura e qual menu prefere. Dá para trocar depois em **Configurações > Design do menu**.

- **Arco:** um botão redondo abre o menu em meia-lua. No celular ele fica à esquerda e você pode arrastar o dedo até a opção. No computador fica à direita. Para voltar à tela Hoje, toque no ícone no topo.
- **Simples:** no celular, uma barra fixa embaixo. No computador, abas no topo.

## Onde ficam os seus dados

Tudo o que você escreve fica salvo **no navegador do aparelho que está usando**. O aplicativo não tem servidor nem cadastro, e não envia suas anotações pela internet.

Isso protege sua privacidade, mas tem um preço que você precisa conhecer:

- celular e computador não se atualizam um com o outro;
- apagar os dados do navegador apaga também o que você registrou;
- em uma janela anônima, tudo some quando ela é fechada.

**Faça backup de vez em quando.** Em **Configurações > Exportar backup** você baixa um arquivo com seus registros. Para levá-los a outro aparelho, use **Importar**.

## Como foi feito

São três arquivos, sem bibliotecas de terceiros e sem etapa de montagem. Se o aplicativo fosse uma casa:

| Arquivo | Papel |
|---|---|
| `index.html` | As paredes: o que existe na tela. |
| `style.css` | A pintura e a decoração: cores, formas e como tudo se ajusta ao tamanho da tela. |
| `script.js` | A parte elétrica: o que acontece quando você toca ou digita. |

A escolha foi deliberada: com menos peças, há menos coisas para quebrar, e quem conhece o básico de web consegue abrir o código e entender.

Para ser leve também em celulares simples, a tela atualiza só o que mudou, em vez de se redesenhar inteira. Em aparelhos com pouca memória, o desfoque do efeito de vidro é desligado.

Para rodar no seu computador, coloque os três arquivos na mesma pasta e abra o `index.html`. A única coisa buscada de fora é a fonte das letras, no Google Fonts. Sem ela, o aplicativo usa uma fonte do próprio aparelho.

O site é publicado pelo GitHub Pages. Quando os arquivos deste repositório mudam, ele é atualizado em alguns minutos.
