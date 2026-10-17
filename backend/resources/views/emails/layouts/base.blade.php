@php
  /* ── Contact fallbacks — some mailables don't pass $contact ── */
  $contact = is_array($contact ?? null) ? $contact : [];

  $contactName     = $contact['name']     ?? config('app.name', 'Little Dove Investments');
  $contactEmail    = $contact['email']    ?? config('mail.from.address', 'hello@littledoveinvestments.com');
  $contactPhone    = $contact['phone']    ?? '';
  $contactWhatsApp = $contact['whatsapp'] ?? '';
  $tagline         = $contact['tagline']  ?? 'Multi-Service System';

  $siteUrl = rtrim(
    config('app.website_url')
      ?? env('WEBSITE_URL')
      ?? env('FRONTEND_URL')
      ?? config('app.url')
      ?? 'https://littledoveinvestments.com',
    '/'
  );

  $logoUrl = env('EMAIL_LOGO_URL', $siteUrl . '/logo.png');
  $year    = date('Y');
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>@yield('title', $contactName)</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">

{{-- ══ PREHEADER (hidden preview text) ═══════════════════════════════ --}}
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">
  @yield('preheader', 'A notification from ' . $contactName)
</div>

{{-- ══ WRAPPER ═══════════════════════════════════════════════════════ --}}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f1f5f9;padding:32px 16px;">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(15,23,42,0.06);">

        {{-- ── HEADER ──────────────────────────────────────────── --}}
        <tr>
          <td style="background:linear-gradient(135deg,#0ea5e9,#10b981);padding:22px 28px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
              <tr>
                <td valign="middle" width="52">
                  <a href="{{ $siteUrl }}" style="text-decoration:none;display:block;">
                    <img
                      src="{{ $logoUrl }}"
                      alt="{{ $contactName }}"
                      width="44"
                      height="44"
                      style="display:block;width:44px;height:44px;border-radius:12px;background:rgba(255,255,255,0.18);padding:6px;border:0;outline:none;"
                    />
                  </a>
                </td>
                <td valign="middle" style="padding-left:14px;">
                  <a href="{{ $siteUrl }}" style="text-decoration:none;">
                    <div style="color:#ffffff;font-size:17px;font-weight:800;letter-spacing:-0.02em;line-height:1.2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
                      {{ $contactName }}
                    </div>
                    <div style="color:rgba(255,255,255,0.85);font-size:10px;letter-spacing:0.2em;text-transform:uppercase;margin-top:4px;font-weight:600;">
                      {{ $tagline }}
                    </div>
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        {{-- ── CONTENT ─────────────────────────────────────────── --}}
        <tr>
          <td style="padding:32px 28px 24px;color:#0f172a;">
            @yield('content')
          </td>
        </tr>

        {{-- ── NO-REPLY WARNING ───────────────────────────────── --}}
        <tr>
          <td style="padding:0 28px 22px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;">
              <tr>
                <td style="padding:14px 18px;">
                  <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                    <tr>
                      <td valign="top" width="28" style="padding-right:10px;">
                        <div style="font-size:18px;line-height:1;">📭</div>
                      </td>
                      <td valign="top">
                        <p style="margin:0;font-size:12px;line-height:1.6;color:#78350f;">
                          <strong>This email was sent from a no-reply address.</strong><br>
                          Replies are not monitored.
                          @if(!empty($contactEmail))
                            For questions, email
                            <a href="mailto:{{ $contactEmail }}" style="color:#b45309;font-weight:600;text-decoration:underline;">{{ $contactEmail }}</a>@if(!empty($contactPhone)) or call <strong>{{ $contactPhone }}</strong>@endif.
                          @elseif(!empty($contactPhone))
                            For questions, call <strong>{{ $contactPhone }}</strong>.
                          @endif
                        </p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        {{-- ── FOOTER ──────────────────────────────────────────── --}}
        <tr>
          <td style="background:#0f172a;padding:26px 28px;text-align:center;">
            <div style="margin-bottom:10px;">
              <span style="color:#ffffff;font-size:14px;font-weight:800;letter-spacing:-0.01em;">
                {{ $contactName }}
              </span>
            </div>

            @if(!empty($contactEmail) || !empty($contactPhone) || !empty($contactWhatsApp))
              <div style="font-size:11px;color:#94a3b8;line-height:1.8;">
                @if(!empty($contactEmail))
                  <a href="mailto:{{ $contactEmail }}" style="color:#7dd3fc;text-decoration:none;font-weight:600;">{{ $contactEmail }}</a>
                @endif
                @if(!empty($contactPhone))
                  @if(!empty($contactEmail))<span style="color:#475569;">&nbsp;·&nbsp;</span>@endif
                  <span>{{ $contactPhone }}</span>
                @endif
                @if(!empty($contactWhatsApp))
                  @if(!empty($contactEmail) || !empty($contactPhone))<span style="color:#475569;">&nbsp;·&nbsp;</span>@endif
                  <a href="https://wa.me/{{ preg_replace('/\D/', '', $contactWhatsApp) }}" style="color:#7dd3fc;text-decoration:none;font-weight:600;">WhatsApp</a>
                @endif
              </div>
            @endif

            <div style="margin-top:14px;padding-top:14px;border-top:1px solid rgba(148,163,184,0.2);color:#64748b;font-size:10.5px;line-height:1.7;">
              &copy; {{ $year }} {{ $contactName }}. All rights reserved.
              <br>
              This is an automated message. Please do not reply directly to this email.
            </div>
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>

</body>
</html>