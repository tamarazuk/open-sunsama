/**
 * JWT utilities for Open Sunsama API
 * Uses jose library (Web Crypto API) for CF Workers compatibility.
 * All functions are async since jose uses Web Crypto internally.
 */

import { SignJWT, jwtVerify, decodeJwt } from 'jose';

export interface JwtPayload {
  userId: string;
  iat?: number;
  exp?: number;
}

/**
 * Encode the secret string to a Uint8Array for jose.
 */
function getSecretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

/**
 * Parse a duration string like '7d', '1h', '30m' into seconds.
 */
function parseDuration(duration: string): number {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 24 * 60 * 60; // default 7 days
  const value = parseInt(match[1]!, 10);
  switch (match[2]) {
    case 's': return value;
    case 'm': return value * 60;
    case 'h': return value * 60 * 60;
    case 'd': return value * 24 * 60 * 60;
    default: return 7 * 24 * 60 * 60;
  }
}

/**
 * Sign a JWT token for a user.
 * @param userId - The user ID to include in the token
 * @param secret - JWT secret from environment
 * @param expiresIn - Expiration duration string (e.g. '7d')
 */
export async function signToken(
  userId: string,
  secret: string,
  expiresIn = '7d'
): Promise<string> {
  const key = getSecretKey(secret);
  const seconds = parseDuration(expiresIn);

  return new SignJWT({ userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + seconds)
    .sign(key);
}

/**
 * Verify and decode a JWT token.
 * @param token - The JWT token to verify
 * @param secret - JWT secret from environment
 * @returns The decoded payload containing userId
 * @throws Error if token is invalid or expired
 */
export async function verifyToken(
  token: string,
  secret: string
): Promise<{ userId: string }> {
  const key = getSecretKey(secret);
  const { payload } = await jwtVerify(token, key);
  return { userId: payload.userId as string };
}

/**
 * Decode a JWT token without verification (for debugging).
 * @param token - The JWT token to decode
 * @returns The decoded payload or null if invalid
 */
export function decodeToken(token: string): JwtPayload | null {
  try {
    const decoded = decodeJwt(token);
    if (decoded && typeof decoded === 'object' && 'userId' in decoded) {
      return decoded as unknown as JwtPayload;
    }
    return null;
  } catch {
    return null;
  }
}
