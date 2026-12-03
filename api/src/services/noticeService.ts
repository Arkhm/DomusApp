import { unitRepository } from '../repositories/unitRepository';
import { updateNoticeSchema } from '../schemas/updateSchemas';
import { UpdateActor, requireEditor, isSyndic, hasPanelAccess } from '../lib/access';
import { noticeRepository } from '../repositories/noticeRepository';
import { userRepository } from '../repositories/userRepository';
import { HttpError } from '../lib/httpError';
import { pushService } from './pushService';

const VALID_STATUS = new Set(['DRAFT', 'PUBLISHED']);
const VALID_PRIORITY = new Set(['NORMAL', 'URGENT']);

export const noticeService = {
  async update(id: string, input: unknown, actor: UpdateActor) {
    requireEditor(actor, isSyndic(actor));
    const data = updateNoticeSchema.parse(input);
    const record = await noticeRepository.findById(id);
    if (!record) throw new HttpError(404, 'Registro não encontrado.');
    requireEditor(actor, isSyndic(actor) && record.authorId === actor.id);
    const targetType = data.targetType ?? record.targetType;
    const targetUnitId = data.targetUnitId !== undefined ? data.targetUnitId : record.targetUnitId;
    if (targetType === 'UNIT' && (!targetUnitId || !await unitRepository.findById(targetUnitId))) {
      throw new HttpError(400, 'Informe uma unidade existente para o destinatário.');
    }
    if (data.targetType !== undefined || data.targetUnitId !== undefined) {
      data.targetUnitId = targetType === 'ALL' ? null : targetUnitId;
    }
    const updated = await noticeRepository.update(id, data);
    // shortcut: publicações concorrentes podem repetir o push; mover a detecção para a transação se a entrega precisar ser única.
    if (record.status !== 'PUBLISHED' && data.status === 'PUBLISHED' && updated.status === 'PUBLISHED') {
      void pushService.notifyNotice(updated);
    }
    return updated;
  },

  async create(data: {
    title: string;
    content: string;
    targetType?: string;
    targetUnitId?: string;
    authorId: string;
    status?: string;
    priority?: string;
  }) {
    if (!data.title || !data.content) {
      throw new Error('Título e conteúdo são obrigatórios para criar um aviso.');
    }

    if (!data.targetType) {
      data.targetType = 'ALL';
    }

    if (data.status && !VALID_STATUS.has(data.status)) {
      throw new Error('Status inválido. Use DRAFT ou PUBLISHED.');
    }
    if (data.priority && !VALID_PRIORITY.has(data.priority)) {
      throw new Error('Prioridade inválida. Use NORMAL ou URGENT.');
    }

    if (!data.status) data.status = 'PUBLISHED';
    if (!data.priority) data.priority = 'NORMAL';

    const notice = await noticeRepository.create(data);
    if (notice.status === 'PUBLISHED') void pushService.notifyNotice(notice);
    return notice;
  },

  async listForUser(userId: string, _role: string) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new Error('Usuário não encontrado.');
    }

    // Todos os usuários do painel (admin, funcionário, síndica) recebem a
    // visão completa: tudo, incluindo rascunhos, com contadores de leitura.
    if (hasPanelAccess(user)) {
      const notices = await noticeRepository.findAll();
      return await Promise.all(
        notices.map(async (n: any) => ({
          ...n,
          readCount: n._count?.readBy ?? 0,
          totalAddressees: await noticeRepository.countAddressees({
            targetType: n.targetType,
            targetUnitId: n.targetUnitId,
          }),
          _count: undefined,
        }))
      );
    }

    // Codepath dormente: morador comum não usa o painel hoje, mas o endpoint
    // continua respondendo a visão filtrada caso um app/canal externo o consuma.
    const notices = await noticeRepository.findForUser(userId, user.unitId);
    return notices.map((n: any) => {
      const isRead = Array.isArray(n.readBy) && n.readBy.length > 0;
      const { readBy, ...rest } = n;
      return { ...rest, isRead };
    });
  },

  async delete(id: string, userId: string, userRole: string) {
    const notice = await noticeRepository.findById(id);

    if (!notice) {
      throw new Error('Aviso não encontrado.');
    }

    if (notice.authorId !== userId && userRole !== 'ADMIN') {
      throw new Error('Você não tem permissão para apagar este aviso.');
    }

    await noticeRepository.delete(id);
    return { message: 'Aviso removido com sucesso.' };
  },

  async markAsRead(noticeId: string, userId: string) {
    const notice = await noticeRepository.findById(noticeId);
    if (!notice) {
      throw new Error('Aviso não encontrado.');
    }
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new Error('Usuário não encontrado.');
    }
    // Mesma regra de visibilidade do findForUser: morador só lê aviso
    // publicado para todos ou para a própria unidade.
    const isAddressee = notice.status === 'PUBLISHED' &&
      (notice.targetType === 'ALL' || (notice.targetType === 'UNIT' && notice.targetUnitId === user.unitId));
    if (!isAddressee && !hasPanelAccess(user)) {
      throw new HttpError(403, 'Você não tem acesso a este aviso.');
    }
    await noticeRepository.markAsRead(noticeId, userId);
    return { message: 'Marcado como lido.' };
  },
};
