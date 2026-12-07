-- =====================================================================
-- Migration 0028: Bulk Class-Wise & One-Time Fees, Admit Card Datesheet,
--                 and Teacher & Staff Payroll (Paid Leave + Weekly Off)
-- =====================================================================

-- 1. Exam Subjects Datesheet & Timing Columns for Admit Cards
ALTER TABLE public.exam_subjects
  ADD COLUMN IF NOT EXISTS exam_date DATE,
  ADD COLUMN IF NOT EXISTS start_time TEXT,
  ADD COLUMN IF NOT EXISTS end_time TEXT,
  ADD COLUMN IF NOT EXISTS room_no TEXT;

-- 2. Student One-Time / Extra Fees (Admission, Exam, Annual, Bus, Uniform, etc.)
CREATE TABLE IF NOT EXISTS public.student_one_time_fees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  fee_type TEXT NOT NULL DEFAULT 'one_time',
  amount_due NUMERIC(12,2) NOT NULL CHECK (amount_due > 0),
  amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid')),
  due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  paid_on DATE,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_student_one_time_fees_org_student
  ON public.student_one_time_fees(organization_id, student_id, created_at DESC);

ALTER TABLE public.student_one_time_fees ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "student_one_time_fees same org" ON public.student_one_time_fees;
CREATE POLICY "student_one_time_fees same org" ON public.student_one_time_fees
  FOR ALL
  USING (organization_id = public.user_org_id())
  WITH CHECK (organization_id = public.user_org_id());

DROP POLICY IF EXISTS "platform admin full access student_one_time_fees" ON public.student_one_time_fees;
CREATE POLICY "platform admin full access student_one_time_fees" ON public.student_one_time_fees
  FOR ALL
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

ALTER TABLE public.fee_payments
  ADD COLUMN IF NOT EXISTS one_time_fee_id UUID REFERENCES public.student_one_time_fees(id) ON DELETE SET NULL;

-- 3. Teacher & Staff Payroll Profiles (Salary, Paid Leave Quota & Weekly Off Config)
CREATE TABLE IF NOT EXISTS public.payroll_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  teacher_id UUID REFERENCES public.teachers(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  employee_name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT 'Teacher',
  phone TEXT,
  monthly_salary NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (monthly_salary >= 0),
  paid_leaves_per_month INTEGER NOT NULL DEFAULT 1 CHECK (paid_leaves_per_month >= 0),
  weekly_off_days INTEGER[] NOT NULL DEFAULT '{0}'::INTEGER[],
  include_second_fourth_sat BOOLEAN NOT NULL DEFAULT false,
  upi_id TEXT,
  bank_details TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_payroll_profiles_org_teacher
  ON public.payroll_profiles(organization_id, teacher_id)
  WHERE teacher_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payroll_profiles_org_staff
  ON public.payroll_profiles(organization_id, profile_id)
  WHERE profile_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payroll_profiles_org
  ON public.payroll_profiles(organization_id, is_active);

ALTER TABLE public.payroll_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payroll_profiles same org" ON public.payroll_profiles;
CREATE POLICY "payroll_profiles same org" ON public.payroll_profiles
  FOR ALL
  USING (organization_id = public.user_org_id())
  WITH CHECK (organization_id = public.user_org_id());

DROP POLICY IF EXISTS "platform admin full access payroll_profiles" ON public.payroll_profiles;
CREATE POLICY "platform admin full access payroll_profiles" ON public.payroll_profiles
  FOR ALL
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- 4. Monthly Payroll Slips (Weekly Off & Paid Leave Protected Calculation)
CREATE TABLE IF NOT EXISTS public.payroll_slips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  payroll_profile_id UUID NOT NULL REFERENCES public.payroll_profiles(id) ON DELETE CASCADE,
  salary_month TEXT NOT NULL,
  employee_name TEXT NOT NULL,
  designation TEXT,
  base_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_days_in_month INTEGER NOT NULL DEFAULT 30,
  weekly_off_days_count INTEGER NOT NULL DEFAULT 4,
  holiday_days_count INTEGER NOT NULL DEFAULT 0,
  present_days NUMERIC(5,1) NOT NULL DEFAULT 0,
  leave_days NUMERIC(5,1) NOT NULL DEFAULT 0,
  absent_days NUMERIC(5,1) NOT NULL DEFAULT 0,
  paid_leaves_allowed INTEGER NOT NULL DEFAULT 1,
  paid_leaves_used NUMERIC(5,1) NOT NULL DEFAULT 0,
  unpaid_deductible_days NUMERIC(5,1) NOT NULL DEFAULT 0,
  per_day_rate NUMERIC(12,2) NOT NULL DEFAULT 0,
  deduction_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  bonus_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  advance_deduction NUMERIC(12,2) NOT NULL DEFAULT 0,
  net_payable NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'paid')),
  paid_on DATE,
  payment_mode TEXT DEFAULT 'bank_transfer' CHECK (payment_mode IN ('cash', 'upi', 'bank_transfer', 'cheque')),
  payment_reference TEXT,
  expense_id UUID REFERENCES public.school_expenses(id) ON DELETE SET NULL,
  slip_no TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(payroll_profile_id, salary_month)
);

CREATE INDEX IF NOT EXISTS idx_payroll_slips_org_month
  ON public.payroll_slips(organization_id, salary_month DESC, created_at DESC);

ALTER TABLE public.payroll_slips ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payroll_slips same org" ON public.payroll_slips;
CREATE POLICY "payroll_slips same org" ON public.payroll_slips
  FOR ALL
  USING (organization_id = public.user_org_id())
  WITH CHECK (organization_id = public.user_org_id());

DROP POLICY IF EXISTS "platform admin full access payroll_slips" ON public.payroll_slips;
CREATE POLICY "platform admin full access payroll_slips" ON public.payroll_slips
  FOR ALL
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
