-- Add dedicated bulk order requirements recipient email setting
INSERT INTO public.settings (key, value)
VALUES ('bulk_order_email', '"shlok4135@gmail.com"'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
