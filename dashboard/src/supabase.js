import { createClient } from '@supabase/supabase-js';
const url=process.env.REACT_APP_SUPABASE_URL;
const key=process.env.REACT_APP_SUPABASE_PUBLISHABLE_KEY;
export const configError=url!=='https://uxajpjxypltpqnleapis.supabase.co' || !key?.startsWith('sb_publishable_') ? 'Production dashboard is not configured.' : null;
export const supabase=configError?null:createClient(url,key,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
