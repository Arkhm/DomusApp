export type PushSource = { type: 'NOTICE' | 'RESERVATION' | 'INCIDENT' | 'INVOICE'; sourceId: string };

const SOURCE_ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/;

/** Valida e normaliza o payload recebido em notificações push antes de consultar a API. */
export function parsePushData(data: unknown): PushSource | null {
  if (
    typeof data !== 'object' ||
    data === null ||
    Array.isArray(data) ||
    Object.prototype.toString.call(data) !== '[object Object]'
  ) {
    return null;
  }

  const record = data as Record<string, unknown>;
  const { type, sourceId } = record;

  if (type !== 'NOTICE' && type !== 'RESERVATION' && type !== 'INCIDENT' && type !== 'INVOICE') return null;
  if (typeof sourceId !== 'string' || !SOURCE_ID_PATTERN.test(sourceId)) return null;

  return { type, sourceId };
}
