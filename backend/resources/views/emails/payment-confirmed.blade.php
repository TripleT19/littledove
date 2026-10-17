@extends('emails.layouts.base')

@section('title', $isTopUp ? 'Additional payment received' : 'Payment confirmed')
@section('preheader', $isTopUp ? 'We received your additional payment' : 'Your payment is confirmed')

@section('content')
  {{-- Header info --}}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:20px;">
    <tr>
      <td valign="top">
        <div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;font-weight:700;color:#0369a1;margin-bottom:6px;">
          {{ $isTopUp ? 'Additional payment received' : 'Payment confirmed' }}
        </div>
        <div style="font-size:22px;font-weight:800;color:#0f172a;margin-bottom:4px;">
          {{ $isTopUp ? 'Top-up received' : 'Payment confirmed' }}
        </div>
        <div style="font-size:12px;color:#64748b;">
          {{ $inquiry->booking_code }}
          @if ($inquiry->receipt_number)
            · <span style="font-family:'Courier New',monospace;">{{ $inquiry->receipt_number }}</span>
          @endif
        </div>
      </td>
      <td valign="top" align="right">
        <div style="font-size:10px;letter-spacing:1.5px;text-transform:uppercase;font-weight:700;color:#0369a1;">
          Amount paid
        </div>
        <div style="font-size:26px;font-weight:800;margin-top:4px;line-height:1.1;color:#0f172a;">
          {{ number_format($amountPaid, 0) }}
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-top:2px;">
          {{ $currency }}
        </div>
      </td>
    </tr>
  </table>

  {{-- Greeting --}}
  <p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#334155;">
    Hi <strong>{{ $inquiry->full_name }}</strong>,
  </p>
  <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#334155;">
    {{ $isTopUp ? 'We received your additional payment.' : 'Your payment has been received and your bed at' }}
    @if (!$isTopUp)
      <strong>{{ $inquiry->hostel?->name ?? 'the hostel' }}</strong> is fully confirmed.
    @endif
    @if ($isTopUp) Keep this email as proof of your payment. @endif
  </p>

  {{-- Details --}}
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
         style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:18px 20px;margin:0 0 16px;">
    <tr>
      <td style="padding:6px 0;font-size:13px;color:#64748b;" width="45%">Booking code</td>
      <td style="padding:6px 0;font-size:13px;font-weight:700;color:#0f172a;text-align:right;font-family:'Courier New',monospace;">
        {{ $inquiry->booking_code }}
      </td>
    </tr>
    @if ($inquiry->receipt_number)
      <tr>
        <td style="padding:6px 0;font-size:13px;color:#64748b;">Receipt №</td>
        <td style="padding:6px 0;font-size:13px;font-weight:700;color:#0f172a;text-align:right;font-family:'Courier New',monospace;">
          {{ $inquiry->receipt_number }}
        </td>
      </tr>
    @endif
    @if ($inquiry->room)
      <tr>
        <td style="padding:6px 0;font-size:13px;color:#64748b;">Room</td>
        <td style="padding:6px 0;font-size:13px;font-weight:700;color:#0f172a;text-align:right;">
          {{ $inquiry->room->room_number }} · {{ $inquiry->room->room_type }}
        </td>
      </tr>
    @endif
  </table>

  {{-- Amount + coverage --}}
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
         style="background:#ecfdf5;border:1px solid #d1fae5;border-radius:10px;padding:18px 20px;margin:0 0 16px;">
    <tr>
      <td style="padding:4px 0;font-size:13px;color:#065f46;" width="55%">Total paid</td>
      <td style="padding:4px 0;font-size:15px;font-weight:800;color:#047857;text-align:right;font-variant-numeric:tabular-nums;">
        {{ number_format((float) $inquiry->payment_amount, 2) }} {{ $currency }}
      </td>
    </tr>
    @if ($coverage)
      <tr>
        <td style="padding:4px 0;font-size:12px;color:#065f46;">Coverage</td>
        <td style="padding:4px 0;font-size:12px;font-weight:600;color:#047857;text-align:right;">
          @if ($coverage['has_partial'])
            {{ $coverage['full_months'] }} full month{{ $coverage['full_months'] == 1 ? '' : 's' }}
            + {{ number_format($coverage['partial_amount'], 0) }} of month {{ $coverage['months_touched'] }}
          @else
            {{ $coverage['full_months'] }} month{{ $coverage['full_months'] == 1 ? '' : 's' }}
          @endif
        </td>
      </tr>
    @endif
  </table>

  {{-- Balance --}}
  @if ($coverage && !$coverage['is_semester_paid'] && $coverage['semester_balance'] > 0)
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           style="background:#fef3c7;border:1px solid #fde68a;border-radius:10px;padding:18px 20px;margin:0 0 16px;">
      <tr>
        <td style="padding:0 0 6px;font-size:10px;letter-spacing:1.5px;text-transform:uppercase;font-weight:800;color:#92400e;">
          Balance to complete semester
        </td>
        <td align="right" style="padding:0 0 6px;font-size:20px;font-weight:800;color:#b45309;font-variant-numeric:tabular-nums;">
          {{ number_format($coverage['semester_balance'], 2) }} {{ $currency }}
        </td>
      </tr>
      <tr>
        <td colspan="2" style="padding:0;font-size:12px;line-height:1.6;color:#92400e;">
          You have covered {{ $coverage['full_months'] }} of {{ $coverage['semester_months'] }} semester months.
          You can add any amount from your booking status page.
        </td>
      </tr>
    </table>
  @endif

  <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#64748b;">
    Questions? Contact us any time — details below.
  </p>

  <p style="margin:24px 0 0;font-size:14px;font-weight:700;color:#0f172a;">
    — The {{ $contact['name'] ?? 'Little Dove' }} team
  </p>
@endsection