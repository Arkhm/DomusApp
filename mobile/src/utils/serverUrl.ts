const DEFAULT_PORT = '3333';
const SERVER_ADDRESS = /^(?:(https?):\/\/)?([a-z\d.-]+)(?::(\d{1,5}))?\/?$/i;
const HOST_LABEL = /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i;
const IPV4_PART = /^(?:0|[1-9]\d{0,2})$/;

/**
 * Normaliza o endereço informado para uso no cliente HTTP.
 * Aceita IP/host puro (adiciona http:// e :3333) ou URL http/https sem path,
 * query, fragmento ou credenciais. Retorna null quando o valor é inválido.
 */
export function normalizeServerUrl(input: string): string | null {
  // O URL nativo do React Native não valida a autoridade nem permite definir a porta.
  const match = SERVER_ADDRESS.exec(input.trim());
  if (!match) return null;

  const [, scheme, host, port] = match;
  const labels = host.split('.');
  if (host.length > 253 || !labels.every((label) => HOST_LABEL.test(label))) return null;
  if (/^\d+$|^0x[\da-f]+$/i.test(labels[labels.length - 1])) {
    const isIpv4 = labels.length === 4 && labels.every((label) => IPV4_PART.test(label) && Number(label) <= 255);
    if (!isIpv4) return null;
  }
  if (port && (Number(port) < 1 || Number(port) > 65535)) return null;

  const resolvedPort = port ? String(Number(port)) : scheme ? '' : DEFAULT_PORT;
  return `${(scheme ?? 'http').toLowerCase()}://${host.toLowerCase()}${resolvedPort ? `:${resolvedPort}` : ''}`;
}
