# Bolão Ta On — Publicação no GitHub Pages & Firebase

## 1. Estrutura principal
- `src/App.tsx` — Roteamento por HashRouter (`#/inicio`, `#/historico`, `#/perfil`, `#/admin`) compatível com GitHub Pages.
- `src/lib/firebase.ts` — Inicialização modular do Firebase Auth (`GoogleAuthProvider`) e Cloud Firestore com tratamento estruturado de erros.
- `src/lib/firestoreService.ts` — Operações em tempo real para usuários, configurações Pix, bolões e participações (com transações atômicas).
- `src/components/LoginView.tsx` — Login exclusivo via Google.
- `src/components/OnboardingView.tsx` — Cadastro obrigatório (Nome, CPF com máscara/validação, WhatsApp e Chave Pix opcional).
- `src/components/HomeView.tsx` — Bolão do Momento, cópia da Chave Pix do Admin, seletor de cotas e envio do link do comprovante no Google Drive.
- `src/components/HistoryView.tsx` — Histórico de participações com filtros.
- `src/components/ProfileView.tsx` — Edição de WhatsApp e Chave Pix do participante.
- `src/components/admin/` — Painel exclusivo de `bolaotaon@gmail.com` (Bolões & Pix, Participantes & Comprovantes, Alertas via WhatsApp `wa.me/55...`).
- `firestore.rules` — Regras de segurança do Cloud Firestore.
- `firebase-blueprint.json` — Esquema de entidades e coleções.
- `firebase-config.example.js` — Exemplo comentado para publicação independente.

## 2. Configurar no Firebase Console
1. Em **Authentication > Sign-in method**, ative o provedor **Google**.
2. Em **Authentication > Settings > Authorized domains**, adicione o domínio do GitHub Pages (ex.: `seuusuario.github.io`).
3. Em **Firestore Database > Rules**, revise e publique o conteúdo de `firestore.rules`.

## 3. Publicar no GitHub Pages
1. Suba o repositório para o GitHub.
2. Execute `npm install && npm run build` (a pasta `dist/` será gerada com caminhos relativos graças a `base: './'` no `vite.config.ts`).
3. Em **Settings > Pages**, configure a publicação via **GitHub Actions** ou branch `gh-pages` servindo o diretório `dist/`.
