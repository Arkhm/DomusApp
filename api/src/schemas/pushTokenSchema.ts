import { z } from 'zod';

export const removePushTokenSchema = z.object({
  token: z.string().max(255).regex(/^Expo(nent)?PushToken\[[^\]]+\]$/, 'Informe um token Expo Push válido.'),
});
export const registerPushTokenSchema = removePushTokenSchema.extend({
  platform: z.enum(['android', 'ios'], { error: 'Use android ou ios.' }),
});

export type RegisterPushTokenInput = z.infer<typeof registerPushTokenSchema>;
