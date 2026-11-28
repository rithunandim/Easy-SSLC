import { FIELD_LIMITS } from '../types';

const DEVICE_ID_STORAGE_KEY = 'easy_sslc_device_id';

function generateDeviceId(): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `dev_${randomPart}`.slice(0, FIELD_LIMITS.deviceId.max);
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (
      existing &&
      existing.length >= FIELD_LIMITS.deviceId.min &&
      existing.length <= FIELD_LIMITS.deviceId.max &&
      /^[a-zA-Z0-9_-]+$/.test(existing)
    ) {
      return existing;
    }
    const fresh = generateDeviceId();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return generateDeviceId();
  }
}

export function getDeviceLabel(): string {
  try {
    const ua = navigator.userAgent || '';
    let os = 'Device';
    if (/iPhone/i.test(ua)) os = 'iPhone';
    else if (/iPad/i.test(ua)) os = 'iPad';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/Mac OS X|Macintosh/i.test(ua)) os = 'Mac';
    else if (/Windows/i.test(ua)) os = 'Windows PC';
    else if (/Linux/i.test(ua)) os = 'Linux';

    let browser = 'Browser';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

    return `${browser} on ${os}`.slice(0, FIELD_LIMITS.deviceLabel.max);
  } catch {
    return 'Web Browser';
  }
}
