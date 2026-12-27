const DEVICE_ID_STORAGE_KEY = 'pya_device_id';

function generateRandomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `dev_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return `dev_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Browser-level persistent Device ID (paired with server HttpOnly cookie).
 * Note: This is a browser/device identifier, NOT a hardware MAC address.
 * Clearing browser storage or switching browsers resets the local copy.
 */
export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{16,128}$/.test(existing)) {
      return existing;
    }
    const created = generateRandomId();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return '';
  }
}

export function setStoredDeviceId(deviceId: string): void {
  try {
    if (/^[a-zA-Z0-9_-]{16,128}$/.test(deviceId)) {
      window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
    }
  } catch {
    // ignore storage errors
  }
}
