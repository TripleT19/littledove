@extends('emails.layouts.base')

@section('title', 'Your Little Dove password has been reset')
@section('preheader', 'An administrator has reset your Little Dove password.')

@section('content')
  <h1 style="margin:0 0 8px;font-size:20px;font-weight:800;color:#0f172a;letter-spacing:-0.02em;">
    Password reset
  </h1>
  <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
    Hi {{ $fullName }}, an administrator has reset your Little Dove password.
    Please log in with the temporary password below.
  </p>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;margin:0 0 20px;">
    <tr>
      <td style="padding:16px 20px;">
        <div style="font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#0369a1;margin-bottom:6px;">
          Temporary password
        </div>
        <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:18px;font-weight:700;color:#0f172a;letter-spacing:0.05em;">
          {{ $temporaryPassword }}
        </div>
      </td>
    </tr>
  </table>

  <p style="margin:0 0 20px;font-size:13px;line-height:1.6;color:#475569;">
    You'll be asked to choose a new password immediately after logging in.
  </p>

  <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;">
    <tr>
      <td align="center" style="border-radius:12px;background:linear-gradient(135deg,#0ea5e9,#10b981);">
        <a href="{{ rtrim(config('app.frontend_url', env('FRONTEND_URL', env('APP_URL'))), '/') }}/login"
           style="display:inline-block;padding:14px 32px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;">
          Sign In Now
        </a>
      </td>
    </tr>
  </table>

  <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#94a3b8;">
    If you didn't expect this change, contact your administrator immediately.
  </p>
@endsection