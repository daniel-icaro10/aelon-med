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
| Versões do relatório (texto da IA × profissional) | `/relatorios/[id]/versoes` |
| Admin: aprendizados (avaliações → regras para as próximas análises) | `/admin/aprendizados` |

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

## Como as análises melhoram com o uso
1. **Versões:** cada relatório guarda o texto original da IA (v1) e cada versão salva ou finalizada pelo profissional (`ReportVersion`). A tela de versões mostra palavra a palavra o que foi corrigido.
2. **Memória do paciente:** uma nova análise recebe, além dos valores anteriores, a conclusão, os pontos de atenção e a Conduta Aelon dos últimos 3 relatórios **finalizados** do mesmo paciente.
3. **Aprendizados:** ao finalizar, o profissional pode dar nota (1 a 5) e dizer o que a IA errou (`AnalysisFeedback`). Em **Administração › Aprendizados**, um admin transforma isso em regras gerais (`Lesson`), escritas à mão ou sugeridas pelo Claude a partir das correções. As regras ativas entram no pedido de todas as próximas análises (ou só das de um agente). Regras com CPF ou nome de paciente cadastrado são recusadas.
4. Cada análise guarda em `Analysis.context` quais aprendizados e relatórios validados recebeu.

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

## Deploy na VPS
Produção em **https://med.aelonapp.com.br**, numa VPS Hostinger (Ubuntu 24.04 + CloudPanel) que também hospeda outros sites. Não mexa nos sites, vhosts ou bancos deles.

| Item | Valor |
|---|---|
| Site no CloudPanel | `med.aelonapp.com.br` (Node.js 22), usuário do site `aelonmed` |
| Pasta do app | `/home/aelonmed/htdocs/med.aelonapp.com.br` |
| Porta interna | `3001` (definida em `PORT` no `.env`; o nginx do CloudPanel faz o proxy) |
| Processo | PM2, app `aelon-med` (`ecosystem.config.cjs`), rodando como `aelonmed` |
| Banco | PostgreSQL 16 local (só `localhost`), usuário e banco `aelonmed` |
| Segredos | `.env` na pasta do app (modelo: `.env.production.example`) |
| Backup | `pg_dump -Fc` diário às 03:15 UTC (00:15 de Brasília) em `/home/aelonmed/backups/db/`, mantendo 7 dias |

### Atualizar (deploy)
```bash
ssh root@179.236.251.110
sudo -iu aelonmed
cd ~/htdocs/med.aelonapp.com.br && bash scripts/deploy.sh
```
O script é idempotente: `git pull` → `npm ci` → `prisma migrate deploy` → `npm run build` → `pm2 reload`. O servidor segue o branch que estiver em uso na pasta (`git branch`).

### Observações
- **Porta:** o Next não lê `PORT` do `.env` (o servidor sobe antes). Quem passa a porta é o `ecosystem.config.cjs`, que lê o `.env`. Para trocar de porta, mude `PORT` no `.env` e a porta do site no CloudPanel, e rode o deploy.
- **Uploads:** cada arquivo de exame vai até 25 MB. O formulário manda todos numa requisição só, limitada a 64 MB pelo nginx (`client_max_body_size` global do CloudPanel) e pelo `proxyClientMaxBodySize` do `next.config.ts`. Mantenha os dois iguais.
- **Cookie de sessão:** é `secure` em produção. Funciona porque o nginx termina o HTTPS e repassa `Host`/`X-Forwarded-*` (vhost padrão do CloudPanel para Node).
- **Reboot:** o `pm2 startup` cria o serviço `pm2-aelonmed` no systemd, e ele restaura os processos salvos com `pm2 save`.
- **Restaurar backup:** `pg_restore --clean --if-exists -d aelonmed <arquivo.dump>` (como `aelonmed`, com a senha do `DATABASE_URL`).
- Não troque o `APP_SECRET`: as chaves da Manus/Claude salvas no banco dependem dele.

## Produção (outros provedores)
- `npm run build && npm start` atrás de um proxy HTTPS (o cookie de sessão é `secure` em produção).
- `DATABASE_URL` para o Postgres gerenciado; `npm run db:migrate` a cada deploy.
- Os exames ficam no PostgreSQL: faça backup do banco. `UPLOAD_DIR` só é usado para ler arquivos antigos gravados em disco.
- Defina `APP_SECRET` forte e não o troque depois: a chave da Manus salva depende dele.
