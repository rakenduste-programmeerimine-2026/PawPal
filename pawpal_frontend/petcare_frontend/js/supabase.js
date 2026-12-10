import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../env.js';

export const supabase = SUPABASE_URL && SUPABASE_ANON_KEY
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

// supabase-js's getSession() can occasionally hang (never resolve or reject)
// if an earlier call left its internal session lock unreleased, e.g. after a
// page navigation while a previous getSession() call was still in flight.
// Without a timeout, every page that awaits it (header.js, guard.js) is
// stuck showing "Loading..." forever with no error to react to.
const SESSION_TIMEOUT_MS = 5000;

export async function getSession() {
  if (!supabase) return null;
  const timeout = new Promise((resolve) => setTimeout(() => resolve({ timedOut: true }), SESSION_TIMEOUT_MS));
  const result = await Promise.race([supabase.auth.getSession(), timeout]);
  if (result.timedOut) return null;
  const { data, error } = result;
  if (error) throw error;
  return data.session;
}
