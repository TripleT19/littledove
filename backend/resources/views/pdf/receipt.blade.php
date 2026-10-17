<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Receipt {{ $r['receipt_number'] ?? $r['booking_code'] }}</title>
    <style>
        @page { size: A4; margin: 14mm 14mm 18mm 14mm; }

        * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }

        body {
            font-family: 'DejaVu Sans', Arial, sans-serif;
            font-size: 11px;
            line-height: 1.5;
            color: #1e293b;
            margin: 0;
            background: #fbfcfe;
        }

        /* ══════════════════════════════════════════════════
           HEADER — sky → cyan → emerald gradient
           Matches the site's primary buttons.

           Solid `background-color` (#0ea5e9 sky-500) is the
           fallback for any Dompdf build that drops gradients.
           ══════════════════════════════════════════════════ */
        .header {
            background-color: #0ea5e9;
            background-image: linear-gradient(135deg, #0ea5e9 0%, #06b6d4 45%, #10b981 100%);
            color: #ffffff;
            padding: 26px 26px 22px;
            border-radius: 8px 8px 0 0;
        }
        .header-table {
            width: 100%;
            border-collapse: collapse;
            border-spacing: 0;
        }
        .header-table td {
            vertical-align: top;
            padding: 0;
        }

        .brand-name {
            font-size: 10px;
            letter-spacing: 2.5px;
            text-transform: uppercase;
            color: rgba(255, 255, 255, 0.88);
            font-weight: bold;
        }
        .doc-title {
            font-size: 26px;
            font-weight: bold;
            margin-top: 6px;
            color: #ffffff;
            line-height: 1.15;
        }

        .badges { margin-top: 12px; }

        .paid-badge {
            display: inline-block;
            background-color: rgba(255, 255, 255, 0.25);
            border: 1px solid rgba(255, 255, 255, 0.5);
            color: #ffffff;
            font-size: 9.5px;
            font-weight: bold;
            letter-spacing: 1.5px;
            text-transform: uppercase;
            padding: 4px 10px;
            border-radius: 20px;
        }

        .receipt-badge {
            display: inline-block;
            background-color: rgba(255, 255, 255, 0.15);
            border: 1px solid rgba(255, 255, 255, 0.35);
            color: #ffffff;
            font-size: 9.5px;
            font-weight: bold;
            padding: 4px 10px;
            border-radius: 20px;
            margin-left: 6px;
            font-family: 'DejaVu Sans Mono', monospace;
        }

        .amount-block { text-align: right; }
        .amount-label {
            font-size: 9px;
            letter-spacing: 2px;
            text-transform: uppercase;
            color: rgba(255, 255, 255, 0.88);
            font-weight: bold;
        }
        .amount-value {
            font-size: 34px;
            font-weight: bold;
            color: #ffffff;
            margin-top: 4px;
            line-height: 1.05;
            letter-spacing: -0.5px;
        }
        .amount-currency {
            font-size: 10px;
            color: rgba(255, 255, 255, 0.88);
            margin-top: 4px;
            letter-spacing: 2px;
            text-transform: uppercase;
            font-weight: bold;
        }

        /* ══════════════════════════════════════════════════
           BODY
           ══════════════════════════════════════════════════ */
        .body {
            background-color: #ffffff;
            border: 1px solid #e2e8f0;
            border-top: none;
            border-radius: 0 0 8px 8px;
            padding: 26px;
        }

        .grid {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 18px;
        }
        .grid td {
            vertical-align: top;
            padding: 0 12px 12px 0;
            width: 50%;
        }
        .grid td:last-child { padding-right: 0; }

        .info-title {
            font-size: 9px;
            letter-spacing: 2px;
            text-transform: uppercase;
            color: #94a3b8;
            font-weight: bold;
            margin-bottom: 3px;
        }
        .info-line { font-size: 11.5px; color: #334155; }
        .info-line.strong { font-weight: bold; color: #0f172a; }
        .info-line.mono {
            font-family: 'DejaVu Sans Mono', monospace;
            font-size: 10.5px;
        }

        .divider {
            border-top: 1px dashed #e2e8f0;
            margin: 16px 0;
        }

        /* ══ COVERAGE CARD ══════════════════════════════ */
        .coverage {
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            padding: 16px 18px;
            margin-bottom: 18px;
        }
        .coverage-title {
            font-size: 9px;
            letter-spacing: 2px;
            text-transform: uppercase;
            color: #94a3b8;
            font-weight: bold;
            margin-bottom: 10px;
        }
        .coverage table { width: 100%; border-collapse: collapse; }
        .coverage td {
            padding: 4px 0;
            font-size: 11.5px;
            color: #334155;
        }
        .coverage td.right {
            text-align: right;
            font-weight: bold;
            color: #0f172a;
            font-variant-numeric: tabular-nums;
        }
        .coverage .divider-row td {
            border-top: 1px solid #e2e8f0;
            padding-top: 12px;
            margin-top: 8px;
        }
        .coverage .total-label {
            font-size: 10px;
            letter-spacing: 2px;
            text-transform: uppercase;
            color: #64748b;
            font-weight: bold;
        }
        .coverage .total-value {
            font-size: 18px;
            font-weight: bold;
            color: #047857;
            text-align: right;
            font-variant-numeric: tabular-nums;
        }
        .coverage .total-currency {
            font-size: 10px;
            font-weight: bold;
            color: #94a3b8;
            margin-left: 4px;
        }

        /* ══ BALANCE ════════════════════════════════════ */
        .balance {
            background-color: #fef3c7;
            border: 1px solid #fde68a;
            border-radius: 10px;
            padding: 16px 18px;
            margin-bottom: 18px;
        }
        .balance .label {
            font-size: 9px;
            letter-spacing: 2px;
            text-transform: uppercase;
            color: #92400e;
            font-weight: bold;
        }
        .balance .amount {
            font-size: 20px;
            font-weight: bold;
            color: #b45309;
            text-align: right;
            margin-top: 2px;
            font-variant-numeric: tabular-nums;
        }
        .balance .currency {
            font-size: 10px;
            font-weight: bold;
            color: #b45309;
            opacity: 0.7;
            margin-left: 4px;
        }
        .balance .note {
            font-size: 10.5px;
            color: #92400e;
            margin-top: 6px;
            line-height: 1.65;
        }

        /* ══ FOOTER ═════════════════════════════════════ */
        .footer {
            margin-top: 20px;
            border-top: 1px solid #e2e8f0;
            padding-top: 14px;
            text-align: center;
            font-size: 10px;
            color: #94a3b8;
            line-height: 1.7;
        }
        .footer a { color: #64748b; text-decoration: none; }
    </style>
</head>
<body>

    @php
        $cov        = $r['coverage'] ?? null;
        $hasBalance = $cov && !$cov['is_semester_paid'] && $cov['semester_balance'] > 0;
    @endphp

    {{-- ══ HEADER — sky → cyan → emerald ══════════ --}}
    <div class="header" bgcolor="#0ea5e9">
        <table class="header-table">
            <tr>
                <td width="55%" valign="top">
                    <div class="brand-name">{{ $r['site']['name'] }}</div>
                    <div class="doc-title">Payment Receipt</div>

                    <div class="badges">
                        <span class="paid-badge">&#10003; Paid</span>
                        @if (!empty($r['receipt_number']))
                            <span class="receipt-badge">{{ $r['receipt_number'] }}</span>
                        @endif
                    </div>
                </td>
                <td width="45%" valign="top" align="right">
                    <div class="amount-block">
                        <div class="amount-label">Total Paid</div>
                        <div class="amount-value">
                            {{ number_format((float) $r['amount'], 0) }}
                        </div>
                        <div class="amount-currency">{{ $r['currency'] }}</div>
                    </div>
                </td>
            </tr>
        </table>
    </div>

    {{-- ══ BODY ══════════════════════════════════════ --}}
    <div class="body">

        <table class="grid">
            <tr>
                <td>
                    <div class="info-title">Booking Code</div>
                    <div class="info-line mono strong">{{ $r['booking_code'] }}</div>
                </td>
                <td>
                    <div class="info-title">Receipt Date</div>
                    <div class="info-line">
                        {{ $r['paid_at']
                            ? \Carbon\Carbon::parse($r['paid_at'])->format('d M Y, H:i')
                            : '—' }}
                    </div>
                </td>
            </tr>
            <tr>
                <td>
                    <div class="info-title">Payment Method</div>
                    <div class="info-line">
                        {{ $r['method'] }}
                        @if (!empty($r['operator'])) · {{ $r['operator'] }} @endif
                    </div>
                </td>
                <td>
                    @if (!empty($r['transaction_id']))
                        <div class="info-title">Transaction ID</div>
                        <div class="info-line mono">{{ $r['transaction_id'] }}</div>
                    @endif
                </td>
            </tr>
        </table>

        <div class="divider"></div>

        <table class="grid">
            <tr>
                <td>
                    <div class="info-title">Billed To</div>
                    <div class="info-line strong">{{ $r['customer']['name'] }}</div>
                    @if (!empty($r['customer']['email']))
                        <div class="info-line">{{ $r['customer']['email'] }}</div>
                    @endif
                    @if (!empty($r['customer']['phone']))
                        <div class="info-line">{{ $r['customer']['phone'] }}</div>
                    @endif
                </td>
                <td>
                    @if ($r['hostel'])
                        <div class="info-title">Accommodation</div>
                        <div class="info-line strong">{{ $r['hostel']['name'] }}</div>
                        @if ($r['room'])
                            <div class="info-line">
                                Room {{ $r['room']['number'] }} · {{ $r['room']['type'] }}
                            </div>
                        @endif
                        @if (!empty($r['hostel']['campus']))
                            <div class="info-line">{{ $r['hostel']['campus'] }}</div>
                        @endif
                    @endif
                </td>
            </tr>
        </table>

        <div class="divider"></div>

        @if ($cov)
            <div class="coverage">
                <div class="coverage-title">Coverage</div>
                <table>
                    <tr>
                        <td>Monthly rate</td>
                        <td class="right">
                            {{ number_format($cov['rate'], 0) }} {{ $r['currency'] }}
                        </td>
                    </tr>
                    <tr>
                        <td>Full semester ({{ $cov['semester_months'] }} months)</td>
                        <td class="right">
                            {{ number_format($cov['semester_amount'], 0) }} {{ $r['currency'] }}
                        </td>
                    </tr>
                    <tr>
                        <td>Months covered</td>
                        <td class="right">
                            @if ($cov['has_partial'])
                                {{ $cov['full_months'] }} full
                                + {{ number_format($cov['partial_amount'], 0) }} of {{ $cov['months_touched'] }}
                            @else
                                {{ $cov['full_months'] }} month{{ $cov['full_months'] == 1 ? '' : 's' }}
                            @endif
                        </td>
                    </tr>
                    <tr class="divider-row">
                        <td class="total-label">Total Paid</td>
                        <td class="total-value">
                            {{ number_format((float) $r['amount'], 2) }}<span class="total-currency">{{ $r['currency'] }}</span>
                        </td>
                    </tr>
                </table>
            </div>
        @endif

        @if ($hasBalance)
            <div class="balance">
                <table width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                        <td>
                            <div class="label">Balance to Complete Semester</div>
                        </td>
                        <td align="right">
                            <div class="amount">
                                {{ number_format($cov['semester_balance'], 2) }}<span class="currency">{{ $r['currency'] }}</span>
                            </div>
                        </td>
                    </tr>
                </table>
                <div class="note">
                    You have covered {{ $cov['full_months'] }} of {{ $cov['semester_months'] }}
                    semester months. Add any amount from your booking status page to
                    settle the remaining balance.
                </div>
            </div>
        @endif

        <div class="footer">
            {{ $r['site']['name'] }}
            @if (!empty($r['site']['email'])) · {{ $r['site']['email'] }} @endif
            @if (!empty($r['site']['phone'])) · {{ $r['site']['phone'] }} @endif
            <br>
            This receipt confirms your payment. Keep a copy for your records.
        </div>

    </div>

</body>
</html>