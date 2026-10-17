@extends('emails.layouts.base')

@section('title', 'Reset your Little Dove password')
@section('preheader', 'Click to reset your Little Dove password')

@section('content')
  <h1 style="margin:0 0 8px;font-size:20px;font-weight:800;color:#0f172a;letter-spacing:-0.02em;">
    Reset your password
  </h1>
  <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
    Hi {{ $fullName }}, we received a request to reset the password for your Little Dove account. Click the button below to choose a new password.
  </p>

  <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px auto 24px;">
    <tr>
      <td align="center" style="border-radius:12px;background:linear-gradient(135deg,#0ea5e9,#10b981);">
        <a href="{{ $resetUrl }}"
           style="display:inline-block;padding:14px 32px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;">
          Reset Password
        </a>
      </td>
    </tr>
  </table>

  <p style="margin:0 0 24px;font-size:12px;line-height:1.6;color:#94a3b8;text-align:center;">
    This link expires in <strong style="color:#475569;">{{ $expiresInMinutes }} minute{{ $expiresInMinutes === 1 ? '' : 's' }}</strong>.
  </p>

  <div style="height:1px;background:#e2e8f0;margin:0 0 20px;"></div>

  <p style="margin:0 0 8px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#94a3b8;">
    Or paste this link into your browser
  </p>
  <p style="margin:0 0 24px;font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#0ea5e9;word-break:break-all;line-height:1.5;">
    {{ $resetUrl }}
  </p>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;">
    <tr>
      <td style="padding:14px 18px;">
        <p style="margin:0;font-size:12px;line-height:1.6;color:#78350f;">
          <strong>Didn&apos;t request this?</strong> You can safely ignore this email — your password won&apos;t change until you click the link above and set a new one.
        </p>
      </td>
    </tr>
  </table>
@endsection