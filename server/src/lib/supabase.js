import { createClient } from '@supabase/supabase-js';
import { AppError } from './errors.js';

const NO_SESSION = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

// supabase-js's fetch calls have no built-in timeout. If Supabase's own Auth
// API stalls (seen in this project — flaky schema/auth errors elsewhere),
// an unverified request hangs forever with no error, and so does every
// client waiting on it. Race it against a timeout instead.
const VERIFY_TOKEN_TIMEOUT_MS = 8000;

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Builds the ways the backend talks to Supabase:
// - verifyToken: checks a user's access token
// - forUser: a client acting as that user, so RLS still applies
// - anon: public, logged-out access (e.g. search)
// - admin: service role, bypasses RLS; only for system operations
export function createSupabase(config) {
  const anon = createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: NO_SESSION });

  const admin = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: NO_SESSION,
  });

  return {
    anon,
    admin,

    async verifyToken(token) {
      let data, error;
      try {
        ({ data, error } = await withTimeout(anon.auth.getUser(token), VERIFY_TOKEN_TIMEOUT_MS));
      } catch {
        throw new AppError(503, 'auth_service_unavailable', 'Could not reach the login service. Please try again.');
      }
      if (error || !data?.user) return null;
      return data.user;
    },

    forUser(token) {
      return createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: NO_SESSION,
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
    },
  };
}
