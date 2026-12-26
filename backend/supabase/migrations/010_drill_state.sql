-- Migration 010: Interview Drill State
-- Stores each user's interview drill data as a single JSON document.

CREATE TABLE IF NOT EXISTS public.drill_state (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.drill_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own drill state" ON public.drill_state
    FOR ALL USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
