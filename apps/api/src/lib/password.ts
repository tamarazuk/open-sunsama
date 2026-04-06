/**
 * Password hashing utilities for Open Sunsama API
 * Uses bcryptjs (pure JS) for secure password hashing.
 * bcryptjs is a drop-in replacement for native bcrypt, compatible with CF Workers.
 */

import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

/**
 * Hash a plaintext password
 * @param password - The plaintext password to hash
 * @returns Promise resolving to the hashed password
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

/**
 * Compare a plaintext password against a hash
 * @param password - The plaintext password to verify
 * @param hash - The stored hash to compare against
 * @returns Promise resolving to true if password matches
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
