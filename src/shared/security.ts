/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 20;

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/g;
const DANGEROUS_CHARS_REGEX = /[<>"'`]/g;
const EXTRA_WHITESPACE_REGEX = /\s+/g;
const ALLOWED_NICKNAME_REGEX = /[^\p{L}\p{N}_\-.\s]/gu;

export function sanitizeNickname(input: unknown, fallback = 'Snake'): string {
  const raw = String(input ?? '')
    .normalize('NFKC')
    .replace(CONTROL_CHARS_REGEX, '')
    .replace(DANGEROUS_CHARS_REGEX, '')
    .replace(EXTRA_WHITESPACE_REGEX, ' ')
    .trim();

  const safe = raw.replace(ALLOWED_NICKNAME_REGEX, '').trim().slice(0, NICKNAME_MAX_LENGTH);

  if (safe.length < NICKNAME_MIN_LENGTH) {
    return fallback;
  }

  return safe;
}

export function sanitizeAvatarUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  if (!value || value.length > 2048) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}
