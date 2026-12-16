import { z } from 'zod';
import { logger } from '../lib/logger';
import { pushTokenRepository } from '../repositories/pushTokenRepository';

type PushMessage = {
  title: string;
  body: string;
  data: { type: 'NOTICE' | 'RESERVATION' | 'INCIDENT' | 'INVOICE'; sourceId: string };
};
type NoticeAudience = { id: string; title: string; authorId: string; targetType: string; targetUnitId: string | null };

const ticketResponse = z.object({
  data: z.array(z.object({
    status: z.enum(['ok', 'error']),
    details: z.object({ error: z.string().optional() }).optional(),
  })),
});
const batchSize = 100;
const pushEnabled = () => process.env.PUSH_ENABLED === 'true';

export const pushService = {
  register: pushTokenRepository.register,
  remove: pushTokenRepository.remove,

  async notifyNotice(notice: NoticeAudience) {
    if (!pushEnabled()) return;
    if (notice.targetType !== 'ALL' && (notice.targetType !== 'UNIT' || !notice.targetUnitId)) return;
    try {
      const recipients = await pushTokenRepository.findNoticeRecipients(
        notice.authorId, notice.targetType === 'UNIT' ? notice.targetUnitId! : undefined,
      );
      await pushService.notifyUsers(recipients.map(user => user.id), {
        title: 'Novo comunicado',
        body: notice.title,
        data: { type: 'NOTICE', sourceId: notice.id },
      });
    } catch {
      logger.warn({ code: 'PUSH_RECIPIENTS' }, 'Falha ao consultar destinatários do comunicado.');
    }
  },

  async notifyUsers(userIds: string[], message: PushMessage) {
    if (!pushEnabled() || userIds.length === 0) return;
    try {
      const tokens = await pushTokenRepository.findActiveTokens(userIds);
      const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
      if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;

      for (let offset = 0; offset < tokens.length; offset += batchSize) {
        const batch = tokens.slice(offset, offset + batchSize);
        try {
          const result = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST', headers, signal: AbortSignal.timeout(10_000),
            body: JSON.stringify(batch.map(record => ({ to: record.token, ...message }))),
          });
          if (!result.ok) {
            logger.warn({ code: 'EXPO_HTTP', status: result.status, count: batch.length }, 'Envio push recusado.');
            continue;
          }
          const parsed = ticketResponse.safeParse(await result.json());
          if (!parsed.success || parsed.data.data.length !== batch.length) {
            logger.warn({ code: 'EXPO_TICKET_FORMAT', count: batch.length }, 'Resposta inválida do Expo Push.');
            continue;
          }
          const rejected = parsed.data.data.filter(ticket => ticket.status === 'error').length;
          if (rejected) logger.warn({ code: 'EXPO_TICKET_ERROR', count: rejected }, 'Notificações push recusadas.');
          // shortcut: a limpeza usa os tickets imediatos; consultar também os recibos quando a entrega precisar ser rastreada.
          const invalid = batch.flatMap(({ id, userId, updatedAt }, i) => {
            const ticket = parsed.data.data[i];
            return ticket?.status === 'error' && ticket.details?.error === 'DeviceNotRegistered'
              ? [{ id, userId, updatedAt }] : [];
          });
          if (invalid.length) await pushTokenRepository.removeInvalid(invalid);
        } catch {
          logger.warn({ code: 'EXPO_BATCH', count: batch.length }, 'Falha ao processar o lote de notificações.');
        }
      }
    } catch {
      logger.warn({ code: 'PUSH_TOKENS', count: userIds.length }, 'Falha ao consultar dispositivos para notificações.');
    }
  },
};
