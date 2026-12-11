-- 1. Enable pgvector
create extension if not exists vector;

-- 2. This app's own schema (the Supabase project is shared with other apps)
create schema if not exists smart_search;

-- 3. Documents table
create table if not exists smart_search.documents (
  id uuid primary key default gen_random_uuid(),
  filename text not null,
  storage_path text, -- we will add Supabase Storage upload next so the frontend can open the PDF
  created_at timestamptz default now()
);

-- 4. Document chunks table (768 dimensions, matching gemini-embedding-001 in server/ai/embeddings.js)
create table if not exists smart_search.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references smart_search.documents(id) on delete cascade,
  page_number int not null,
  content text not null,
  embedding vector(768)
);

-- 5. Vector similarity index (HNSW works even when the table starts empty!)
create index if not exists document_chunks_embedding_idx
  on smart_search.document_chunks using hnsw (embedding vector_cosine_ops);

-- Moving an existing install from the public schema (run once):
--   create schema if not exists smart_search;
--   alter table public.documents set schema smart_search;
--   alter table public.document_chunks set schema smart_search;
