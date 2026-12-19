<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Receipt {{ $r['receipt_number'] ?? $r['booking_code'] }}</title>
    <style>
        @page { size: A4; margin: 8mm 10mm; }

        * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }

        body {
            font-family: 'DejaVu Sans', Arial, sans-serif;
            font-size: 10px;
            line-height: 1.4;
            color: #1e293b;
            margin: 0;
            background: #ffffff;
        }

        /* ══ ACCENT BARS (matches frontend from-sky-500 via-cyan-500 to-emerald-500) ══ */
        .accent-top {
            height: 5px;
            background-color: #0ea5e9;
            background-image: linear-gradient(90deg, #0ea5e9 0%, #06b6d4 50%, #10b981 100%);
            border-radius: 8px 8px 0 0;
        }
        .accent-bottom {
            height: 5px;
            background-color: #10b981;
            background-image: linear-gradient(90deg, #10b981 0%, #06b6d4 50%, #0ea5e9 100%);
            border-radius: 0 0 8px 8px;
        }

        /* ══ RECEIPT NUMBER STRIP ══ */
        .ref-strip {
            background-color: #f8fafc;
            border-bottom: 1px solid #e2e8f0;
            padding: 7px 18px;
        }
        .ref-strip table { width: 100%; border-collapse: collapse; }
        .ref-strip td { vertical-align: middle; padding: 0; }
        .ref-label {
            font-size: 8px;
            letter-spacing: 2px;
            text-transform: uppercase;
            color: #64748b;
            font-weight: bold;
        }
        .ref-value {
            font-family: 'DejaVu Sans Mono', monospace;
            font-size: 12px;
            font-weight: bold;
            color: #0f172a;
            letter-spacing: 1px;
            margin-left: 6px;
        }

        .status-badge {
            display: inline-block;
            font-size: 8px;
            font-weight: bold;
            letter-spacing: 1.2px;
            text-transform: uppercase;
            padding: 3px 9px;
            border-radius: 12px;
            border: 1px solid;
        }
        .status-active {
            background-color: #ecfdf5;
            border-color: #a7f3d0;
            color: #047857;
        }
        .status-checked-out {
            background-color: #f1f5f9;
            border-color: #cbd5e1;
            color: #475569;
        }

        /* ══ HEADER (matches frontend from-sky-600 via-cyan-600 to-emerald-600) ══ */
        .header {
            background-color: #0284c7;
            background-image: linear-gradient(135deg, #0284c7 0%, #0891b2 45%, #059669 100%);
            color: #ffffff;
            padding: 16px 18px;
        }
        .header-table { width: 100%; border-collapse: collapse; }
        .header-table > tbody > tr > td { vertical-align: top; padding: 0; }

        .brand-logo-cell { width: 68px; padding-right: 10px; }
        .brand-logo-box {
            width: 56px;
            height: 56px;
            border-radius: 10px;
            background-color: #ffffff;
            padding: 5px;
        }
        .brand-logo-box img {
            width: 46px;
            height: 46px;
            object-fit: contain;
            display: block;
        }
        .brand-logo-fallback {
            width: 56px;
            height: 56px;
            border-radius: 10px;
            background-color: #ffffff;
            color: #0284c7;
            font-size: 24px;
            font-weight: bold;
            text-align: center;
            line-height: 56px;
        }

        .brand-name {
            font-size: 8.5px;
            letter-spacing: 2.5px;
            text-transform: uppercase;
            color: rgba(255, 255, 255, 0.85);
            font-weight: bold;
        }
        .doc-title {
            font-size: 22px;
            font-weight: bold;
            margin-top: 2px;
            color: #ffffff;
            line-height: 1.1;
            letter-spacing: -0.5px;
        }

        .badges { margin-top: 7px; }
        .paid-badge {
            display: inline-block;
            background-color: rgba(255, 255, 255, 0.25);
            border: 1px solid rgba(255, 255, 255, 0.5);
            color: #ffffff;
            font-size: 8px;
            font-weight: bold;
            letter-spacing: 1.3px;
            text-transform: uppercase;
            padding: 3px 9px;
            border-radius: 20px;
        }
        .checkout-badge {
            display: inline-block;
            background-color: rgba(255, 255, 255, 0.15);
            border: 1px solid rgba(255, 255, 255, 0.35);
            color: #ffffff;
            font-size: 8px;
            font-weight: bold;
            letter-spacing: 1.3px;
            text-transform: uppercase;
            padding: 3px 9px;
            border-radius: 20px;
            margin-left: 5px;
        }

        .brand-email {
            margin-top: 6px;
            font-size: 9px;
            color: rgba(255, 255, 255, 0.9);
            font-weight: bold;
        }

        .amount-label {
            font-size: 8.5px;
            letter-spacing: 2px;
            text-transform: uppercase;
            color: rgba(255, 255, 255, 0.85);
            font-weight: bold;
            text-align: right;
        }
        .amount-value {
            font-size: 30px;
            font-weight: bold;
            color: #ffffff;
            margin-top: 2px;
            line-height: 1.05;
            letter-spacing: -0.5px;
            text-align: right;
        }
        .amount-currency {
            font-size: 9px;
            color: rgba(255, 255, 255, 0.85);
            margin-top: 2px;
            letter-spacing: 1.8px;
            text-transform: uppercase;
            font-weight: bold;
            text-align: right;
        }

        /* ══ BODY ══ */
        .body {
            background-color: #ffffff;
            border: 1px solid #e2e8f0;
            border-top: none;
            padding: 14px 18px;
        }

        /* ══ META GRID ══ */
        .meta-table {
            width: 100%;
            border-collapse: separate;
            border-spacing: 5px;
            margin: 0 -5px 8px -5px;
        }
        .meta-table > tbody > tr > td {
            width: 50%;
            vertical-align: top;
            padding: 0;
        }
        .meta-box {
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 6px 8px;
        }
        .meta-inner { width: 100%; border-collapse: collapse; }
        .meta-inner > tbody > tr > td { vertical-align: middle; padding: 0; }
        .meta-icon-cell { width: 26px; padding-right: 7px; }
        .meta-icon {
            width: 24px;
            height: 24px;
            border-radius: 6px;
            background-color: #0284c7;
            background-image: linear-gradient(135deg, #0284c7 0%, #059669 100%);
            color: #ffffff;
            text-align: center;
            line-height: 24px;
            font-size: 11px;
            font-weight: bold;
        }
        .meta-label {
            font-size: 7.5px;
            letter-spacing: 1.5px;
            text-transform: uppercase;
            color: #94a3b8;
            font-weight: bold;
            margin-bottom: 1px;
        }
        .meta-value {
            font-size: 10.5px;
            font-weight: bold;
            color: #0f172a;
        }
        .meta-value.mono {
            font-family: 'DejaVu Sans Mono', monospace;
            font-size: 9.5px;
            letter-spacing: 0.5px;
        }

        .divider {
            border-top: 1px dashed #e2e8f0;
            margin: 9px 0;
        }

        /* ══ BILLING ══ */
        .billing-table { width: 100%; border-collapse: collapse; }
        .billing-table > tbody > tr > td {
            width: 50%;
            vertical-align: top;
            padding: 0 10px 0 0;
        }
        .billing-table > tbody > tr > td:last-child { padding-right: 0; }

        .info-title {
            font-size: 7.5px;
            letter-spacing: 1.8px;
            text-transform: uppercase;
            color: #94a3b8;
            font-weight: bold;
            margin-bottom: 2px;
        }
        .info-line {
            font-size: 9.5px;
            color: #334155;
            line-height: 1.4;
        }
        .info-line.strong {
            font-weight: bold;
            color: #0f172a;
            font-size: 10.5px;
        }

        /* ══ COVERAGE ══ */
        .coverage {
            background-color: #f8fafc;
            background-image: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%);
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            padding: 10px 12px;
            margin-bottom: 10px;
        }
        .coverage-head { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
        .coverage-head > tbody > tr > td { padding: 0; vertical-align: middle; }
        .coverage-title {
            font-size: 7.5px;
            letter-spacing: 1.8px;
            text-transform: uppercase;
            color: #94a3b8;
            font-weight: bold;
        }

        .coverage table.rows { width: 100%; border-collapse: collapse; }
        .coverage table.rows td {
            padding: 2px 0;
            font-size: 9.5px;
            color: #475569;
        }
        .coverage table.rows td.right {
            text-align: right;
            font-weight: bold;
            color: #0f172a;
            font-variant-numeric: tabular-nums;
        }

        .progress-wrap { margin-top: 7px; }
        .progress-label { width: 100%; border-collapse: collapse; margin-bottom: 2px; }
        .progress-label > tbody > tr > td {
            padding: 0;
            font-size: 7.5px;
            font-weight: bold;
            color: #64748b;
            letter-spacing: 1.5px;
            text-transform: uppercase;
        }
        .progress-label > tbody > tr > td.right {
            text-align: right;
            color: #0f172a;
            letter-spacing: 0;
            font-variant-numeric: tabular-nums;
        }
        .progress-bar {
            height: 7px;
            background-color: #e2e8f0;
            border-radius: 4px;
        }
        .progress-fill {
            height: 7px;
            border-radius: 4px;
            background-color: #0284c7;
            background-image: linear-gradient(90deg, #0284c7 0%, #0891b2 50%, #059669 100%);
        }
        .progress-fill.muted {
            background-color: #94a3b8;
            background-image: none;
        }

        .coverage .total-row td {
            border-top: 1px dashed #e2e8f0;
            padding-top: 7px;
        }
        .coverage .total-label {
            font-size: 8.5px;
            letter-spacing: 1.8px;
            text-transform: uppercase;
            color: #64748b;
            font-weight: bold;
        }
        .coverage .total-value {
            font-size: 15px;
            font-weight: bold;
            color: #047857;
            text-align: right;
            font-variant-numeric: tabular-nums;
        }
        .coverage .total-currency {
            font-size: 8.5px;
            font-weight: bold;
            color: #94a3b8;
            margin-left: 4px;
        }

        /* ══ BALANCE ══ */
        .balance {
            background-color: #fffbeb;
            background-image: linear-gradient(135deg, #fffbeb 0%, #fff7ed 100%);
            border: 1px solid #fde68a;
            border-radius: 10px;
            padding: 10px 12px;
            margin-bottom: 10px;
        }
        .balance .label {
            font-size: 7.5px;
            letter-spacing: 1.8px;
            text-transform: uppercase;
            color: #92400e;
            font-weight: bold;
        }
        .balance .amount {
            font-size: 15px;
            font-weight: bold;
            color: #b45309;
            text-align: right;
            font-variant-numeric: tabular-nums;
        }
        .balance .currency {
            font-size: 8.5px;
            font-weight: bold;
            color: #b45309;
            opacity: 0.7;
            margin-left: 3px;
        }
        .balance .note {
            font-size: 9px;
            color: #92400e;
            margin-top: 4px;
            line-height: 1.5;
        }

        /* ══ CHECKED OUT ══ */
        .checked-out-notice {
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            padding: 10px 12px;
            margin-bottom: 10px;
        }
        .checked-out-notice .label {
            font-size: 7.5px;
            letter-spacing: 1.8px;
            text-transform: uppercase;
            color: #64748b;
            font-weight: bold;
        }
        .checked-out-notice .date {
            font-size: 11px;
            font-weight: bold;
            color: #0f172a;
            margin-top: 3px;
        }
        .checked-out-notice .note {
            font-size: 9px;
            color: #475569;
            margin-top: 4px;
            line-height: 1.5;
        }

        /* ══ PAYMENT HISTORY ══ */
        .history {
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            padding: 2px 10px;
            margin-bottom: 10px;
        }
        .history-title {
            font-size: 7.5px;
            letter-spacing: 1.8px;
            text-transform: uppercase;
            color: #94a3b8;
            font-weight: bold;
            padding: 6px 0 3px;
        }
        .history table { width: 100%; border-collapse: collapse; }
        .history td {
            padding: 4px 0;
            font-size: 9.5px;
            color: #334155;
            border-top: 1px solid #f1f5f9;
        }
        .history td.right {
            text-align: right;
            font-weight: bold;
            color: #0f172a;
            font-variant-numeric: tabular-nums;
        }
        .history .txref {
            font-weight: bold;
            color: #0f172a;
            font-size: 9.5px;
        }
        .history .txdate {
            font-size: 8.5px;
            color: #94a3b8;
        }

        /* ══ BRANDED FOOTER ══ */
        .branded {
            background-color: #f8fafc;
            background-image: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%);
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            padding: 9px;
            margin-bottom: 7px;
            text-align: center;
        }
        .branded-inner { width: auto; border-collapse: collapse; margin: 0 auto; }
        .branded-inner > tbody > tr > td { padding: 0; vertical-align: middle; }
        .branded-logo {
            width: 26px;
            height: 26px;
            display: inline-block;
            vertical-align: middle;
            margin-right: 6px;
            object-fit: contain;
        }
        .branded-name {
            font-size: 11px;
            font-weight: bold;
            color: #0f172a;
            display: inline-block;
            vertical-align: middle;
        }
        .branded-contact {
            margin-top: 5px;
            font-size: 9px;
            color: #475569;
        }
        .branded-contact a { color: #475569; text-decoration: none; font-weight: bold; }
        .branded-contact .sep { color: #cbd5e1; margin: 0 5px; }
        .verified {
            display: inline-block;
            margin-top: 5px;
            background-color: #ecfdf5;
            border: 1px solid #a7f3d0;
            color: #047857;
            font-size: 7.5px;
            font-weight: bold;
            letter-spacing: 1.3px;
            text-transform: uppercase;
            padding: 2px 8px;
            border-radius: 10px;
        }

        .footer-note {
            text-align: center;
            font-size: 8px;
            color: #94a3b8;
            line-height: 1.5;
            margin-top: 4px;
        }
    </style>
</head>
<body>

@php
    /* ══════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════ */
    $fmtMoney = function ($n) {
        $s = number_format((float) $n, 2, '.', ',');
        $s = rtrim($s, '0');
        $s = rtrim($s, '.');
        return $s === '' ? '0' : $s;
    };

    /* ══════════════════════════════════════════════════════════════
       DATA EXTRACTION
       ══════════════════════════════════════════════════════════════ */
    $siteInfo  = $r['site'] ?? [];
    $siteName  = trim((string) ($siteInfo['name']     ?? 'Little Dove Investments'));
    $siteEmail = trim((string) ($siteInfo['email']    ?? ''));
    $sitePhone = trim((string) ($siteInfo['phone']    ?? ''));
    $siteWhats = trim((string) ($siteInfo['whatsapp'] ?? ''));

    $cov       = $r['coverage'] ?? null;
    $payments  = $r['payments'] ?? [];
    $customer  = $r['customer'] ?? [];
    $hostel    = $r['hostel']   ?? null;
    $room      = $r['room']     ?? null;

    $receiptNo   = $r['receipt_number'] ?? null;
    $topRef      = $receiptNo ?: ($r['booking_code'] ?? '');
    $topRefLabel = $receiptNo ? 'Receipt No.' : 'Booking Code';

    /* ══════════════════════════════════════════════════════════════
       LOGO — embedded as base64 data URI so Dompdf always renders it.
       Strategy:
         1. data: URI → use as-is
         2. Try local filesystem first (public_path / storage_path)
         3. Fall back to short HTTP fetch
       ══════════════════════════════════════════════════════════════ */
    $siteLogo = trim((string) (
        $siteInfo['logo']         ??
        $siteInfo['logo_url']     ??
        $siteInfo['site_logo']    ??
        $siteInfo['company_logo'] ??
        ''
    ));

    $logoDataUri = '';
    if ($siteLogo !== '') {
        if (stripos($siteLogo, 'data:') === 0) {
            $logoDataUri = $siteLogo;
        } else {
            $binary     = false;
            $isHttp     = (bool) preg_match('#^https?://#i', $siteLogo);
            $extForMime = '';

            $candidatePaths = [];
            if ($isHttp) {
                $urlPath = parse_url($siteLogo, PHP_URL_PATH);
                if ($urlPath) {
                    $clean      = ltrim($urlPath, '/');
                    $extForMime = strtolower(pathinfo($clean, PATHINFO_EXTENSION));
                    $candidatePaths = [
                        public_path($clean),
                        public_path('storage/' . preg_replace('#^storage/#', '', $clean)),
                        storage_path('app/public/' . preg_replace('#^storage/#', '', $clean)),
                    ];
                }
            } else {
                $clean      = ltrim($siteLogo, '/');
                $extForMime = strtolower(pathinfo($clean, PATHINFO_EXTENSION));
                $candidatePaths = [
                    public_path($clean),
                    public_path('storage/' . $clean),
                    storage_path('app/public/' . $clean),
                    base_path($clean),
                ];
            }

            foreach ($candidatePaths as $p) {
                if (@is_file($p)) {
                    $binary = @file_get_contents($p);
                    if ($binary !== false) break;
                }
            }

            if ($binary === false && $isHttp && function_exists('curl_init')) {
                $ch = @curl_init($siteLogo);
                if ($ch) {
                    @curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                    @curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
                    @curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 3);
                    @curl_setopt($ch, CURLOPT_TIMEOUT, 5);
                    @curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
                    $raw = @curl_exec($ch);
                    @curl_close($ch);
                    if ($raw !== false && $raw !== '') $binary = $raw;
                }
            }

            if ($binary !== false && $binary !== '') {
                $mime = 'image/png';
                if (function_exists('finfo_open')) {
                    $finfo = @finfo_open(FILEINFO_MIME_TYPE);
                    if ($finfo) {
                        $detected = @finfo_buffer($finfo, $binary);
                        @finfo_close($finfo);
                        if ($detected && is_string($detected)) $mime = $detected;
                    }
                }
                if ($mime === 'application/octet-stream' || $mime === 'text/plain') {
                    $map = [
                        'png'  => 'image/png',
                        'jpg'  => 'image/jpeg',
                        'jpeg' => 'image/jpeg',
                        'gif'  => 'image/gif',
                        'webp' => 'image/webp',
                        'svg'  => 'image/svg+xml',
                    ];
                    if ($extForMime && isset($map[$extForMime])) $mime = $map[$extForMime];
                }
                $logoDataUri = 'data:' . $mime . ';base64,' . base64_encode($binary);
            }
        }
    }

    /* ══════════════════════════════════════════════════════════════
       CHECKOUT DETECTION
       ══════════════════════════════════════════════════════════════ */
    $checkoutStatuses = [
        'checked_out', 'checkedout', 'checkout', 'check_out',
        'completed', 'complete', 'closed', 'ended',
        'inactive', 'former', 'moved_out', 'vacated', 'left',
    ];

    $isCheckedOut = false;
    $checkoutDate = null;

    $normStatus = function ($v) {
        return strtolower(trim(preg_replace('/[\s\-]+/', '_', (string) $v)));
    };

    $checkSource = function ($src) use (&$isCheckedOut, &$checkoutDate, $checkoutStatuses, $normStatus) {
        if (!is_array($src)) return;
        if (!empty($src['is_checked_out']) || !empty($src['checked_out']) || !empty($src['has_checked_out'])) {
            $isCheckedOut = true;
        }
        if (array_key_exists('is_active', $src) && $src['is_active'] === false) {
            $isCheckedOut = true;
        }
        foreach ([
            'checked_out_at', 'checkout_date',
            'check_out_at',   'check_out_date',
            'left_at', 'ended_at',
            'moved_out_at', 'vacated_at',
        ] as $key) {
            if (!empty($src[$key])) {
                $isCheckedOut = true;
                if (!$checkoutDate) $checkoutDate = $src[$key];
            }
        }
        if (!empty($src['status']) && in_array($normStatus($src['status']), $checkoutStatuses, true)) {
            $isCheckedOut = true;
        }
    };

    $checkSource($r);
    if (!empty($r['booking']))        $checkSource($r['booking']);
    if (!empty($r['coverage']))       $checkSource($r['coverage']);
    if (!empty($r['hostel_booking'])) $checkSource($r['hostel_booking']);
    if (!empty($r['tenancy']))        $checkSource($r['tenancy']);

    /* ══════════════════════════════════════════════════════════════
       BALANCE — only when tenant is STILL in the hostel
       ══════════════════════════════════════════════════════════════ */
    $hasBalance = $cov
        && empty($cov['is_semester_paid'])
        && ($cov['semester_balance'] ?? 0) > 0
        && !$isCheckedOut;

    /* ══════════════════════════════════════════════════════════════
       SEMESTER PROGRESS
       ══════════════════════════════════════════════════════════════ */
    $semesterPct = 0;
    if ($cov && ($cov['semester_amount'] ?? 0) > 0) {
        $semesterPct = min(100, (int) round(((float) $r['amount'] / (float) $cov['semester_amount']) * 100));
    }

    $methodLabel = $r['method'] ?? '';
    if (!empty($r['operator'])) $methodLabel .= ' · ' . $r['operator'];

    /* ══════════════════════════════════════════════════════════════
       META BOXES — exactly like frontend (4 boxes in 2×2 grid)
       ══════════════════════════════════════════════════════════════ */
    $metaBoxes = [
        [
            'label'  => 'Booking code',
            'value'  => $r['booking_code'] ?? '',
            'icon'   => 'R',
            'mono'   => true,
        ],
        [
            'label'  => 'Receipt date',
            'value'  => $r['paid_at'] ? \Carbon\Carbon::parse($r['paid_at'])->format('d M Y') : '—',
            'icon'   => 'D',
            'mono'   => false,
        ],
        [
            'label'  => 'Payment method',
            'value'  => $methodLabel ?: '—',
            'icon'   => 'P',
            'mono'   => false,
        ],
    ];
    if (!empty($r['transaction_id'])) {
        $metaBoxes[] = [
            'label' => 'Transaction ID',
            'value' => $r['transaction_id'],
            'icon'  => 'T',
            'mono'  => true,
        ];
    }
@endphp

{{-- ══ TOP ACCENT BAR ══ --}}
<div class="accent-top"></div>

{{-- ══ RECEIPT NUMBER STRIP — at the very top ══ --}}
@if ($topRef)
    <div class="ref-strip">
        <table>
            <tr>
                <td align="left">
                    <span class="ref-label">{{ $topRefLabel }}</span>
                    <span class="ref-value">{{ $topRef }}</span>
                </td>
                <td align="right">
                    @if ($isCheckedOut)
                        <span class="status-badge status-checked-out">
                            Checked Out
                            @if ($checkoutDate)
                                · {{ \Carbon\Carbon::parse($checkoutDate)->format('d M Y') }}
                            @endif
                        </span>
                    @else
                        <span class="status-badge status-active">Active</span>
                    @endif
                </td>
            </tr>
        </table>
    </div>
@endif

{{-- ══ HEADER ══ --}}
<div class="header" bgcolor="#0284c7">
    <table class="header-table">
        <tr>
            <td valign="top">
                <table class="header-table">
                    <tr>
                        <td class="brand-logo-cell" valign="top">
                            @if ($logoDataUri)
                                <div class="brand-logo-box">
                                    <img src="{{ $logoDataUri }}" alt="{{ $siteName }}">
                                </div>
                            @else
                                <div class="brand-logo-fallback">{{ strtoupper(substr($siteName, 0, 1)) }}</div>
                            @endif
                        </td>
                        <td valign="top">
                            <div class="brand-name">{{ $siteName }}</div>
                            <div class="doc-title">Payment Receipt</div>

                            <div class="badges">
                                <span class="paid-badge">&#10003; Paid</span>
                                @if ($isCheckedOut)
                                    <span class="checkout-badge">Checked Out</span>
                                @endif
                            </div>

                            @if ($siteEmail)
                                <div class="brand-email">{{ $siteEmail }}</div>
                            @endif
                        </td>
                    </tr>
                </table>
            </td>
            <td valign="top" align="right">
                <div class="amount-label">Total Paid</div>
                <div class="amount-value">{{ $fmtMoney($r['amount']) }}</div>
                <div class="amount-currency">{{ $r['currency'] }}</div>
            </td>
        </tr>
    </table>
</div>

{{-- ══ BODY ══ --}}
<div class="body">

    {{-- Meta grid (2×2) ───────────────────────────── --}}
    <table class="meta-table">
        @foreach (array_chunk($metaBoxes, 2) as $row)
            <tr>
                @foreach ($row as $box)
                    <td>
                        <div class="meta-box">
                            <table class="meta-inner">
                                <tr>
                                    <td class="meta-icon-cell">
                                        <div class="meta-icon">{{ $box['icon'] }}</div>
                                    </td>
                                    <td>
                                        <div class="meta-label">{{ $box['label'] }}</div>
                                        <div class="meta-value {{ $box['mono'] ? 'mono' : '' }}">
                                            {{ $box['value'] }}
                                        </div>
                                    </td>
                                </tr>
                            </table>
                        </div>
                    </td>
                @endforeach
                @if (count($row) === 1)
                    <td></td>
                @endif
            </tr>
        @endforeach
    </table>

    <div class="divider"></div>

    {{-- Billed to / Accommodation ───────────────────── --}}
    <table class="billing-table">
        <tr>
            <td>
                <div class="info-title">Billed to</div>
                <div class="info-line strong">{{ $customer['name'] ?? '—' }}</div>
                @if (!empty($customer['email']))
                    <div class="info-line">{{ $customer['email'] }}</div>
                @endif
                @if (!empty($customer['phone']))
                    <div class="info-line">{{ $customer['phone'] }}</div>
                @endif
            </td>
            <td>
                @if ($hostel)
                    <div class="info-title">Accommodation</div>
                    <div class="info-line strong">{{ $hostel['name'] ?? '—' }}</div>
                    @if ($room)
                        <div class="info-line">
                            Room {{ $room['number'] ?? '' }} · {{ $room['type'] ?? '' }}
                        </div>
                    @endif
                    @if (!empty($hostel['campus']))
                        <div class="info-line">{{ $hostel['campus'] }}</div>
                    @endif
                @endif
            </td>
        </tr>
    </table>

    <div class="divider"></div>

    {{-- ══ COVERAGE CARD ══ --}}
    @if ($cov)
        <div class="coverage">
            <table class="coverage-head">
                <tr>
                    <td align="left">
                        <div class="coverage-title">Coverage</div>
                    </td>
                    <td align="right">
                        @if ($isCheckedOut)
                            <span class="status-badge status-checked-out">Checked Out</span>
                        @else
                            <span class="status-badge status-active">Active</span>
                        @endif
                    </td>
                </tr>
            </table>

            <table class="rows">
                <tr>
                    <td>Monthly rate</td>
                    <td class="right">
                        {{ $fmtMoney($cov['rate'] ?? 0) }} {{ $r['currency'] }}
                    </td>
                </tr>
                <tr>
                    <td>Full semester ({{ $cov['semester_months'] ?? 0 }} months)</td>
                    <td class="right">
                        {{ $fmtMoney($cov['semester_amount'] ?? 0) }} {{ $r['currency'] }}
                    </td>
                </tr>
                <tr>
                    <td>Months covered</td>
                    <td class="right">
                        @if (!empty($cov['has_partial']))
                            {{ $cov['full_months'] ?? 0 }} full
                            + {{ $fmtMoney($cov['partial_amount'] ?? 0) }} of {{ $cov['months_touched'] ?? 0 }}
                        @else
                            {{ $cov['full_months'] ?? 0 }} month{{ ($cov['full_months'] ?? 0) == 1 ? '' : 's' }}
                        @endif
                    </td>
                </tr>
            </table>

            @if (($cov['semester_amount'] ?? 0) > 0)
                <div class="progress-wrap">
                    <table class="progress-label">
                        <tr>
                            <td align="left">Semester progress</td>
                            <td align="right" class="right">{{ $semesterPct }}%</td>
                        </tr>
                    </table>
                    <div class="progress-bar">
                        <div class="progress-fill {{ $isCheckedOut ? 'muted' : '' }}"
                             style="width: {{ $semesterPct }}%;"></div>
                    </div>
                </div>
            @endif

            <table class="rows">
                <tr class="total-row">
                    <td class="total-label">Total paid</td>
                    <td class="total-value">
                        {{ $fmtMoney($r['amount']) }}<span class="total-currency">{{ $r['currency'] }}</span>
                    </td>
                </tr>
            </table>
        </div>
    @endif

    {{-- ══ PAYMENT HISTORY ══ --}}
    @if (is_array($payments) && count($payments) > 1)
        <div class="history">
            <div class="history-title">Payment history</div>
            <table>
                @foreach ($payments as $p)
                    <tr>
                        <td>
                            <div class="txref">{{ $p['tx_ref'] ?? 'Payment' }}</div>
                            <div class="txdate">
                                {{ !empty($p['at']) ? \Carbon\Carbon::parse($p['at'])->format('d M Y, H:i') : '—' }}
                            </div>
                        </td>
                        <td class="right">
                            {{ $fmtMoney($p['amount'] ?? 0) }} {{ $r['currency'] }}
                        </td>
                    </tr>
                @endforeach
            </table>
        </div>
    @endif

    {{-- ══ BALANCE — only when tenant is still in the hostel ══ --}}
    @if ($hasBalance)
        <div class="balance">
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                    <td valign="top">
                        <div class="label">Balance to complete semester</div>
                    </td>
                    <td valign="top" align="right">
                        <div class="amount">
                            {{ $fmtMoney($cov['semester_balance'] ?? 0) }}<span class="currency">{{ $r['currency'] }}</span>
                        </div>
                    </td>
                </tr>
            </table>
            <div class="note">
                You have covered {{ $cov['full_months'] ?? 0 }} of {{ $cov['semester_months'] ?? 0 }}
                semester months. Add any amount from your booking status page to
                settle the remaining balance.
            </div>
        </div>
    @endif

    {{-- ══ CHECKED-OUT NOTICE — replaces the balance card ══ --}}
    @if ($isCheckedOut)
        <div class="checked-out-notice">
            <div class="label">Tenancy closed</div>
            @if ($checkoutDate)
                <div class="date">
                    Checked out on {{ \Carbon\Carbon::parse($checkoutDate)->format('d M Y') }}
                </div>
            @endif
            <div class="note">
                This tenancy has been checked out. The details above reflect the
                payments made while you were staying. No further balance is due.
            </div>
        </div>
    @endif

    {{-- ══ BRANDED FOOTER CARD ══ --}}
    <div class="branded">
        <table class="branded-inner">
            <tr>
                @if ($logoDataUri)
                    <td valign="middle">
                        <img src="{{ $logoDataUri }}" alt="{{ $siteName }}" class="branded-logo">
                    </td>
                @endif
                <td valign="middle">
                    <span class="branded-name">{{ $siteName }}</span>
                </td>
            </tr>
        </table>

        <div class="branded-contact">
            @if ($siteEmail)
                <a href="mailto:{{ $siteEmail }}">{{ $siteEmail }}</a>
            @endif
            @if ($sitePhone)
                @if ($siteEmail)
                    <span class="sep">·</span>
                @endif
                <a href="tel:{{ preg_replace('/[^\d+]/', '', $sitePhone) }}">{{ $sitePhone }}</a>
            @endif
            @if ($siteWhats)
                @if ($siteEmail || $sitePhone)
                    <span class="sep">·</span>
                @endif
                <a href="https://wa.me/{{ preg_replace('/\D/', '', $siteWhats) }}">WhatsApp</a>
            @endif
        </div>

        <div class="verified">&#10003; Verified payment</div>
    </div>

    <div class="footer-note">
        This is a computer-generated receipt and does not require a signature.<br>
        Keep a copy for your records.
    </div>

</div>

{{-- ══ BOTTOM ACCENT BAR ══ --}}
<div class="accent-bottom"></div>

</body>
</html>