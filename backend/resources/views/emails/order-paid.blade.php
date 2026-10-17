@extends('emails.layouts.base')

@section('title', 'Order confirmed')
@section('preheader', 'Your order at ' . ($order->outlet->name ?? 'Little Dove') . ' is confirmed')

@section('content')
  <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#0f172a;">
    Order confirmed 🎉
  </h1>
  <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
    Thank you for your order. Show the code below to the kitchen staff.
  </p>

  {{-- ══════════ ORDER CODE ══════════ --}}
  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
    <tr>
      <td style="text-align:center;padding:24px;background:#f0fdf4;border:1px dashed #10b981;border-radius:12px;">
        <div style="font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#047857;font-weight:700;">
          Order code
        </div>
        <div style="font-family:monospace;font-size:34px;font-weight:800;letter-spacing:.15em;margin-top:8px;color:#065f46;">
          {{ $order->order_no }}
        </div>
        <div style="margin-top:6px;font-size:13px;color:#047857;">
          Present this to the kitchen
        </div>
      </td>
    </tr>
  </table>

  {{-- ══════════ ORDER DETAILS (type + pickup time) ══════════ --}}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
         style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 18px;margin:0 0 24px;">
    <tr>
      <td style="padding:4px 0;font-size:12px;color:#64748b;" width="45%">Outlet</td>
      <td style="padding:4px 0;font-size:13px;font-weight:700;color:#0f172a;text-align:right;">
        {{ $order->outlet->name ?? 'Little Dove' }}
      </td>
    </tr>
    <tr>
      <td style="padding:4px 0;font-size:12px;color:#64748b;">Order type</td>
      <td style="padding:4px 0;font-size:13px;font-weight:700;color:#0f172a;text-align:right;text-transform:capitalize;">
        {{ str_replace('_', '-', $order->order_type) }}
      </td>
    </tr>
    @if($order->pickup_time)
      <tr>
        <td style="padding:4px 0;font-size:12px;color:#64748b;">
          {{ $order->order_type === 'delivery' ? 'Delivery time' : 'Collection time' }}
        </td>
        <td style="padding:4px 0;font-size:13px;font-weight:700;color:#0f172a;text-align:right;">
          {{ \Carbon\Carbon::parse($order->pickup_time)->format('D, d M Y · H:i') }}
        </td>
      </tr>
    @endif
    @if($order->fulfillment_type)
      <tr>
        <td style="padding:4px 0;font-size:12px;color:#64748b;">Packaging</td>
        <td style="padding:4px 0;font-size:13px;font-weight:700;color:#0f172a;text-align:right;">
          {{ $order->fulfillment_type === 'takeaway_box' ? 'Takeaway box' : 'Own container' }}
        </td>
      </tr>
    @endif
    @if($order->delivery_location_name)
      <tr>
        <td style="padding:4px 0;font-size:12px;color:#64748b;">Deliver to</td>
        <td style="padding:4px 0;font-size:13px;font-weight:700;color:#0f172a;text-align:right;">
          {{ $order->delivery_location_name }}
        </td>
      </tr>
    @endif
  </table>

  {{-- ══════════ ITEMS ══════════ --}}
  <h2 style="font-size:16px;margin:0 0 12px;color:#0f172a;">
    {{ $order->outlet->name ?? 'Your order' }}
  </h2>

  <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
    @foreach ($order->items as $item)
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:14px;color:#334155;">
          {{ $item->quantity }} × {{ $item->name_snapshot }}
          @if ($item->notes)
            <div style="font-size:11px;color:#64748b;margin-top:2px;">{{ $item->notes }}</div>
          @endif
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;text-align:right;font-size:14px;font-variant-numeric:tabular-nums;color:#334155;">
          {{ number_format($item->subtotal, 0) }}
        </td>
      </tr>
    @endforeach
  </table>

  {{-- ══════════ FEE BREAKDOWN ══════════ --}}
  <table style="width:100%;border-collapse:collapse;margin:0 0 8px;">
    {{-- Items subtotal --}}
    <tr>
      <td style="padding:8px 0;font-size:13px;color:#64748b;">
        Items subtotal
      </td>
      <td style="padding:8px 0;text-align:right;font-size:13px;font-variant-numeric:tabular-nums;color:#334155;">
        {{ number_format($order->subtotal, 0) }} {{ $order->payment_currency }}
      </td>
    </tr>

    {{-- Takeaway box fee --}}
    @if(($order->takeaway_box_fee ?? 0) > 0)
      <tr>
        <td style="padding:8px 0;font-size:13px;color:#64748b;">
          Takeaway box
          @if($order->fulfillment_type === 'takeaway_box')
            <span style="font-size:11px;color:#94a3b8;"> · packaging</span>
          @endif
        </td>
        <td style="padding:8px 0;text-align:right;font-size:13px;font-variant-numeric:tabular-nums;color:#334155;">
          {{ number_format($order->takeaway_box_fee, 0) }} {{ $order->payment_currency }}
        </td>
      </tr>
    @endif

    {{-- Delivery fee --}}
    @if(($order->delivery_fee ?? 0) > 0)
      <tr>
        <td style="padding:8px 0;font-size:13px;color:#64748b;">
          Delivery{{ $order->delivery_location_name ? ' · ' . $order->delivery_location_name : '' }}
        </td>
        <td style="padding:8px 0;text-align:right;font-size:13px;font-variant-numeric:tabular-nums;color:#334155;">
          {{ number_format($order->delivery_fee, 0) }} {{ $order->payment_currency }}
        </td>
      </tr>
    @endif
  </table>

  {{-- ══════════ TOTAL ══════════ --}}
  <table style="width:100%;border-collapse:collapse;margin:0 0 24px;border-top:2px solid #e2e8f0;">
    <tr>
      <td style="padding:14px 0 4px;font-weight:700;font-size:15px;color:#0f172a;">
        Total
      </td>
      <td style="padding:14px 0 4px;text-align:right;font-weight:800;color:#059669;font-size:18px;font-variant-numeric:tabular-nums;">
        {{ number_format($order->total, 0) }} {{ $order->payment_currency }}
      </td>
    </tr>
  </table>

  {{-- ══════════ CTA ══════════ --}}
  <div style="text-align:center;margin:28px 0 8px;">
    <a href="{{ $statusUrl }}"
       style="display:inline-block;background:linear-gradient(135deg,#0ea5e9,#10b981);color:#fff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:12px;">
      Track order status
    </a>
  </div>
@endsection