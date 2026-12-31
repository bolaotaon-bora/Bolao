# Bolão Ta On — Publicação no GitHub Pages

Este projeto é uma aplicação React + Vite + TypeScript e **precisa ser compilado (`npm run build`)** antes de abrir no navegador. Abrir o `index.html` da raiz diretamente no GitHub Pages resulta em tela em branco porque o navegador não executa arquivos `.tsx`.

Um fluxo automático já foi incluído em `.github/workflows/deploy-pages.yml` para compilar e publicar a pasta `dist/` automaticamente.

## Passo a passo para colocar no ar (3 passos)

1. **Sincronize o projeto com o GitHub** (garanta que a pasta `.github/workflows/deploy-pages.yml` foi enviada para o repositório).
2. **Ative o GitHub Pages por GitHub Actions:**
   - No seu repositório do GitHub, abra **Settings > Pages**.
   - Em **Build and deployment > Source**, selecione **GitHub Actions**.
   - Vá na aba **Actions**, clique no workflow **Deploy Bolão Ta On to GitHub Pages** e clique em **Run workflow** (ou aguarde o término se já estiver rodando).
   - Ao concluir, o site ficará acessível em `https://SEU_USUARIO.github.io/NOME_DO_REPO/`.
3. **Libere o domínio no Firebase Console (para o Login Google funcionar):**
   - Acesse **Firebase Console > Authentication > Settings > Authorized domains**.
   - Clique em **Add domain** e adicione `SEU_USUARIO.github.io`.

> **Importante:** Revise também as regras de segurança em `firestore.rules` antes de divulgar o link amplamente.
