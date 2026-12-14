# Racha — contas da viagem

App web para dividir as despesas de uma viagem com os amigos. Cada um anota
quem pagou o quê e, no final, o Racha mostra quem deve quanto para quem, com o
**menor número possível de transferências** (e o Pix copia e cola pronto).

Publicado em `https://<seu-projeto>.web.app/racha/`, no mesmo Firebase Hosting
do site principal. Os dados ficam no **Cloud Firestore**.

## O que ele faz

- **Viagens compartilhadas por link** — ninguém precisa criar conta. Quem abre o
  link entra na viagem (login anônimo do Firebase por baixo dos panos).
- **Gastos** com categoria, data e quem pagou, divididos de 3 jeitos:
  igual entre os marcados, por valores exatos ou por partes (ex.: casal = 2).
- **Acertos**: registre quando alguém devolve dinheiro; os saldos se ajustam.
- **Saldos e “como acertar”**: calcula o mínimo de transferências (algoritmo
  exato para até 16 pessoas com saldo; guloso acima disso), com botão
  “Marcar como pago” e resumo para mandar no grupo.
- **Pix**: cadastre a chave de cada pessoa e gere o **Pix copia e cola** com o
  valor já preenchido (BR Code do Banco Central, validado contra o exemplo oficial).
- **Tempo real e offline**: tudo sincroniza ao vivo entre os celulares; sem
  internet o app abre (service worker) e os gastos ficam guardados até a
  conexão voltar.
- **Conta Google opcional** para ver as mesmas viagens em outros aparelhos.
- Instalável na tela inicial (PWA), tema claro/escuro, acessível por teclado e leitor de tela.

## Colocar no ar (uma vez só)

Já está no ar em **https://testwebhost-447421.web.app/racha/**.

O `firebase.json` descreve tudo o que o app precisa, então um deploy cria o
que faltar: o banco Firestore em `southamerica-east1` (São Paulo), as regras de
segurança e o login **anônimo** (o alvo `auth` registra também o app web).
Opcional: para o login com Google entre aparelhos, ative **Google** em
**Authentication → Sign-in method** no
[Console do Firebase](https://console.firebase.google.com/project/testwebhost-447421/authentication/providers).

Para publicar de novo, na raiz do repositório:

```bash
npm --prefix racha ci                                    # dependências (só na primeira vez)
npx --prefix racha firebase login                        # se ainda não estiver logado
npx --prefix racha firebase deploy --only hosting,firestore,auth
```

(Com o Firebase CLI instalado globalmente, basta `firebase deploy --only hosting,firestore,auth`.)

O `firebase deploy` já roda o build do app (`predeploy` no `firebase.json`) e
publica as regras de segurança do Firestore (`firestore.rules`).

> A configuração do Firebase não fica no código: em produção o app lê
> `/__/firebase/init.json`, um endereço reservado do Firebase Hosting.

## Desenvolvimento

Requisitos: Node 22+ e Java 21+ (para os emuladores).

```bash
cd racha
npm install
npm run emulators   # terminal 1: Auth + Firestore locais (projeto demo-racha)
npm run dev         # terminal 2: http://localhost:5173/racha/
```

Para rodar localmente contra o Firebase de verdade, copie `.env.example` para
`.env.local`, preencha a configuração do app web e use `npm run dev:remote`.

| Comando              | O que faz                                              |
| -------------------- | ------------------------------------------------------ |
| `npm test`           | Testes da lógica (divisão, acerto, dinheiro, Pix)      |
| `npm run test:rules` | Testes das regras de segurança no emulador do Firestore |
| `npm run lint`       | ESLint                                                 |
| `npm run typecheck`  | TypeScript                                             |
| `npm run build`      | Gera o app em `../public/racha`                        |

O GitHub Actions (`.github/workflows/racha.yml`) roda tudo isso a cada push.

## Como funciona

**Stack:** React 19 + TypeScript + Vite, Firebase JS SDK (Auth + Firestore com
cache persistente), CSS próprio sem framework.

**Dinheiro sempre em centavos (inteiros).** A divisão distribui os centavos que
sobram de forma determinística, então a soma das partes bate sempre com o total
e todos os aparelhos chegam exatamente nos mesmos saldos.

**Modelo de dados**

```
trips/{tripId}
  name, emoji, currency            // ex.: "Ubatuba", "🏖️", "BRL"
  participants: { [id]: { name, pix?, joinedAt } }
  memberUids: [uid, ...]           // contas com acesso (o link é o convite)
  createdBy, createdAt, updatedAt

trips/{tripId}/expenses/{expenseId}
  kind: "expense" | "transfer"
  description, amount (centavos), paidBy, date ("AAAA-MM-DD"), category
  splitMode: "equal" | "exact" | "shares"
  split: { [participantId]: peso ou valor }
  createdBy, createdAt, updatedBy, updatedAt
```

**Segurança (`firestore.rules`)**: só quem está em `memberUids` lê ou edita a
viagem e os gastos. O id da viagem é aleatório (20 caracteres); quem tem o link
pode se adicionar a `memberUids` — e nada mais. Os campos são validados no
servidor (tipos, tamanhos, valores inteiros positivos, autor e datas do
servidor). Só quem criou a viagem pode apagá-la. Todo o resto do banco fica fechado.

## Estrutura

```
racha/
  src/lib/        lógica pura e testada (split, money, pix, datas)
  src/data/       Firestore: modelo, escritas e hooks em tempo real
  src/pages/      telas (início, viagem e seus painéis)
  src/components/ peças reutilizáveis (painel, avisos, campo de valor…)
  sw/sw.js        service worker (a lista de arquivos é gerada no build)
  tests/          testes das regras do Firestore
../firestore.rules
../firebase.json
```
