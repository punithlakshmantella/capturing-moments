/**
 * @fileoverview Local demo Authentication service backed by IndexedDB + Web Crypto.
 * Designed with clean service boundaries so Firebase Auth can replace it later.
 */

import { STORES, dbGet, dbGetAll, dbGetByIndex, dbPut } from '../db/indexeddb.js';
import { getSession, setSession, clearSession } from '../db/localstorage.js';
import { setState, emit } from '../core/store.js';
import { sanitizeText } from '../utils/sanitize.js';
import { isValidEmail } from '../utils/validate.js';
import { generateSalt, hashSecret, verifySecret } from '../utils/crypto.js';
import { generateId } from './media.service.js';
import { getRecordCounts } from './system.service.js';

export const SECURITY_QUESTIONS = [
  'What was the name of your favorite childhood place?',
  'What city were you in when you took your favorite photo?',
  'What is the name of your first pet or companion?'
];

/**
 * Strips sensitive hash fields from a user record before exposing to UI state.
 * @param {Record<string, any> | null} user
 */
export function toPublicUser(user) {
  if (!user) return null;
  const { passwordHash, salt, securityAnswerHash, securityAnswerSalt, ...safe } = user;
  return safe;
}

/**
 * Claims any legacy 'local-default' records created prior to first account registration.
 * @param {string} userId
 */
async function claimDefaultRecordsForUser(userId) {
  const storesToClaim = [STORES.MEMORIES, STORES.DIARY, STORES.MEDIA];
  for (const storeName of storesToClaim) {
    const records = await dbGetAll(storeName);
    for (const rec of records) {
      if (rec.userId === 'local-default') {
        await dbPut(storeName, { ...rec, userId });
      }
    }
  }
}

/**
 * Restores an existing local demo session on app startup.
 */
export async function restoreSession() {
  const session = getSession();
  if (!session?.userId) {
    setState({ session: null, currentUser: null });
    return null;
  }

  const user = await dbGet(STORES.USERS, session.userId);
  if (!user) {
    clearSession();
    setState({ session: null, currentUser: null });
    return null;
  }

  const publicUser = toPublicUser(user);
  setState({ session, currentUser: publicUser });
  return publicUser;
}

/**
 * Registers a new local demo user account.
 * @param {{ name: string, email: string, password: string, confirmPassword: string, securityQuestion: string, securityAnswer: string }} input
 */
export async function registerUser(input) {
  const name = sanitizeText(input.name, 80);
  const email = sanitizeText(input.email, 120).toLowerCase();
  const password = String(input.password || '');
  const confirmPassword = String(input.confirmPassword || '');
  const securityQuestion = sanitizeText(input.securityQuestion, 160);
  const securityAnswer = sanitizeText(input.securityAnswer, 120).toLowerCase();

  /** @type {Record<string, string>} */
  const errors = {};
  if (name.length < 2) errors.name = 'validation.nameRequired';
  if (!isValidEmail(email)) errors.email = 'validation.emailInvalid';
  if (password.length < 6) errors.password = 'validation.passwordLength';
  if (password !== confirmPassword) errors.confirmPassword = 'validation.passwordMismatch';
  if (!securityQuestion) errors.securityQuestion = 'validation.securityQuestionRequired';
  if (securityAnswer.length < 2) errors.securityAnswer = 'validation.securityAnswerRequired';

  if (Object.keys(errors).length > 0) {
    const err = new Error('Validation failed');
    err.validationErrors = errors;
    throw err;
  }

  const existing = await dbGetByIndex(STORES.USERS, 'email', email);
  if (existing.length > 0) {
    const err = new Error('Email already registered');
    err.validationErrors = { email: 'validation.emailTaken' };
    throw err;
  }

  const salt = generateSalt();
  const passwordHash = await hashSecret(password, salt);
  const securityAnswerSalt = generateSalt();
  const securityAnswerHash = await hashSecret(securityAnswer, securityAnswerSalt);

  const now = new Date().toISOString();
  const userRecord = {
    id: generateId('usr'),
    name,
    email,
    passwordHash,
    salt,
    securityQuestion,
    securityAnswerHash,
    securityAnswerSalt,
    bio: '',
    avatarMediaId: null,
    createdAt: now,
    updatedAt: now
  };

  await dbPut(STORES.USERS, userRecord);
  await claimDefaultRecordsForUser(userRecord.id);

  setSession(userRecord.id);
  const publicUser = toPublicUser(userRecord);
  const counts = await getRecordCounts();
  setState({ session: getSession(), currentUser: publicUser, dbCounts: counts });
  emit('auth:changed', publicUser);
  return publicUser;
}

