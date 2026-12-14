# Aelon Análise Médica

Plataforma web para cadastro de pacientes, anexação de exames (PDF/JPG/PNG), análise técnica por IA (Manus) e geração de relatórios revisáveis com exportação em PDF.

## Stack
- Next.js 16 (App Router, TypeScript, Tailwind CSS 4)
- PostgreSQL + Prisma 7
- IA: API Manus v2 (`file.upload`, `task.create` com saída estruturada, `task.detail`, `task.listMessages`, webhook opcional)
- PDF: pdfkit

## Módulos
| Escopo | Onde |
|---|---|
| Acesso (login e-mail/senha, sair) | `/login`, botão no rodapé do menu |
| Painel inicial | `/` |
| Pacientes (cadastro, busca nome/CPF, ficha) | `/pacientes` |
| Exames (upload, visualização) | ficha do paciente, `/exames/[id]` |
| Análise por IA | `/analises/nova?paciente=…`, `/analises/[id]` |
| Relatórios (revisão, finalização, PDF) | `/relatorios/[id]` |
| Histórico com filtros | `/analises` |
| Admin: integração Manus | `/admin/integracao` |
| Admin: usuários | `/admin/usuarios` |

## Rodando localmente
```bash
npm install
cp .env.example .env          # ajuste APP_SECRET e DATABASE_URL
npm run db:start              # Postgres local sem Docker (porta 5433); ou use o seu Postgres
npm run setup                 # migrações + admin + dados de demonstração fictícios
npm run dev                   # http://localhost:3000
```
Login inicial: `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` do `.env` (padrão `admin@aelon.com.br` / `Aelon@2026`). Troque a senha em produção.
Para criar só o admin, sem dados de demonstração: `SEED_DEMO=0 npm run db:seed`.

## Configurando a Manus
1. Entre como administrador › **Integração IA**.
2. Cole a chave da API (gerada na conta Manus). Ela é validada na hora e guardada criptografada (AES-256-GCM com `APP_SECRET`).
3. Escolha o perfil do agente (lite / standard / max) e, se quiser, instruções adicionais para a IA.
4. Opcional: cadastre a URL de webhook mostrada na tela no painel da Manus, para receber o resultado assim que a tarefa termina. Sem webhook, o sistema consulta a Manus enquanto a tela da análise está aberta.

### Como a análise funciona
1. O usuário escolhe os exames do paciente e solicita a análise.
2. O servidor envia os arquivos para a Manus (`file.upload` + PUT) e cria a tarefa com os dados clínicos, o histórico de valores das análises anteriores e um JSON Schema de saída estruturada.
3. Ao concluir, o resultado (valores, faixas de referência, situação, valor anterior, tendência, pontos de atenção, evolução, conclusão) é salvo e vira um **rascunho de relatório**.
4. O profissional revisa o texto, finaliza e exporta o PDF. Relatórios finalizados podem ser reabertos.

## Deploy no Render
O `render.yaml` cria o PostgreSQL e o serviço web, ambos no plano gratuito. Os arquivos de exame ficam no próprio banco (tabela `StoredFile`), sem precisar de disco.
1. No Render: **New › Blueprint** e escolha este repositório.
2. Informe `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` (login do primeiro administrador). `APP_SECRET` é gerado sozinho.
3. Clique em **Apply**. Ao iniciar, o serviço aplica as migrações e garante o admin (sem dados de demonstração).
4. O endereço fica no topo da página do serviço (ex.: `https://aelon-med.onrender.com`). Entre com o admin e cadastre a chave da Manus em **Integração IA**.

Limites do plano gratuito:
- O banco gratuito do Render **expira 30 dias após a criação**. Faça upgrade do banco antes disso para não perder os dados.
- O serviço dorme após 15 min sem acesso; o primeiro acesso depois disso leva cerca de 1 minuto.
- Banco gratuito tem 1 GB, que inclui os arquivos dos exames.

Não apague nem regenere o `APP_SECRET` depois de salvar a chave da Manus.

## Produção (outros provedores)
- `npm run build && npm start` atrás de um proxy HTTPS (o cookie de sessão é `secure` em produção).
- `DATABASE_URL` para o Postgres gerenciado; `npm run db:migrate` a cada deploy.
- Os exames ficam no PostgreSQL: faça backup do banco. `UPLOAD_DIR` só é usado para ler arquivos antigos gravados em disco.
- Defina `APP_SECRET` forte e não o troque depois: a chave da Manus salva depende dele.
