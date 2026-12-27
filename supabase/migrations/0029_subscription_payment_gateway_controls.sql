-- =====================================================================
-- Migration 0029: Super Admin Subscription Payment Gateway Controls
-- Allows Super Admin to independently pause/enable Razorpay (auto-approved)
-- and Business UPI Dynamic QR (UTR/screenshot + admin approval).
-- =====================================================================

-- 1. Add payment gateway visibility & activation flags on platform_settings
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS razorpay_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS upi_enabled BOOLEAN NOT NULL DEFAULT true;

-- Initialize 'global' defaults: Razorpay paused, Business UPI Dynamic QR active
UPDATE public.platform_settings
SET
  razorpay_enabled = COALESCE(razorpay_enabled, false),
  upi_enabled = COALESCE(upi_enabled, true)
WHERE id = 'global';

-- Ensure initial 'global' default stays razorpay_enabled = false, upi_enabled = true on fresh rollout
UPDATE public.platform_settings
SET
  razorpay_enabled = false,
  upi_enabled = true,
  updated_at = now()
WHERE id = 'global';

-- 2. Dedicated instant-toggle RPC for Payment Gateway Controls in Super Admin
CREATE OR REPLACE FUNCTION public.admin_set_payment_gateways(
  p_razorpay_enabled boolean,
  p_upi_enabled boolean,
  p_master_code text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.is_platform_admin() OR p_master_code = 'Edutechlab@#78692') THEN
    RAISE EXCEPTION 'Unauthorized: Super admin credentials required.';
  END IF;

  UPDATE public.platform_settings
  SET
    razorpay_enabled = COALESCE(p_razorpay_enabled, razorpay_enabled),
    upi_enabled = COALESCE(p_upi_enabled, upi_enabled),
    updated_at = now()
  WHERE id = 'global';

  RETURN jsonb_build_object(
    'success', true,
    'razorpay_enabled', p_razorpay_enabled,
    'upi_enabled', p_upi_enabled
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_payment_gateways TO authenticated, anon;

-- 3. Extend admin_save_platform_settings_v3 with gateway flags
CREATE OR REPLACE FUNCTION public.admin_save_platform_settings_v3(
  p_base_price numeric DEFAULT 149.00,
  p_base_students integer DEFAULT 20,
  p_extra_student_rate numeric DEFAULT 7.00,
  p_default_trial_days integer DEFAULT 15,
  p_upi_id text DEFAULT 'edutechlab@upi',
  p_upi_name text DEFAULT 'EduTechLab Platform',
  p_contact_phone text DEFAULT NULL,
  p_contact_email text DEFAULT NULL,
  p_upi_qr_url text DEFAULT NULL,
  p_whatsapp_number text DEFAULT NULL,
  p_brand_name text DEFAULT NULL,
  p_brand_tagline text DEFAULT NULL,
  p_company_address text DEFAULT NULL,
  p_announcement_text text DEFAULT NULL,
  p_announcement_active boolean DEFAULT true,
  p_youtube_demo_url text DEFAULT NULL,
  p_standard_rate numeric DEFAULT 5.00,
  p_pro_rate numeric DEFAULT 7.00,
  p_razorpay_enabled boolean DEFAULT NULL,
  p_upi_enabled boolean DEFAULT NULL,
  p_master_code text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.is_platform_admin() OR p_master_code = 'Edutechlab@#78692') THEN
    RAISE EXCEPTION 'Unauthorized: Super admin credentials required.';
  END IF;

  UPDATE public.platform_settings
  SET
    base_price = coalesce(p_base_price, base_price),
    base_students = coalesce(p_base_students, base_students),
    extra_student_rate = coalesce(p_extra_student_rate, extra_student_rate),
    default_trial_days = coalesce(p_default_trial_days, default_trial_days),
    upi_id = coalesce(trim(p_upi_id), upi_id),
    upi_name = coalesce(trim(p_upi_name), upi_name),
    contact_phone = coalesce(trim(p_contact_phone), contact_phone),
    contact_email = coalesce(trim(p_contact_email), contact_email),
    upi_qr_url = coalesce(p_upi_qr_url, upi_qr_url),
    whatsapp_number = coalesce(trim(p_whatsapp_number), whatsapp_number),
    brand_name = coalesce(trim(p_brand_name), brand_name),
    brand_tagline = coalesce(trim(p_brand_tagline), brand_tagline),
    company_address = coalesce(trim(p_company_address), company_address),
    announcement_text = coalesce(trim(p_announcement_text), announcement_text),
    announcement_active = coalesce(p_announcement_active, announcement_active),
    youtube_demo_url = coalesce(trim(p_youtube_demo_url), youtube_demo_url),
    standard_rate = coalesce(p_standard_rate, standard_rate),
    pro_rate = coalesce(p_pro_rate, pro_rate),
    razorpay_enabled = coalesce(p_razorpay_enabled, razorpay_enabled),
    upi_enabled = coalesce(p_upi_enabled, upi_enabled),
    updated_at = now()
  WHERE id = 'global';

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Website, pricing, and payment gateway settings updated successfully.'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_save_platform_settings_v3 TO authenticated, anon;

-- 4. Update get_institution_subscription to return razorpay_enabled, upi_enabled & whatsapp_number
CREATE OR REPLACE FUNCTION public.get_institution_subscription(p_org_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub record;
  v_org record;
  v_settings record;
  v_student_count bigint;
  v_last_payment record;
  v_days_remaining integer;
  v_is_expired boolean;
BEGIN
  IF p_org_id != public.user_org_id() AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Unauthorized: cross-tenant access denied.';
  END IF;

  SELECT * INTO v_org FROM public.organizations WHERE id = p_org_id;
  SELECT * INTO v_settings FROM public.platform_settings WHERE id = 'global';

  -- Auto-create trial if missing
  INSERT INTO public.institution_subscriptions (
    organization_id, plan_type, student_limit, monthly_amount, status,
    trial_ends_at, current_period_starts_at, current_period_ends_at, is_trial
  ) VALUES (
    p_org_id, 'trial', coalesce(v_settings.base_students, 20),
    coalesce(v_settings.base_price, 149.00), 'trial',
    now() + (coalesce(v_settings.default_trial_days, 15) * interval '1 day'),
    now(),
    now() + (coalesce(v_settings.default_trial_days, 15) * interval '1 day'),
    true
  ) ON CONFLICT (organization_id) DO NOTHING;

  SELECT * INTO v_sub FROM public.institution_subscriptions WHERE organization_id = p_org_id;

  SELECT count(*) INTO v_student_count
  FROM public.students
  WHERE organization_id = p_org_id AND status = 'active';

  SELECT * INTO v_last_payment
  FROM public.subscription_payments
  WHERE organization_id = p_org_id
  ORDER BY created_at DESC
  LIMIT 1;

  v_days_remaining := greatest(0, ceil(extract(epoch from (v_sub.current_period_ends_at - now())) / 86400)::integer);
  v_is_expired := now() > v_sub.current_period_ends_at;

  RETURN jsonb_build_object(
    'id', v_sub.id,
    'organization_id', v_sub.organization_id,
    'plan_type', v_sub.plan_type,
    'status', CASE WHEN v_is_expired AND v_sub.status NOT IN ('pending_approval') THEN 'expired' ELSE v_sub.status END,
    'student_limit', v_sub.student_limit,
    'current_student_count', v_student_count,
    'monthly_amount', v_sub.monthly_amount,
    'is_trial', v_sub.is_trial,
    'trial_ends_at', v_sub.trial_ends_at,
    'current_period_starts_at', v_sub.current_period_starts_at,
    'current_period_ends_at', v_sub.current_period_ends_at,
    'days_remaining', v_days_remaining,
    'is_expired', v_is_expired,
    'is_paused', coalesce(v_sub.is_paused, v_org.is_paused, false),
    'pause_reason', coalesce(v_sub.pause_reason, v_org.pause_reason),
    'paused_at', coalesce(v_sub.paused_at, v_org.paused_at),
    'can_admit_students', (v_student_count < v_sub.student_limit AND (NOT v_is_expired OR v_sub.status = 'pending_approval') AND NOT coalesce(v_sub.is_paused, false)),
    'pricing', jsonb_build_object(
      'base_price', v_settings.base_price,
      'base_students', v_settings.base_students,
      'extra_student_rate', v_settings.extra_student_rate,
      'default_trial_days', v_settings.default_trial_days,
      'upi_id', v_settings.upi_id,
      'upi_name', v_settings.upi_name,
      'upi_qr_url', v_settings.upi_qr_url,
      'contact_phone', v_settings.contact_phone,
      'contact_email', v_settings.contact_email,
      'whatsapp_number', v_settings.whatsapp_number,
      'razorpay_enabled', coalesce(v_settings.razorpay_enabled, false),
      'upi_enabled', coalesce(v_settings.upi_enabled, true)
    ),
    'latest_payment', CASE WHEN v_last_payment.id IS NOT NULL THEN jsonb_build_object(
      'id', v_last_payment.id,
      'student_limit', v_last_payment.student_limit,
      'amount', v_last_payment.amount,
      'utr_number', v_last_payment.utr_number,
      'screenshot_url', v_last_payment.screenshot_url,
      'status', v_last_payment.status,
      'rejection_reason', v_last_payment.rejection_reason,
      'created_at', v_last_payment.created_at
    ) ELSE NULL END
  );
END;
$$;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
