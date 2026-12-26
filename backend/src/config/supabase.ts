import { createClient } from '@supabase/supabase-js';
import { config } from './env';

// Admin client — uses service key; RLS is bypassed.
// Auth-level access control is handled by middleware before reaching services.

const supabaseUrl = config.supabaseUrl;
const supabaseKey = config.supabaseKey;

// Wrap fetch with a timeout so Supabase network failures fail fast (not 75s TCP timeout on Windows)
function fetchWithTimeout(url: RequestInfo | URL, options?: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    return (globalThis.fetch as typeof fetch)(url as RequestInfo, {
        ...options,
        signal: controller.signal,
    }).finally(() => clearTimeout(timer));
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
    global: { fetch: fetchWithTimeout },
});
