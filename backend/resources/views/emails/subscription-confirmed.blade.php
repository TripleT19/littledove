@extends('emails.layouts.base')

@section('title', 'Meal plan confirmed')
@section('preheader', 'Your meal plan at ' . ($sub->outlet->name ?? 'the café') . ' is active')

@section('content')
  <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#0f172a;">
    Meal plan confirmed 🍽️
  </h1>
  <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
    Your meals at <strong>{{ $sub->outlet->name ?? 'the café' }}</strong> start on
    {{ \Carbon\Carbon::parse($sub->start_date)->format('d M Y') }}.
  </p>

  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
    <tr>
      <td style="text-align:center;padding:24px;background:#f0fdf4;border:1px dashed #10b981;border-radius:12px;">
        <div style="font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#047857;font-weight:700;">Subscription code</div>
        <div style="font-family:monospace;font-size:30px;font-weight:800;letter-spacing:.1em;margin-top:8px;color:#065f46;">
          {{ $sub->reference }}
        </div>
      </td>
    </tr>
  </table>

  <table style="width:100%;border-collapse:collapse;">
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;color:#64748b;font-size:13px;">Plan</td>
      <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:700;font-size:14px;color:#0f172a;">{{ $sub->plan_name }}</td>
    </tr>
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;color:#64748b;font-size:13px;">Duration</td>
      <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:700;font-size:14px;color:#0f172a;">{{ $sub->months }} month{{ $sub->months == 1 ? '' : 's' }}</td>
    </tr>
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;color:#64748b;font-size:13px;">Start date</td>
      <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:700;font-size:14px;color:#0f172a;">{{ \Carbon\Carbon::parse($sub->start_date)->format('d M Y') }}</td>
    </tr>
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;color:#64748b;font-size:13px;">End date</td>
      <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:700;font-size:14px;color:#0f172a;">{{ \Carbon\Carbon::parse($sub->end_date)->format('d M Y') }}</td>
    </tr>
    <tr>
      <td style="padding:14px 0 0;font-weight:700;color:#0f172a;">Total paid</td>
      <td style="padding:14px 0 0;text-align:right;font-weight:800;color:#059669;font-variant-numeric:tabular-nums;">
        {{ number_format($sub->amount_paid, 0) }} MWK
      </td>
    </tr>
  </table>

  <div style="text-align:center;margin:28px 0 8px;">
    <a href="{{ $statusUrl }}"
       style="display:inline-block;background:linear-gradient(135deg,#0ea5e9,#10b981);color:#fff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:12px;">
      View subscription status
    </a>
  </div>
@endsection