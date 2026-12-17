# Finanças do Casal

> **Já conectado:** esta versão já vem ligada ao projeto **Vida financeira**
> (organização SASABRU) no Supabase do Luiz, com as tabelas criadas em
> 17/12/2026. É só abrir o app, criar a conta de cada um e entrar na mesma
> casa com o código de convite. O passo a passo abaixo fica como referência
> para recriar tudo do zero, se um dia precisar.

App de finanças compartilhado para duas pessoas, com banco gratuito no Supabase.
Os dois entram com login próprio e veem os mesmos lançamentos em tempo real,
no celular ou no PC. Dá para instalar na tela inicial do Android como aplicativo
(menu do navegador → "Instalar aplicativo" / "Adicionar à tela inicial").

## O que o app faz

- Receitas e despesas com categoria, data e quem lançou
- Resumo do mês: receitas, despesas, saldo e gastos por categoria
- Contas a pagar com vencimento e botão "Paguei"
- Código de convite para o cônjuge entrar na mesma casa financeira
- Atualização em tempo real entre os aparelhos
- Exportação de backup em CSV (abre no Excel)
- Modo demonstração para testar sem conta (dados só naquele aparelho)

## Passo a passo para colocar no ar (grátis)

### 1. Criar o projeto no Supabase

1. Entre em https://supabase.com e crie a conta gratuita.
2. Clique em **New project**, dê um nome (ex.: `financas-casal`),
   crie uma senha forte para o banco e guarde essa senha num lugar seguro
   (ela não é usada no app).
3. Se aparecer a região **South America (São Paulo)**, escolha ela.
4. Aguarde o projeto terminar de ser criado.

### 2. Criar as tabelas

1. No menu do projeto, abra **SQL Editor** → **New query**.
2. Abra o arquivo `supabase/schema.sql` desta pasta, copie tudo,
   cole no editor e clique em **Run**.
3. Deve aparecer "Success". Isso cria as tabelas, as regras de segurança
   (só os membros da casa veem os dados) e a atualização em tempo real.

### 3. Pegar a URL e a chave pública

1. Abra **Project Settings** → **API** (ou **Data API**).
2. Copie a **Project URL** (parecida com `https://xxxx.supabase.co`).
3. Copie a chave pública **anon** / **publishable**.
4. **Nunca** use a chave `service_role` no app nem compartilhe essa chave.
   A chave pública é segura porque o banco está protegido pelas regras do passo 2.

### 4. Publicar o app (link para os dois abrirem)

Publicado no **GitHub Pages** (grátis), a partir do repositório
`financas-do-casal`, branch `main`, pasta raiz. O link gerado pelo
GitHub Pages é o endereço que você e sua esposa vão abrir.

### 5. Primeiro acesso (você)

1. Abra o link do app — ele já vem conectado ao projeto **Vida financeira**,
   sem precisar colar URL nem chave.
2. Preencha seu nome, e-mail e senha e toque em **Criar conta**
   (confirme o e-mail se o Supabase pedir, depois toque em **Entrar**).
3. Crie a casa financeira (ex.: "Luiz e esposa").
4. O app mostra um **código de convite**. Guarde esse código.

### 6. Acesso da sua esposa

1. Ela abre o mesmo link (já conectado, sem colar chave nenhuma).
2. Ela cria a conta dela com o e-mail e a senha dela.
3. Em vez de criar outra casa, ela digita o **código de convite** e entra.
4. Pronto: os lançamentos de um aparecem para o outro em tempo real.

## Cuidados

- O plano gratuito do Supabase pausa o projeto após cerca de 1 semana sem uso.
  Se isso acontecer, entre no painel do Supabase e reative o projeto.
  Usando o app toda semana, ele não pausa.
- O plano gratuito não tem backup automático: toque em
  **Exportar backup CSV** de vez em quando (ex.: no fim de cada mês)
  e guarde o arquivo.
- Trate o código de convite como uma senha da casa: só passe para sua esposa.

## Arquivos

- `README.md` — esta documentação, mantida em Markdown
- `index.html`, `styles.css`, `app.js` — o aplicativo
- `supabase/schema.sql` — o banco de dados (tabelas + segurança)
- `manifest.webmanifest`, `sw.js`, `icon.svg` — instalação como app no celular
