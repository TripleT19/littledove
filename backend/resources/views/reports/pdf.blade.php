<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>{{ $title }}</title>
<style>
    @page { margin: 28px 24px 40px 24px; }
    body {
        font-family: DejaVu Sans, sans-serif;
        font-size: 9px;
        color: #1e293b;
        line-height: 1.35;
    }

    /* ── Document header ───────────────────────────────────────── */
    .doc-header {
        border-bottom: 2px solid #0ea5e9;
        padding-bottom: 12px;
        margin-bottom: 18px;
    }
    .doc-header table { width: 100%; border: none; }
    .doc-header td { border: none; padding: 0; vertical-align: top; }

    .brand-name {
        font-size: 18px; font-weight: 700; color: #0f172a;
        letter-spacing: -0.4px;
    }
    .brand-sub {
        font-size: 8px; color: #94a3b8; text-transform: uppercase;
        letter-spacing: 2.4px; margin-top: 3px; font-weight: 600;
    }
    .doc-meta {
        text-align: right; font-size: 9px; color: #475569; line-height: 1.5;
    }
    .doc-meta .title {
        font-weight: 700; color: #0f172a; font-size: 12px;
        margin-bottom: 3px; text-transform: uppercase;
        letter-spacing: 0.6px;
    }
    .doc-meta strong { color: #0f172a; }

    /* ── Report block ──────────────────────────────────────────── */
    .report { margin-bottom: 26px; page-break-inside: auto; }
    .report-title {
        font-size: 12px; font-weight: 700; color: #0ea5e9;
        text-transform: uppercase; letter-spacing: 1.2px;
        padding-bottom: 5px;
        border-bottom: 1.5px solid #e2e8f0;
        margin-bottom: 10px;
    }

    /* ── Data table ────────────────────────────────────────────── */
    table.data {
        width: 100%; border-collapse: collapse;
        page-break-inside: auto;
    }
    table.data thead {
        display: table-header-group;
        background: #0ea5e9;
    }
    table.data th {
        text-align: left; padding: 6px 6px;
        font-size: 7.5px; font-weight: 700; color: #ffffff;
        text-transform: uppercase; letter-spacing: 0.35px;
        white-space: nowrap;
    }
    table.data td {
        padding: 5px 6px;
        border-bottom: 1px solid #f1f5f9;
        font-size: 8.5px;
        vertical-align: top;
        word-wrap: break-word;
    }
    table.data tbody tr:nth-child(even) td { background: #f8fafc; }
    table.data tr { page-break-inside: avoid; }

    /* Alignment helpers */
    td.num, th.num     { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    td.mono, th.mono   { font-family: ui-monospace, Menlo, monospace; font-size: 8px; }

    /* Row emphasis */
    tr.section-row td {
        background: #e0f2fe !important;
        font-weight: 700;
        color: #075985;
        text-transform: uppercase;
        font-size: 7.5px;
        letter-spacing: 0.8px;
        padding: 5px 6px;
    }
    tr.total-row td {
        background: #f0fdf4 !important;
        font-weight: 700;
        color: #065f46;
        border-top: 1.5px solid #10b981;
    }
    tr.spacer-row td {
        height: 6px;
        border: none;
        background: #ffffff !important;
    }

    .empty-state {
        padding: 20px;
        text-align: center;
        color: #94a3b8;
        font-style: italic;
        font-size: 10px;
        background: #f8fafc;
        border: 1px dashed #e2e8f0;
        border-radius: 6px;
    }

    /* ── Footer ────────────────────────────────────────────────── */
    .doc-footer {
        position: fixed;
        bottom: -28px; left: 0; right: 0;
        text-align: center;
        font-size: 7.5px; color: #94a3b8;
        border-top: 1px solid #e2e8f0;
        padding-top: 5px;
    }
    .doc-footer .pagenum:after { content: counter(page); }
</style>
</head>
<body>

{{-- ══════════════════════════════════════════════════════════════════
     DOCUMENT HEADER
     ══════════════════════════════════════════════════════════════════ --}}
<div class="doc-header">
    <table>
        <tr>
            <td>
                <div class="brand-name">Little Dove</div>
                <div class="brand-sub">Multi-Service System</div>
            </td>
            <td class="doc-meta">
                <div class="title">{{ $title }}</div>
                <div>
                    Period: <strong>{{ $from ?? 'All time' }}</strong>
                    &nbsp;→&nbsp;
                    <strong>{{ $to ?? 'Today' }}</strong>
                </div>
                @if(!empty($outlet))
                    <div>Outlet: <strong>{{ $outlet }}</strong></div>
                @endif
                <div>Generated: <strong>{{ $generatedAt }}</strong></div>
                <div>By: <strong>{{ $generatedBy }}</strong></div>
            </td>
        </tr>
    </table>
</div>

{{-- ══════════════════════════════════════════════════════════════════
     REPORTS
     ══════════════════════════════════════════════════════════════════ --}}
@foreach($data as $reportKey => $report)
    <div class="report">
        <div class="report-title">{{ $report['title'] }}</div>

        @if(empty($report['rows']))
            <div class="empty-state">
                No records for the selected period.
            </div>
        @else
            <table class="data">
                <thead>
                    <tr>
                        @foreach($report['headers'] as $header)
                            @php
                                $h = strtolower($header);
                                $isNum = false;
                                foreach ([
                                    'total','amount','revenue','cost','margin',
                                    'paid','balance','value','rate','price',
                                    'charge','mwk','owed','outstanding',
                                    'prepaid','lifetime',
                                ] as $kw) {
                                    if (str_contains($h, $kw)) { $isNum = true; break; }
                                }
                                $isMono = false;
                                foreach (['booking #','invoice #','plate','vin','reference'] as $kw) {
                                    if (str_contains($h, $kw)) { $isMono = true; break; }
                                }
                                $cls = $isNum ? 'num' : ($isMono ? 'mono' : '');
                            @endphp
                            <th class="{{ $cls }}">{{ $header }}</th>
                        @endforeach
                    </tr>
                </thead>
                <tbody>
                    @foreach($report['rows'] as $row)
                        @php
                            $firstCell = (string) ($row[0] ?? '');
                            $isSection = $firstCell === strtoupper($firstCell)
                                      && strlen($firstCell) > 3
                                      && !preg_match('/[0-9]/', $firstCell)
                                      && !str_starts_with($firstCell, '  ');

                            $isTotal = str_starts_with($firstCell, 'TOTAL')
                                    || str_starts_with($firstCell, 'NET ')
                                    || str_starts_with($firstCell, 'GROSS')
                                    || $firstCell === 'TOTAL';

                            $isSpacer = $firstCell === ''
                                     && (count($row) === 0 || trim((string) ($row[1] ?? '')) === '');

                            $rowClass = $isSpacer ? 'spacer-row'
                                      : ($isSection ? 'section-row'
                                      : ($isTotal ? 'total-row' : ''));
                        @endphp

                        <tr class="{{ $rowClass }}">
                            @foreach($row as $colIndex => $cell)
                                @php
                                    $header = $report['headers'][$colIndex] ?? '';
                                    $h = strtolower($header);

                                    $isNum = false;
                                    foreach ([
                                        'total','amount','revenue','cost','margin',
                                        'paid','balance','value','rate','price',
                                        'charge','mwk','owed','outstanding',
                                        'prepaid','lifetime',
                                    ] as $kw) {
                                        if (str_contains($h, $kw)) { $isNum = true; break; }
                                    }
                                    $isMono = false;
                                    foreach (['booking #','invoice #','plate','vin','reference'] as $kw) {
                                        if (str_contains($h, $kw)) { $isMono = true; break; }
                                    }
                                    $cls = $isNum ? 'num' : ($isMono ? 'mono' : '');
                                @endphp
                                <td class="{{ $cls }}">{{ $cell ?? '—' }}</td>
                            @endforeach
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    </div>
@endforeach

{{-- ══════════════════════════════════════════════════════════════════
     FOOTER
     ══════════════════════════════════════════════════════════════════ --}}
<div class="doc-footer">
    Little Dove · Mzuzu, Malawi · {{ $generatedAt }} · Page <span class="pagenum"></span>
</div>

</body>
</html>