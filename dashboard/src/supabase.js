import { createClient } from '@supabase/supabase-js';

const url = process.env.REACT_APP_SUPABASE_URL;
const key = process.env.REACT_APP_SUPABASE_PUBLISHABLE_KEY;
const productionRef = 'uxajpjxypltpqnleapis';
// Safety brake: until the approved cutover, this branch never connects to v1 production.
export const configError = !url || !key ? 'Development environment is not configured.' :
  url.includes(productionRef) ? 'Production connections are disabled in YTTrack 2.0 development.' : null;
export const supabase = configError ? null : createClient(url, key, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