/**
 * Signs in an existing local demo user.
 * @param {{ email: string, password: string }} input
 */
export async function loginUser(input) {
  const email = sanitizeText(input.email, 120).toLowerCase();
  const password = String(input.password || '');

  /** @type {Record<string, string>} */
  const errors = {};
  if (!isValidEmail(email)) errors.email = 'validation.emailInvalid';
  if (!password) errors.password = 'validation.passwordRequired';

  if (Object.keys(errors).length > 0) {
    const err = new Error('Validation failed');
    err.validationErrors = errors;
    throw err;
  }

  const matches = await dbGetByIndex(STORES.USERS, 'email', email);
  const user = matches[0];
  if (!user || !(await verifySecret(password, user.salt, user.passwordHash))) {
    const err = new Error('Invalid credentials');
    err.validationErrors = { password: 'validation.invalidCredentials' };
    throw err;
  }

  setSession(user.id);
  const publicUser = toPublicUser(user);
  const counts = await getRecordCounts();
  setState({ session: getSession(), currentUser: publicUser, dbCounts: counts });
  emit('auth:changed', publicUser);
  return publicUser;
}

/**
 * Looks up a user's security question by email for local demo password reset.
 * @param {string} email
 * @returns {Promise<string | null>}
 */
export async function getSecurityQuestionForEmail(email) {
  const cleanEmail = sanitizeText(email, 120).toLowerCase();
  if (!isValidEmail(cleanEmail)) return null;
  const matches = await dbGetByIndex(STORES.USERS, 'email', cleanEmail);
  return matches[0]?.securityQuestion || null;
}

/**
 * Resets a local demo user's password after verifying their security answer.
 * @param {{ email: string, securityAnswer: string, newPassword: string, confirmPassword: string }} input
 */
export async function resetPassword(input) {
  const email = sanitizeText(input.email, 120).toLowerCase();
  const answer = sanitizeText(input.securityAnswer, 120).toLowerCase();
  const newPassword = String(input.newPassword || '');
  const confirmPassword = String(input.confirmPassword || '');

  /** @type {Record<string, string>} */
  const errors = {};
  if (!isValidEmail(email)) errors.email = 'validation.emailInvalid';
  if (!answer) errors.securityAnswer = 'validation.securityAnswerRequired';
  if (newPassword.length < 6) errors.newPassword = 'validation.passwordLength';
  if (newPassword !== confirmPassword) errors.confirmPassword = 'validation.passwordMismatch';

  if (Object.keys(errors).length > 0) {
    const err = new Error('Validation failed');
    err.validationErrors = errors;
    throw err;
  }

  const matches = await dbGetByIndex(STORES.USERS, 'email', email);
  const user = matches[0];
  if (!user) {
    const err = new Error('Account not found');
    err.validationErrors = { email: 'validation.accountNotFound' };
    throw err;
  }

  const answerOk = await verifySecret(answer, user.securityAnswerSalt, user.securityAnswerHash);
  if (!answerOk) {
    const err = new Error('Incorrect security answer');
    err.validationErrors = { securityAnswer: 'validation.securityAnswerWrong' };
    throw err;
  }

  const salt = generateSalt();
  const passwordHash = await hashSecret(newPassword, salt);

  await dbPut(STORES.USERS, {
    ...user,
    salt,
    passwordHash,
    updatedAt: new Date().toISOString()
  });

  return true;
}

/**
 * Signs out the active local demo user.
 */
export function logoutUser() {
  clearSession();
  setState({ session: null, currentUser: null });
  emit('auth:changed', null);
}
