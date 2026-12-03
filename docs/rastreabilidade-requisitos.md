# Rastreabilidade dos requisitos — DomusApp

Situação do código na entrega final (dezembro/2026), considerando `develop` com os PRs do Mês 5 (#50 a #53) integrados. Serve de base para atualizar o documento de especificação (Word).

**Numeração:** RF-001 a RF-013 seguem o documento de especificação (versão revisada de 18/10/2026). RF-014 a RF-020 seguem o **Plano de Adequação**, que renumerou os módulos novos. Na coluna "No Word" aparece o número antigo quando ele é diferente.

**Legenda:** API = `api/src` · Web = `web/src/pages` · Mobile = `mobile/src/screens` · Testes = `api/tests` (a não ser quando indicado).

## Requisitos funcionais

| RF | Requisito | No Word | Status | API (rotas) | Web | Mobile | Testes automatizados |
|---|---|---|---|---|---|---|---|
| RF-001 | Cadastro de usuários (feito pela administração) | — | Implementado | `POST /users` · `routes/userRoutes.ts` | `Users/UserFormModal.tsx` | — | `users.test.ts` |
| RF-002 | Login | Parcial → **Implementado** | Implementado | `POST /auth/login`, `/auth/refresh`, `/auth/logout` · `routes/authRoutes.ts` | `Login.tsx` | `LoginScreen.tsx` | `auth.test.ts`, `revocation.test.ts`, `sessionClients.test.ts`, `clientRefresh.test.ts` |
| RF-003 | Administração gerencia usuários | — | Implementado | `GET/PUT/DELETE /users` · `routes/userRoutes.ts` | `Users/UsersList.tsx` | `ProfileScreen.tsx` (próprio perfil) | `users.test.ts`, `updates.test.ts` |
| RF-004 | Publicação de avisos pela administração | — | Implementado | `POST /notices` (ADMIN e síndica) · `routes/noticeRoutes.ts` | `Notices/NoticeFormModal.tsx` | — | `notices.test.ts` |
| RF-005 | Moradores visualizam os avisos | Parcial → **Implementado** | Implementado | `GET /notices`, `POST /notices/:id/read` | `Notices/NoticesList.tsx` | `NoticesScreen.tsx` | `notices.test.ts` |
| RF-006 | Autenticação de administradores | — | Implementado | `middlewares/authMiddleware.ts`, `middlewares/roleMiddleware.ts`, `lib/access.ts` | acesso ao painel (`web/src/lib/access.ts`) | — | `auth.test.ts`, `revocation.test.ts`, `securityHardening.test.ts` |
| RF-007 | Recuperação de senha | Em revisão → **Implementado** | Implementado | `POST /auth/forgot-password`, `POST /auth/reset-password` | `ForgotPassword.tsx`, `ResetPassword.tsx` | `ForgotPasswordScreen.tsx` | `auth.test.ts`, `mailer.test.ts`, `mailConfig.test.ts`, `securityHardening.test.ts` |
| RF-008 | Painel administrativo com indicadores | — | Implementado | `GET /reports/occupancy` e listagens | `Dashboard.tsx` | — | `reports.test.ts` |
| RF-009 | Operações de gerenciamento de usuários (RF-003) | — | Implementado | ver RF-003 | ver RF-003 | — | `users.test.ts`, `updates.test.ts` |
| RF-010 | Gerenciamento de unidades | — | Implementado | `/units` · `routes/unitRoutes.ts` | `Units/UnitsList.tsx` | — | `units.test.ts` |
| RF-011 | Gerenciamento de comunicados | Parcial → **Implementado** | Implementado | `PUT/DELETE /notices/:id` (autoria verificada) | `Notices/NoticesList.tsx` | — | `notices.test.ts`, `updates.test.ts` |
| RF-012 | Gerenciamento de eventos | Parcial → **Implementado** | Implementado | `/events` · `routes/eventRoutes.ts` | `Events/EventsList.tsx` | `EventsScreen.tsx` | `events.test.ts` |
| RF-013 | Votações para moradores | Parcial → **Implementado** | Implementado | `/votings` · `routes/votingRoutes.ts` | `Votings/VotingsList.tsx` | `VotingsScreen.tsx` | `votings.test.ts` |
| RF-014 | Áreas comuns | Era "vagas e veículos" | Implementado | `/common-areas` · `routes/commonAreaRoutes.ts` | `CommonAreas/CommonAreasList.tsx` | dentro de `ReservationsScreen.tsx` | `commonAreas.test.ts` |
| RF-015 | Reservas com aprovação | Era "pets" | Implementado | `/reservations` (+ `/:id/approve`, `/:id/reject`) | `Reservations/ReservationsList.tsx` | `ReservationsScreen.tsx` | `reservations.test.ts` |
| RF-016 | Vagas de estacionamento | Era "central de notificações" | Implementado | `/parking-spots` · `routes/parkingSpotRoutes.ts` | `ParkingSpots/ParkingSpotsList.tsx` | — | `parkingSpots.test.ts`, `parkingSpots.integration.test.ts` |
| RF-017 | Fornecedores | não existia | Implementado (PR #50) | `/suppliers` · `routes/supplierRoutes.ts` | `Suppliers/SuppliersList.tsx` | `SuppliersScreen.tsx` | `suppliers.test.ts`, `web/src/lib/lib.test.ts` |
| RF-018 | Cobranças condominiais (Pix) | não existia | Implementado | `/invoices` · `routes/invoiceRoutes.ts` | `Invoices/InvoicesList.tsx` | `InvoicesScreen.tsx`, `InvoiceDetailScreen.tsx` | `payments.integration.test.ts`, `paymentDomain.test.ts`, `invoiceDate.test.ts`, `selectors.test.ts` |
| RF-019 | Ocorrências | não existia | Implementado | `/incidents` · `routes/incidentRoutes.ts` | `Incidents/IncidentsList.tsx` | `IncidentsScreen.tsx` | `incidents.test.ts` |
| RF-020 | Relatórios gerenciais com gráficos | não existia | Implementado | `/reports/occupancy`, `/charges-summary`, `/incidents`, `/reservations` | `Reports.tsx` | — | `reports.test.ts`, `reports.integration.test.ts` |

## Itens do Word que ficaram sem número no plano

Os números antigos RF-014 a RF-016 do Word foram reaproveitados pelo plano. As funcionalidades continuam no sistema e precisam de um número novo no documento (sugestão: RF-021 em diante).

| Sugestão | Requisito | No Word | Status | API | Web | Mobile | Testes |
|---|---|---|---|---|---|---|---|
| RF-021 | Veículos das unidades | RF-014 (parte "veículos") | Implementado | `/vehicles` | `Vehicles/VehiclesList.tsx` | `VehiclesPetsScreen.tsx` | `vehicles.test.ts`, `vehicles.integration.test.ts` |
| RF-022 | Animais de estimação | RF-015 | Implementado | `/pets` | `Pets/PetsList.tsx` | `VehiclesPetsScreen.tsx` | `pets.test.ts`, `pets.integration.test.ts` |
| RF-023 | Central de notificações do morador | RF-016 | Implementado | `/notifications` | — | `NotificationsScreen.tsx` | `notifications.test.ts`, `notificationClients.test.ts` |
| RF-024 | Notificações push no celular | não existia (Mês 5 do plano) | Implementado (PR #51); entrega real depende da configuração do Expo | `POST/DELETE /notifications/push-token` + disparos | — | registro no login (`services/pushService.ts`) | `push.test.ts`, `mobile/src/utils/pushRegistration.test.cjs` |

## Critério de pronto (Definition of Done do plano)

Todo módulo da tabela cumpre os cinco critérios do plano, com uma exceção listada abaixo:

1. **Backend com validação Zod:** toda rota POST/PUT/PATCH e toda rota com `:id` passa pelo `validate()`. Isso é verificado automaticamente por `securityHardening.test.ts`.
2. **Testes automatizados:** veja a coluna "Testes". A CI exige no mínimo 70% de cobertura de linhas nos serviços e repositórios; o último resultado foi cerca de 86%.
3. **Frontend funcional:** colunas Web e Mobile.
4. **CI verde:** `.github/workflows/ci.yml` (API com MySQL, web e tipos do mobile).
5. **Swagger:** `api/docs/openapi.yaml`, publicado em `/api/docs`. Todos os módulos das tabelas acima têm rotas documentadas.

**Exceção:** RF-024 (push) está pronto no código, mas a entrega no celular só funciona depois que o projeto for configurado na conta Expo (`projectId` e credenciais FCM). Os passos estão em `docs/demo-local.md`.

## Segurança

Checklist final do Mês 5, com evidências: `docs/seguranca/checklist-mes5.md` (PR #52).
