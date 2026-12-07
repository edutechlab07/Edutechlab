-- =====================================================================
-- Migration 0027: Direct School UPI / QR Fee Collection & Approval Queue
-- =====================================================================

-- 1. Add Direct School UPI / QR / Bank settings columns to organization_settings
ALTER TABLE public.organization_settings
  ADD COLUMN IF NOT EXISTS fee_upi_id TEXT,
  ADD COLUMN IF NOT EXISTS fee_upi_name TEXT,
  ADD COLUMN IF NOT EXISTS fee_qr_url TEXT,
  ADD COLUMN IF NOT EXISTS fee_bank_details TEXT,
  ADD COLUMN IF NOT EXISTS fee_payment_instructions TEXT;

-- 2. Create fee_payment_requests table for parent-submitted UPI / Bank payment proofs
CREATE TABLE IF NOT EXISTS public.fee_payment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  utr_number TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'upi_qr',
  screenshot_url TEXT,
  note TEXT,
  paid_on DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  receipt_id UUID REFERENCES public.fee_payments(id) ON DELETE SET NULL,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fee_payment_requests_org_status
  ON public.fee_payment_requests(organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_fee_payment_requests_student
  ON public.fee_payment_requests(student_id, created_at DESC);

-- Enable Row Level Security
ALTER TABLE public.fee_payment_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "fee_payment_requests same org" ON public.fee_payment_requests;
CREATE POLICY "fee_payment_requests same org" ON public.fee_payment_requests
  FOR ALL
  USING (organization_id = public.user_org_id())
  WITH CHECK (organization_id = public.user_org_id());

DROP POLICY IF EXISTS "platform admin full access fee_payment_requests" ON public.fee_payment_requests;
CREATE POLICY "platform admin full access fee_payment_requests" ON public.fee_payment_requests
  FOR ALL
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
