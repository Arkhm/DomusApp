export type PushSkipReason = 'unsupported-platform' | 'not-physical-device' | 'missing-project-id';

export function resolvePushProjectId(expoExtraProjectId: unknown, easProjectId: unknown): string | null {
  for (const candidate of [expoExtraProjectId, easProjectId]) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return null;
}

export function getPushSkipReason(input: {
  isDevice: boolean;
  platform: string;
  projectId: string | null;
}): PushSkipReason | null {
  if (input.platform !== 'android' && input.platform !== 'ios') {
    return 'unsupported-platform';
  }
  if (!input.isDevice) {
    return 'not-physical-device';
  }
  if (!input.projectId) {
    return 'missing-project-id';
  }
  return null;
}

export function isPushPermissionGranted(status: string | null | undefined): boolean {
  return status === 'granted';
}
