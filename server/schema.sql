-- 1. Enable pgvector
create extension if not exists vector;

-- 2. Documents table (matches your INSERT INTO documents (filename))
create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  filename text not null,
  storage_path text, -- we will add Supabase Storage upload next so the frontend can open the PDF
  created_at timestamptz default now()
);

-- 3. Document chunks table (768 dimensions for Gemini text-embedding-004)
create table if not exists document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references documents(id) on delete cascade,
  page_number int not null,
  content text not null,
  embedding vector(768)
);

-- 4. Vector similarity index (HNSW works even when the table starts empty!)
create index if not exists document_chunks_embedding_idx
  on document_chunks using hnsw (embedding vector_cosine_ops);
