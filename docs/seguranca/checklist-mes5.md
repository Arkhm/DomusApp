# Checklist de segurança — Mês 5

| Item | Resultado | Evidência | O que foi corrigido |
| --- | --- | --- | --- |
| 1. Autenticação nas rotas protegidas | PASSA | `api/tests/securityHardening.test.ts:105` inspecionou 88 rotas. O teste da linha 113 verificou a documentação pública e recusou webhook sem assinatura. | O teste percorre os roteadores Express em ordem e considera autenticação de rota e de roteador. |
| 2. Senha e token de redefinição fora das respostas | PASSA | `api/tests/securityHardening.test.ts:195`: login, perfis, lista, busca, detalhe, criação e edição com MySQL. `api/src/lib/sanitizeUser.ts:5`, `api/src/repositories/userRepository.ts:45` e `:66`. | O teste verifica as chaves do JSON em todos os níveis, inclusive dentro de listas. Os serviços sanitizam o usuário e as consultas públicas selecionam os campos permitidos. |
| 3. Bloqueio de morador comum por papel | PASSA | `api/tests/securityHardening.test.ts:119`: 52 rotas retornaram HTTP 403 para uma sessão MORADOR sem a flag de síndico. | O teste lê de cada `authorizeRole` sua lista real de papéis. As permissões de comunicados foram preservadas. |
| 4. Credenciais fixas e arquivos de ambiente | PASSA (com ressalva) | `npm run check:security`: 35/35. `git check-ignore -v .env api/.env` e `git ls-files -- .env api/.env` confirmam que os dois arquivos são ignorados e nenhum está rastreado. A busca em arquivos rastreados não encontrou chave, token ou senha real. | Nenhum segredo real no código: a CI usa valores fictícios (`.github/workflows/ci.yml`) e as chaves de API vêm do `.env`. **Ressalva aceita:** `api/src/seed.ts:68–69` e o valor padrão de `api/scripts/security-check.mjs:25` têm as senhas das **contas de demonstração** fictícias, documentadas no README e usadas na apresentação. Não são segredos, mas valem só para ambiente local/demo: numa API publicada, troque essas senhas depois de rodar o seed. |
| 5. Chaves JWT próprias para produção | FALHOU → CORRIGIDO | `api/src/lib/authTokens.ts:4`, `.env.example:17` e `:19`, `api/tests/securityHardening.test.ts:157`. | A inicialização em produção rejeita chaves abaixo de 32 caracteres, contando após remover espaços das pontas. O valor vazio do exemplo e chaves iguais já eram recusados e têm cobertura. |
| 6. Zod antes dos controladores | FALHOU → CORRIGIDO | `api/tests/securityHardening.test.ts:137` e `:152`: cobertura de POST, PUT, PATCH e parâmetros `:id`. | Cinco rotas que não usam campos do corpo passaram a aceitar corpo ausente ou objeto JSON e a rejeitar outros formatos. |
| 7. Limite de tentativas de login | PASSA | `api/tests/securityHardening.test.ts:233`: dez falhas HTTP 401, seguidas de HTTP 429 a partir da 11ª tentativa. `api/src/middlewares/rateLimitMiddleware.ts:5`. | Foi adicionado um teste HTTP com o limitador real. O comportamento de `TRUST_PROXY` está descrito abaixo. |

## Rotas públicas

| Rota | Motivo |
| --- | --- |
| `GET /api/status` | Verificação de disponibilidade. |
| `GET /api/docs` e recursos abaixo de `/api/docs/` | Interface e contrato públicos da API. |
| `POST /auth/login` | Troca credenciais válidas por uma sessão. |
| `POST /auth/logout` | Limpa cookies mesmo se a sessão expirou. Para revogar uma sessão, valida sua assinatura. |
| `POST /auth/refresh` | Valida um token de renovação. |
| `POST /auth/forgot-password` | Inicia a recuperação com limite de tentativas. |
| `POST /auth/reset-password` | Verifica o token de recuperação de uso único. |
| `POST /invoices/webhook` | Recebe notificações do provedor e verifica a assinatura antes de processá-las. |

## IP do cliente e `TRUST_PROXY`

O login permite até dez falhas por IP em 15 minutos. Respostas bem-sucedidas não consomem a cota. Sem proxy reverso, mantenha `TRUST_PROXY` vazio para o Express usar o IP da conexão direta. Atrás de proxy, informe apenas os endereços ou redes dos proxies confiáveis. Use `loopback` só quando o único proxy estiver na mesma máquina. O proxy de borda deve sobrescrever `X-Forwarded-For` recebido do cliente, e a API deve aceitar conexões apenas pelos proxies previstos na implantação.

## Três frases para a banca

1. A suíte percorre as rotas reais da API e verificou que um morador comum recebe HTTP 403 nas 52 rotas reservadas a outros perfis.
2. Cada resposta de usuário testada omite senha e dados de redefinição, e a API limita a primeira sequência de falhas de login a dez tentativas por IP.
3. A API passou a exigir chaves JWT de pelo menos 32 caracteres em produção, e nenhum segredo real está no código: as únicas senhas fixas são das contas fictícias de demonstração.
