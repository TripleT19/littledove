@extends('emails.layouts.base')

@section('title', 'Application received')
@section('preheader', 'We received your application for ' . $app->job_title)

@section('content')
  <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#0f172a;">
    Application received ✅
  </h1>
  <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
    Thank you for applying for the <strong>{{ $app->job_title }}</strong> position.
  </p>

  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
    <tr>
      <td style="text-align:center;padding:20px;background:#f0f9ff;border:1px dashed #0ea5e9;border-radius:12px;">
        <div style="font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#0369a1;font-weight:700;">Reference</div>
        <div style="font-family:monospace;font-size:26px;font-weight:800;letter-spacing:.1em;margin-top:6px;color:#075985;">
          {{ $app->reference }}
        </div>
      </td>
    </tr>
  </table>

  <p style="font-size:14px;color:#475569;line-height:1.6;">
    Hi {{ $app->full_name }}, we have received your application. Our team will review
    it and reach out if there is a match. Keep this reference for your records.
  </p>

  <p style="margin-top:24px;font-size:14px;font-weight:700;color:#0f172a;">
    — The {{ $contact['name'] ?? 'Little Dove' }} team
  </p>
@endsection