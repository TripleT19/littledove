@extends('emails.layouts.base')

@section('title', 'Activate your Little Dove account')
@section('preheader', 'Welcome to Little Dove — click to activate your account')

@section('content')
  <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#0f172a;letter-spacing:-0.02em;">
    Welcome, {{ $fullName }}!
  </h1>
  <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;">
    Your Little Dove account has been created. Click the button below to activate it and set your own password.
  </p>

  <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;">
    <tr>
      <td align="center" style="border-radius:12px;background:linear-gradient(135deg,#0ea5e9,#10b981);">
        <a href="{{ $activationUrl }}"
           style="display:inline-block;padding:14px 32px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;">
          Activate My Account
        </a>
      </td>
    </tr>
  </table>

  <p style="margin:24px 0;font-size:12px;line-height:1.6;color:#94a3b8;text-align:center;">
    This link expires in <strong style="color:#475569;">{{ $expiresInDays }} day{{ $expiresInDays === 1 ? '' : 's' }}</strong>.
  </p>

  <div style="height:1px;background:#e2e8f0;margin:0 0 20px;"></div>

  <p style="margin:0 0 8px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#94a3b8;">
    Or paste this link into your browser
  </p>
  <p style="margin:0;font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#0ea5e9;word-break:break-all;line-height:1.5;">
    {{ $activationUrl }}
  </p>
@endsection