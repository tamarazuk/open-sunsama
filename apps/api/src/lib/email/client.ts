/**
 * Resend email client and theme utilities.
 * In CF Workers, the API key is passed per-request rather than read from process.env.
 */
import { Resend } from 'resend';

// =============================================================================
// RESEND CLIENT
// =============================================================================

let resendClient: Resend | null = null;
let lastApiKey: string | undefined;

/**
 * Get or create the Resend client.
 * Re-creates if the API key changes (shouldn't happen in practice).
 */
export function getResend(apiKey?: string): Resend {
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not set');
  }
  if (!resendClient || lastApiKey !== apiKey) {
    resendClient = new Resend(apiKey);
    lastApiKey = apiKey;
  }
  return resendClient;
}

// =============================================================================
// THEME COLORS
// =============================================================================

export const THEME_COLOR_MAP: Record<string, string> = {
  ocean: '#3b82f6',
  forest: '#16a34a',
  sunset: '#f97316',
  lavender: '#8b5cf6',
  rose: '#ec4899',
  amber: '#eab308',
  slate: '#64748b',
  default: '#1f2937',
};

export function getThemeHexColor(colorTheme?: string): string {
  const defaultColor = '#3b82f6';
  if (!colorTheme) return defaultColor;
  return THEME_COLOR_MAP[colorTheme] ?? defaultColor;
}

// =============================================================================
// EMAIL CONFIGURATION HELPERS
// =============================================================================

export function getFromEmail(fromEmail?: string): string {
  return fromEmail || 'Open Sunsama <noreply@opensunsama.com>';
}

export function getFrontendUrl(frontendUrl?: string): string {
  return frontendUrl || 'http://localhost:3000';
}
