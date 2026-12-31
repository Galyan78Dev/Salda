export type AutoLockTimer = 'on_hide' | '1m' | '5m' | 'never';

export interface PinSecurityConfig {
  enabled: boolean;
  pinHash: string;
  salt: string;
  length: number; // 4..6
  autoLock: AutoLockTimer;
  maskAmountsOnUnlock: boolean;
}

const PIN_CONFIG_KEY = 'salda_pin_security_v1';

export const DEFAULT_PIN_CONFIG: PinSecurityConfig = {
  enabled: false,
  pinHash: '',
  salt: '',
  length: 4,
  autoLock: '5m',
  maskAmountsOnUnlock: false,
};

export function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export async function createPinConfig(
  pin: string,
  options: { autoLock: AutoLockTimer; maskAmountsOnUnlock: boolean }
): Promise<PinSecurityConfig> {
  if (!isValidPinFormat(pin)) {
    throw new Error('El PIN debe tener entre 4 y 6 dígitos numéricos.');
  }
  const salt = generateSaltHex();
  const pinHash = await hashPinWithSalt(pin, salt);
  return {
    enabled: true,
    pinHash,
    salt,
    length: pin.length,
    autoLock: options.autoLock,
    maskAmountsOnUnlock: options.maskAmountsOnUnlock,
  };
}

export async function verifyPinAgainstConfig(
  pin: string,
  config: PinSecurityConfig
): Promise<boolean> {
  if (!config.enabled || !config.pinHash || !config.salt) return true;
  if (!isValidPinFormat(pin)) return false;
  const candidate = await hashPinWithSalt(pin, config.salt);
  return candidate === config.pinHash;
}

export function getAutoLockMs(timer: AutoLockTimer): number | null {
  switch (timer) {
    case 'on_hide':
      return 0;
    case '1m':
      return 60 * 1000;
    case '5m':
      return 5 * 60 * 1000;
    case 'never':
    default:
      return null;
  }
}

export function loadPinConfig(): PinSecurityConfig {
  try {
    const raw = localStorage.getItem(PIN_CONFIG_KEY);
    if (!raw) return DEFAULT_PIN_CONFIG;
    const parsed = JSON.parse(raw) as Partial<PinSecurityConfig>;
    return {
      ...DEFAULT_PIN_CONFIG,
      ...parsed,
      enabled: Boolean(parsed.enabled && parsed.pinHash && parsed.salt),
    };
  } catch {
    return DEFAULT_PIN_CONFIG;
  }
}

export function savePinConfig(config: PinSecurityConfig): void {
  try {
    localStorage.setItem(PIN_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function clearPinConfig(): void {
  try {
    localStorage.removeItem(PIN_CONFIG_KEY);
  } catch {
    // ignore storage errors
  }
}
