// Reemplaza estos dos valores con los de tu proyecto Supabase (Settings -> API)
const SUPABASE_URL = 'https://bqibidbzrtafxgrbfopy.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJxaWJpZGJ6cnRhZnhncmJmb3B5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4MjM4MzcsImV4cCI6MjEwMjM5OTgzN30.v931oFnfE-Rp1JZdaBXXIiA6noRvqQMMRMNkYdznC2Q';

let supabaseClient = null;
try {
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} catch (e) {
  console.error('Supabase no está configurado: reemplaza SUPABASE_URL y SUPABASE_ANON_KEY en js/supabaseClient.js', e);
}
