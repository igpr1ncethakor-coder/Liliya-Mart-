
// LILIYA MART - SUPABASE CONNECTION

const SUPABASE_URL = "https://gndcxryibnhjhqtjwbim.supabase.co";

const SUPABASE_ANON_KEY = "sb_publishable_pTEBJxCwnhgB3aphAOplDg_rBkyVDpo";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

window.supabaseClient = supabaseClient;
