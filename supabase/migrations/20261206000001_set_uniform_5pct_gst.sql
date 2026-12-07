-- Set uniform 5% GST rate across all product categories
UPDATE public.products
SET gst_rate = 5.00
WHERE gst_rate IS DISTINCT FROM 5.00;
