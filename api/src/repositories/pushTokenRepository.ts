import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { RegisterPushTokenInput } from '../schemas/pushTokenSchema';

export const pushTokenRepository = {
  async register(userId: string, { token, platform }: RegisterPushTokenInput) {
    const upsert = () => prisma.pushToken.upsert({
      where: { token }, create: { token, platform, userId }, update: { platform, userId },
    });
    try {
      await upsert();
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
      await upsert();
    }
  },
  remove: (userId: string, token: string) => prisma.pushToken.deleteMany({ where: { userId, token } }),
  findActiveTokens: (userIds: string[]) => prisma.pushToken.findMany({
    where: { userId: { in: userIds }, user: { status: 'ACTIVE' } },
    select: { id: true, userId: true, updatedAt: true, token: true },
  }),
  findNoticeRecipients: (authorId: string, targetUnitId?: string) => prisma.user.findMany({
    where: { status: 'ACTIVE', id: { not: authorId }, unitId: targetUnitId },
    select: { id: true },
  }),
  removeInvalid: (records: { id: string; userId: string; updatedAt: Date }[]) =>
    prisma.pushToken.deleteMany({ where: { OR: records } }),
};
