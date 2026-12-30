import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';
import { z } from 'https://esm.sh/zod@3.24.1';
import { getCorsHeaders } from '../_shared/cors.ts';
import { checkRateLimit, verifyTurnstileToken } from '../_shared/rateLimit.ts';
import { escapeHtml, sendResendEmail } from '../_shared/email.ts';

const BulkQuoteSchema = z.object({
  buyer_type: z.enum(['distributor', 'retailer', 'manufacturer', 'exporter', 'hotel_restaurant']),
  company_name: z.string().min(2).max(160),
  gst_no: z.string().max(30).optional().nullable(),
  contact_name: z.string().min(2).max(120),
  phone: z.string().min(8).max(20),
  email: z.string().email().max(180),
  delivery_city: z.string().min(2).max(100),
  delivery_country: z.string().min(2).max(100),
  required_by: z.string().optional().nullable(),
  private_label: z.boolean().default(false),
  artwork_url: z.string().max(500).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        variant_id: z.string().uuid(),
        qty: z.number().int().min(1).max(100000),
      })
    )
    .min(1)
    .max(50),
  honeypot: z.string().optional(),
  turnstile_token: z.string().optional().nullable(),
});

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const ip = req.headers.get('x-forwarded-for') || 'unknown';
    if (!checkRateLimit(`quote:${ip}`, 10, 60_000)) {
      return new Response(JSON.stringify({ error: 'Too many requests.' }), {
        status: 429,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const parsed = BulkQuoteSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: 'Invalid quote request data', details: parsed.error.flatten() }),
        { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } }
      );
    }

    const data = parsed.data;
    if (data.honeypot && data.honeypot.trim().length > 0) {
      return new Response(JSON.stringify({ error: 'Rejected' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    if (!(await verifyTurnstileToken(data.turnstile_token))) {
      return new Response(JSON.stringify({ error: 'Verification failed' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    let userId: string | null = null;
    const authHeader = req.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const { data: u } = await admin.auth.getUser(authHeader.replace('Bearer ', ''));
      userId = u.user?.id ?? null;
    }

    const variantIds = data.items.map((i) => i.variant_id);
    const { data: variants } = await admin
      .from('product_variants')
      .select('id, product_id, pack_label, price, bulk_price_tiers(*), product:products(id, name, gst_rate)')
      .in('id', variantIds);

    const varMap = new Map((variants ?? []).map((v) => [v.id, v]));

    // Sequential ref number SLQ-YYYY-XXXX
    const { count } = await admin
      .from('quote_requests')
      .select('*', { count: 'exact', head: true });
    const seq = String((count ?? 0) + 1).padStart(4, '0');
    const refNo = `SLQ-${new Date().getFullYear()}-${seq}`;

    const { data: quoteRow, error: qErr } = await admin
      .from('quote_requests')
      .insert({
        ref_no: refNo,
        user_id: userId,
        buyer_type: data.buyer_type,
        company_name: data.company_name,
        gst_no: data.gst_no || null,
        contact_name: data.contact_name,
        phone: data.phone,
        email: data.email,
        delivery_city: data.delivery_city,
        delivery_country: data.delivery_country,
        required_by: data.required_by || null,
        private_label: data.private_label,
        artwork_url: data.artwork_url || null,
        notes: data.notes || null,
        status: 'new',
      })
      .select('id, ref_no, token')
      .single();

    if (qErr || !quoteRow) throw qErr || new Error('Could not create quote');

    const quoteItems = data.items.map((reqItem) => {
      const v = varMap.get(reqItem.variant_id) as Record<string, unknown> | undefined;
      const prod = v?.product as { id: string; name: string; gst_rate: number } | undefined;
      const tiers = ((v?.bulk_price_tiers as { min_qty: number; unit_price: number }[]) ?? []).sort(
        (a, b) => b.min_qty - a.min_qty
      );
      const matchedTier = tiers.find((t) => reqItem.qty >= t.min_qty);
      const indicativeUnit = Number(matchedTier?.unit_price ?? v?.price ?? 0);

      return {
        quote_id: quoteRow.id,
        product_id: prod?.id || reqItem.product_id,
        variant_id: reqItem.variant_id,
        product_name: prod?.name || 'Sunleaf Product',
        pack_label: String(v?.pack_label || 'Bulk Pack'),
        qty: reqItem.qty,
        indicative_unit_price: indicativeUnit,
        gst_rate: Number(prod?.gst_rate ?? 5),
      };
    });

    await admin.from('quote_items').insert(quoteItems);

    const { data: settingRow } = await admin
      .from('settings')
      .select('value')
      .eq('key', 'bulk_order_email')
      .maybeSingle();

    const siteUrl = Deno.env.get('SITE_URL') || 'https://www.sunleaffood.com';
    const quoteUrl = `${siteUrl}/quote/${quoteRow.token}`;
    const adminEmail = Deno.env.get('ADMIN_NOTIFICATION_EMAIL') || 'Sunleafspices.2026@gmail.com';
    const configuredBulkEmail =
      typeof settingRow?.value === 'string' && settingRow.value.trim()
        ? settingRow.value.trim()
        : null;
    const bulkOrderEmail =
      configuredBulkEmail ||
      Deno.env.get('BULK_ORDER_NOTIFICATION_EMAIL') ||
      'shlok4135@gmail.com';

    const internalRecipients = Array.from(
      new Set([adminEmail, bulkOrderEmail].map((e) => e.trim()).filter(Boolean))
    );

    const itemsRowsHtml = quoteItems
      .map(
        (qi) => `
          <tr>
            <td style="padding:8px;border:1px solid #ddd;">${escapeHtml(qi.product_name)}</td>
            <td style="padding:8px;border:1px solid #ddd;">${escapeHtml(qi.pack_label)}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:right;">${qi.qty}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:right;">Rs ${Number(qi.indicative_unit_price).toFixed(2)}</td>
            <td style="padding:8px;border:1px solid #ddd;text-align:right;">Rs ${(Number(qi.indicative_unit_price) * qi.qty).toFixed(2)}</td>
          </tr>`
      )
      .join('');

    const requirementsHtml = `
      <h2>Bulk Quote Request ${escapeHtml(quoteRow.ref_no)}</h2>
      <p><strong>Company:</strong> ${escapeHtml(data.company_name)} (${escapeHtml(data.buyer_type)})</p>
      <p><strong>GSTIN:</strong> ${escapeHtml(data.gst_no || 'Not provided')}</p>
      <p><strong>Contact:</strong> ${escapeHtml(data.contact_name)} &middot; ${escapeHtml(data.phone)} &middot; ${escapeHtml(data.email)}</p>
      <p><strong>Delivery:</strong> ${escapeHtml(data.delivery_city)}, ${escapeHtml(data.delivery_country)}</p>
      <p><strong>Required By:</strong> ${escapeHtml(data.required_by || 'Not specified')}</p>
      <p><strong>Private Label / OEM:</strong> ${data.private_label ? 'Yes' : 'No'}${data.artwork_url ? ` (Artwork: ${escapeHtml(data.artwork_url)})` : ''}</p>
      <p><strong>Packaging / Spec Notes:</strong> ${escapeHtml(data.notes || 'None')}</p>
      <h3>Requested Product Lines</h3>
      <table style="border-collapse:collapse;width:100%;font-size:14px;">
        <thead>
          <tr style="background:#0F4A2A;color:#FBF6E9;">
            <th style="padding:8px;border:1px solid #ddd;text-align:left;">Product</th>
            <th style="padding:8px;border:1px solid #ddd;text-align:left;">Pack Size</th>
            <th style="padding:8px;border:1px solid #ddd;text-align:right;">Qty</th>
            <th style="padding:8px;border:1px solid #ddd;text-align:right;">Indicative Unit</th>
            <th style="padding:8px;border:1px solid #ddd;text-align:right;">Indicative Total</th>
          </tr>
        </thead>
        <tbody>${itemsRowsHtml}</tbody>
      </table>
      <p style="margin-top:16px;">View or manage this quote at: <a href="${escapeHtml(quoteUrl)}">${escapeHtml(quoteUrl)}</a></p>
    `;

    await sendResendEmail({
      to: internalRecipients,
      subject: `New Bulk Order Requirements: ${quoteRow.ref_no} (${data.company_name})`,
      html: requirementsHtml,
    });

    await sendResendEmail({
      to: data.email,
      subject: `Bulk Quote Request Received: ${quoteRow.ref_no} — SUNLEAFFOOD INDUSTRIES`,
      html: requirementsHtml,
    });

    return new Response(
      JSON.stringify({
        ref_no: quoteRow.ref_no,
        token: quoteRow.token,
        quote_url: quoteUrl,
      }),
      { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('submit-bulk-quote error:', err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Quote submission failed' }),
      { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } }
    );
  }
});
