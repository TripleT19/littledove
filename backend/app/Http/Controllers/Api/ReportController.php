<?php

namespace App\Http\Controllers\Api;

use App\Exports\ReportExport;
use App\Http\Controllers\Controller;
use App\Models\CarBooking;
use App\Models\DailySheet;
use App\Models\Expense;
use App\Models\HostelOccupancy;
use App\Models\Invoice;
use App\Models\Order;
use App\Models\Outlet;
use App\Models\ReportDownload;
use App\Models\Subscription;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Maatwebsite\Excel\Facades\Excel;

class ReportController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       Report catalogue — used by /reports/meta
       ══════════════════════════════════════════════════════════════════ */
    public const REPORT_TYPES = [
        'summary'       => 'Executive Summary',
        'revenue'       => 'Revenue Breakdown',
        'expenses'      => 'Expenses',
        'operations'    => 'Operations / Daily Sheets',
        'subscriptions' => 'Meal Plan Subscriptions',
        'hostels'       => 'Hostel Occupants & Payments',
        'fleet'         => 'Car Hire',
        'invoices'      => 'Invoices',
    ];

    /* ══════════════════════════════════════════════════════════════════
       META
       ══════════════════════════════════════════════════════════════════ */
    public function meta(Request $request)
    {
        $outlets = Outlet::where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'campus']);

        return response()->json([
            'reports' => collect(self::REPORT_TYPES)
                ->map(fn ($label, $key) => ['key' => $key, 'label' => $label])
                ->values(),
            'outlets' => $outlets,
            'formats' => [
                ['key' => 'pdf',   'label' => 'PDF Document',   'ext' => 'pdf'],
                ['key' => 'excel', 'label' => 'Excel Workbook', 'ext' => 'xlsx'],
            ],
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       PREVIEW
       ══════════════════════════════════════════════════════════════════ */
    public function preview(Request $request)
    {
        $filters = $this->readFilters($request);
        $data    = $this->buildData($filters, $request->input('reports', ['summary']));

        return response()->json([
            'filters' => $filters,
            'data'    => $data,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       DOWNLOAD — PDF or Excel + audit log
       ══════════════════════════════════════════════════════════════════ */
    public function download(Request $request)
    {
        $data = $request->validate([
            'reports'   => ['required', 'array', 'min:1'],
            'reports.*' => ['string', 'in:' . implode(',', array_keys(self::REPORT_TYPES))],
            'format'    => ['required', 'in:pdf,excel'],
            'from'      => ['nullable', 'date'],
            'to'        => ['nullable', 'date'],
            'outlet_id' => ['nullable', 'exists:outlets,id'],
        ]);

        $filters    = $this->readFilters($request);
        $reportKeys = array_values(array_unique($data['reports']));
        $reportData = $this->buildData($filters, $reportKeys);

        $timestamp = now()->format('Ymd_His');
        $slug      = count($reportKeys) === 1 ? $reportKeys[0] : 'reports';
        $fileName  = "littledove_{$slug}_{$timestamp}." . ($data['format'] === 'pdf' ? 'pdf' : 'xlsx');

        if ($data['format'] === 'pdf') {
            $pdf = Pdf::loadView('reports.pdf', [
                'title'       => count($reportKeys) === 1
                    ? self::REPORT_TYPES[$reportKeys[0]]
                    : 'Combined Report',
                'from'        => $filters['from'],
                'to'          => $filters['to'],
                'outlet'      => $filters['outlet_name'],
                'generatedAt' => now()->format('d M Y, H:i'),
                'generatedBy' => $request->user()->full_name,
                'data'        => $reportData,
            ])->setPaper('A4', 'landscape');

            $bytes = $pdf->output();
        } else {
            $sheets = collect($reportData)->map(fn ($d) => [
                'title'   => $d['title'],
                'headers' => $d['headers'],
                'rows'    => $d['rows'],
            ])->all();

            $bytes = Excel::raw(new ReportExport($sheets), \Maatwebsite\Excel\Excel::XLSX);
        }

        $rowsCount = collect($reportData)->sum(fn ($d) => count($d['rows']));

        ReportDownload::create([
            'user_id'    => $request->user()->id,
            'reports'    => $reportKeys,
            'format'     => $data['format'],
            'file_name'  => $fileName,
            'filters'    => $filters,
            'rows_count' => $rowsCount,
            'file_size'  => strlen($bytes),
            'ip_address' => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 255),
        ]);

        return response()->streamDownload(
            fn () => print($bytes),
            $fileName,
            [
                'Content-Type' => $data['format'] === 'pdf'
                    ? 'application/pdf'
                    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition' => 'attachment; filename="' . $fileName . '"',
            ]
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       HISTORY
       ══════════════════════════════════════════════════════════════════ */
    public function history(Request $request)
    {
        $query = ReportDownload::with('user:id,full_name,role')
            ->orderByDesc('created_at');

        if (!in_array($request->user()->role, ['admin', 'coo'])) {
            $query->where('user_id', $request->user()->id);
        }

        if ($request->filled('user_id')) $query->where('user_id', $request->integer('user_id'));
        if ($request->filled('format'))  $query->where('format', $request->string('format'));

        return $query->limit(200)->get()->map(fn ($d) => [
            'id'            => $d->id,
            'reports'       => $d->reports,
            'report_labels' => collect($d->reports)
                ->map(fn ($k) => self::REPORT_TYPES[$k] ?? $k)->values(),
            'format'        => $d->format,
            'file_name'     => $d->file_name,
            'file_size'     => $d->file_size,
            'rows_count'    => $d->rows_count,
            'filters'       => $d->filters,
            'created_at'    => $d->created_at?->toIso8601String(),
            'user'          => $d->user ? [
                'id'        => $d->user->id,
                'full_name' => $d->user->full_name,
                'role'      => $d->user->role,
            ] : null,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       BUILD DISPATCHER
       ══════════════════════════════════════════════════════════════════ */
    private function buildData(array $filters, array $reportKeys): array
    {
        $out = [];
        foreach ($reportKeys as $key) {
            $out[$key] = match ($key) {
                'summary'       => $this->summaryReport($filters),
                'revenue'       => $this->revenueReport($filters),
                'expenses'      => $this->expensesReport($filters),
                'operations'    => $this->operationsReport($filters),
                'subscriptions' => $this->subscriptionsReport($filters),
                'hostels'       => $this->hostelsReport($filters),
                'fleet'         => $this->fleetReport($filters),
                'invoices'      => $this->invoicesReport($filters),
                default         => ['title' => 'Unknown', 'headers' => [], 'rows' => []],
            };
        }
        return $out;
    }

    /* ══════════════════════════════════════════════════════════════════
       EXECUTIVE SUMMARY
       ─────────────────────────────────────────────────────────────────
       Uses the same money math as the hostel page so numbers reconcile:
         • Hostels "collected this month" → paid_this_month sums
         • Hostels "prepaid applied" → money that was used to cover the
            current month from future-dated payments
         • Hostels "prepaid remaining" → true future-month prepaid
       Every revenue stream is present.
       ══════════════════════════════════════════════════════════════════ */
    private function summaryReport(array $f): array
    {
        $currentMonth = now()->startOfMonth()->toDateString();

        /* ── Feeds ─────────────────────────────────────────────── */
        $sheets        = $this->sheetScope($f);
        $expenses      = $this->expenseScope($f);
        $subscriptions = $this->subscriptionScope($f);
        $occupancies   = $this->hostelScope($f);
        $carBookings   = $this->carScope($f);
        $orders        = $this->orderScope($f);
        $invoices      = $this->invoiceScope($f);

        /* ── Revenue streams ──────────────────────────────────── */
        $sheetRevenue = (float) $sheets->sum('total_revenue');
        $sheetCost    = (float) $sheets->sum('total_cost');
        $subsRevenue  = (float) $subscriptions->sum('amount_paid');
        $orderRevenue = (float) $orders->sum('total');
        $carRevenue   = (float) $carBookings->sum('total');

        /* Hostels — real numbers, matching the page */
        $hostelCollected = 0.0;
        $hostelPrepaid   = 0.0;
        foreach ($occupancies as $o) {
            $hostelCollected += (float) $o->payments
                ->filter(fn ($p) =>
                    Carbon::parse($p->period_month)->startOfMonth()->toDateString() === $currentMonth
                )->sum('amount');

            $hostelPrepaid += (float) $o->payments
                ->filter(fn ($p) =>
                    Carbon::parse($p->period_month)->startOfMonth()->toDateString() > $currentMonth
                )->sum('amount');
        }

        $invoiceBilled  = (float) $invoices->sum('total');
        $invoicePaid    = (float) $invoices->sum('amount_paid');
        $invoiceBalance = (float) $invoices->sum('balance');

        $expenseTotal = (float) $expenses->sum('amount');

        /* ── Totals ───────────────────────────────────────────── */
        $totalCollected = $sheetRevenue
                        + $subsRevenue
                        + $orderRevenue
                        + $hostelCollected
                        + $carRevenue;

        $grossMargin = $sheetRevenue - $sheetCost;
        $netPosition = $totalCollected - $expenseTotal;
        $marginPct   = $totalCollected > 0
            ? round(($netPosition / $totalCollected) * 100, 1)
            : 0;

        /* ── Rows ─────────────────────────────────────────────── */
        $rows = [];

        $rows[] = ['REVENUE BY STREAM', ''];
        $rows[] = ['  Daily Sheets (approved)',            $this->n($sheetRevenue)];
        $rows[] = ['  Meal Plan Subscriptions',            $this->n($subsRevenue)];
        $rows[] = ['  Restaurant / Café Orders',           $this->n($orderRevenue)];
        $rows[] = ['  Hostels — Collected This Month',     $this->n($hostelCollected)];
        $rows[] = ['  Car Hire',                           $this->n($carRevenue)];
        $rows[] = ['TOTAL REVENUE COLLECTED',              $this->n($totalCollected)];
        $rows[] = ['', ''];

        $rows[] = ['COST OF SALES', ''];
        $rows[] = ['  Food / Sheet Cost',                  $this->n($sheetCost)];
        $rows[] = ['GROSS MARGIN',                         $this->n($grossMargin)];
        $rows[] = ['', ''];

        $rows[] = ['OPERATING EXPENSES', ''];
        $rows[] = ['  Approved Expenses',                  $this->n($expenseTotal)];
        $rows[] = ['NET POSITION',                         $this->n($netPosition)];
        $rows[] = ['NET MARGIN %',                         $marginPct . ' %'];
        $rows[] = ['', ''];

        $rows[] = ['HOSTEL — PAYMENT SNAPSHOT', ''];
        $rows[] = ['  Collected (current month)',          $this->n($hostelCollected)];
        $rows[] = ['  Prepaid (future months on file)',    $this->n($hostelPrepaid)];
        $rows[] = ['', ''];

        $rows[] = ['RECEIVABLES', ''];
        $rows[] = ['  Invoices Billed',                    $this->n($invoiceBilled)];
        $rows[] = ['  Invoices Collected',                 $this->n($invoicePaid)];
        $rows[] = ['  Outstanding Receivables',            $this->n($invoiceBalance)];
        $rows[] = ['', ''];

        $rows[] = ['ACTIVITY COUNTS', ''];
        $rows[] = ['  Approved Daily Sheets',              (string) $sheets->count()];
        $rows[] = ['  Meal Plan Subscriptions',            (string) $subscriptions->count()];
        $rows[] = ['  Café / Restaurant Orders',           (string) $orders->count()];
        $rows[] = ['  Active Hostel Occupants',            (string) $occupancies->count()];
        $rows[] = ['  Car Hire Bookings',                  (string) $carBookings->count()];
        $rows[] = ['  Invoices Issued',                    (string) $invoices->count()];

        return [
            'title'   => 'Executive Summary',
            'headers' => ['Metric', 'Value'],
            'rows'    => $rows,
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       REVENUE BREAKDOWN
       ══════════════════════════════════════════════════════════════════ */
    private function revenueReport(array $f): array
    {
        $rows = [];

        foreach ($this->sheetScope($f) as $s) {
            $rows[] = [
                'Daily Sheet',
                $s->sheet_date?->format('Y-m-d') ?? '—',
                $s->outlet?->name ?? '—',
                $s->preparer?->full_name ?? '—',
                'approved',
                $this->n((float) $s->total_revenue),
            ];
        }

        foreach ($this->subscriptionScope($f) as $s) {
            $rows[] = [
                'Subscription',
                $s->start_date?->format('Y-m-d') ?? '—',
                $s->outlet?->name ?? '—',
                $s->user?->full_name ?? '—',
                $s->meal_type ?? '—',
                $this->n((float) $s->amount_paid),
            ];
        }

        foreach ($this->orderScope($f) as $o) {
            $rows[] = [
                'Order',
                $o->created_at?->format('Y-m-d') ?? '—',
                $o->outlet?->name ?? '—',
                $o->user?->full_name ?? $o->customer_name ?? '—',
                $o->status,
                $this->n((float) $o->total),
            ];
        }

        $currentMonth = now()->startOfMonth()->toDateString();
        foreach ($this->hostelScope($f) as $o) {
            $paid = (float) $o->payments
                ->filter(fn ($p) =>
                    Carbon::parse($p->period_month)->startOfMonth()->toDateString() === $currentMonth
                )->sum('amount');

            $rows[] = [
                'Hostel',
                $currentMonth,
                $o->room?->hostel?->name ?? '—',
                $o->occupant_name ?? $o->user?->full_name ?? '—',
                'monthly',
                $this->n($paid),
            ];
        }

        foreach ($this->carScope($f) as $b) {
            $rows[] = [
                'Car Hire',
                $b->start_datetime?->format('Y-m-d') ?? '—',
                $b->vehicle?->plate_no ?? '—',
                $b->customer_name ?? $b->user?->full_name ?? '—',
                $b->status,
                $this->n((float) $b->total),
            ];
        }

        return [
            'title'   => 'Revenue Breakdown',
            'headers' => ['Stream', 'Date', 'Source / Outlet', 'Customer', 'Status', 'Amount'],
            'rows'    => $rows,
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       EXPENSES
       ══════════════════════════════════════════════════════════════════ */
    private function expensesReport(array $f): array
    {
        $rows = $this->expenseScope($f)
            ->map(fn ($e) => [
                $e->expense_date?->format('Y-m-d') ?? '—',
                $e->outlet?->name ?? '—',
                $this->titleCase($e->category),
                $e->vendor ?? '—',
                $e->description,
                $e->payment_method ?? '—',
                $this->n((float) $e->amount),
            ])
            ->values()->all();

        return [
            'title'   => 'Expenses',
            'headers' => ['Date', 'Outlet', 'Category', 'Vendor', 'Description', 'Method', 'Amount'],
            'rows'    => $rows,
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       OPERATIONS
       ══════════════════════════════════════════════════════════════════ */
    private function operationsReport(array $f): array
    {
        $rows = $this->sheetScope($f)
            ->map(fn ($s) => [
                $s->sheet_date?->format('Y-m-d') ?? '—',
                $s->outlet?->name ?? '—',
                $s->preparer?->full_name ?? '—',
                $s->approver?->full_name ?? '—',
                $s->status,
                (string) $s->items->count(),
                $this->n((float) $s->total_taken_value),
                $this->n((float) $s->total_revenue),
                $this->n((float) $s->total_cost),
            ])
            ->values()->all();

        return [
            'title'   => 'Operations — Daily Sheets',
            'headers' => ['Date', 'Outlet', 'Prepared By', 'Approved By', 'Status', 'Items', 'Taken', 'Revenue', 'Cost'],
            'rows'    => $rows,
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       SUBSCRIPTIONS
       ══════════════════════════════════════════════════════════════════ */
    private function subscriptionsReport(array $f): array
    {
        $rows = $this->subscriptionScope($f)
            ->map(fn ($s) => [
                $s->user?->full_name ?? '—',
                $s->outlet?->name ?? '—',
                $this->titleCase($s->meal_type ?? ''),
                (string) ($s->months ?? 0),
                $this->n((float) ($s->monthly_rate ?? 0)),
                $s->start_date?->format('Y-m-d') ?? '—',
                $s->end_date?->format('Y-m-d') ?? '—',
                $this->n((float) $s->amount_paid),
                $s->status,
            ])
            ->values()->all();

        return [
            'title'   => 'Meal Plan Subscriptions',
            'headers' => [
                'Subscriber', 'Outlet', 'Plan', 'Months',
                'Rate / Month', 'Start', 'End', 'Paid', 'Status',
            ],
            'rows'    => $rows,
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       HOSTELS — per-occupant full payment details
       ─────────────────────────────────────────────────────────────────
       Uses the exact same math as the hostel page:
         • paid_this_month    → sum of payments in the current month
         • prepaid_total      → raw sum of future-month payments
         • prepaid_applied    → prepaid portion used to cover current
         • prepaid_remaining  → what's actually left for future
         • balance_this_month → current-month charge MINUS paid MINUS prepaid_applied
       ══════════════════════════════════════════════════════════════════ */
    private function hostelsReport(array $f): array
    {
        $currentMonth = now()->startOfMonth()->toDateString();
        $occupancies  = $this->hostelScope($f);

        $rows = $occupancies->map(function (HostelOccupancy $o) use ($currentMonth) {
            $charge = (float) $o->amount_per_bed_per_month;

            $paidThisMonth = (float) $o->payments
                ->filter(fn ($p) =>
                    Carbon::parse($p->period_month)->startOfMonth()->toDateString() === $currentMonth
                )->sum('amount');

            $prepaidTotal = (float) $o->payments
                ->filter(fn ($p) =>
                    Carbon::parse($p->period_month)->startOfMonth()->toDateString() > $currentMonth
                )->sum('amount');

            $prepaidMonths = $o->payments
                ->filter(fn ($p) =>
                    Carbon::parse($p->period_month)->startOfMonth()->toDateString() > $currentMonth
                )
                ->map(fn ($p) =>
                    Carbon::parse($p->period_month)->startOfMonth()->toDateString()
                )
                ->unique()
                ->count();

            /* Apply prepaid against current-month unpaid */
            $unpaidCurrent      = max(0, $charge - $paidThisMonth);
            $appliedFromPrepaid = min($prepaidTotal, $unpaidCurrent);
            $balanceThisMonth   = max(0, $unpaidCurrent - $appliedFromPrepaid);
            $prepaidRemaining   = $prepaidTotal - $appliedFromPrepaid;

            $lifetimePaid    = (float) $o->payments->sum('amount');
            $paidMonthsCount = $o->payments
                ->map(fn ($p) => Carbon::parse($p->period_month)->startOfMonth()->toDateString())
                ->unique()
                ->count();

            return [
                $o->occupant_name ?? $o->user?->full_name ?? '—',
                $o->room?->hostel?->name ?? '—',
                $o->room?->room_number ?? '—',
                $o->check_in?->format('Y-m-d') ?? '—',
                $o->effective_payment_start?->format('Y-m') ?? '—',
                $this->n($charge),
                $this->n($paidThisMonth),
                $prepaidRemaining > 0 ? $this->n($prepaidRemaining) : '—',
                $prepaidMonths > 0 ? "{$prepaidMonths} mo" : '—',
                $balanceThisMonth > 0 ? $this->n($balanceThisMonth) : '✓ Settled',
                $this->n($lifetimePaid),
                (string) $paidMonthsCount,
            ];
        })->values()->all();

        /* Totals row */
        $totalExpected   = 0.0;
        $totalPaidMonth  = 0.0;
        $totalPrepaidRem = 0.0;
        $totalBalance    = 0.0;
        $totalLifetime   = 0.0;

        foreach ($occupancies as $o) {
            $charge = (float) $o->amount_per_bed_per_month;

            $paidThisMonth = (float) $o->payments
                ->filter(fn ($p) =>
                    Carbon::parse($p->period_month)->startOfMonth()->toDateString() === $currentMonth
                )->sum('amount');

            $prepaidTotal = (float) $o->payments
                ->filter(fn ($p) =>
                    Carbon::parse($p->period_month)->startOfMonth()->toDateString() > $currentMonth
                )->sum('amount');

            $unpaidCurrent      = max(0, $charge - $paidThisMonth);
            $appliedFromPrepaid = min($prepaidTotal, $unpaidCurrent);
            $balanceThisMonth   = max(0, $unpaidCurrent - $appliedFromPrepaid);
            $prepaidRemaining   = $prepaidTotal - $appliedFromPrepaid;
            $lifetimePaid       = (float) $o->payments->sum('amount');

            $totalExpected   += $charge;
            $totalPaidMonth  += $paidThisMonth;
            $totalPrepaidRem += $prepaidRemaining;
            $totalBalance    += $balanceThisMonth;
            $totalLifetime   += $lifetimePaid;
        }

        $rows[] = [
            'TOTAL',
            '',
            '',
            '',
            '',
            $this->n($totalExpected),
            $this->n($totalPaidMonth),
            $totalPrepaidRem > 0 ? $this->n($totalPrepaidRem) : '—',
            '',
            $totalBalance > 0 ? $this->n($totalBalance) : '✓',
            $this->n($totalLifetime),
            '',
        ];

        return [
            'title'   => 'Hostel Occupants & Payments',
            'headers' => [
                'Occupant', 'Hostel', 'Room', 'Check-in', 'Billing Start',
                'Monthly Rate', 'Paid This Month', 'Prepaid',
                'Ahead', 'Outstanding', 'Lifetime Paid', 'Months Paid',
            ],
            'rows'    => $rows,
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       FLEET / CAR HIRE
       ══════════════════════════════════════════════════════════════════ */
    private function fleetReport(array $f): array
    {
        $rows = $this->carScope($f)
            ->map(fn ($b) => [
                $b->booking_no,
                $b->vehicle?->plate_no ?? '—',
                trim(($b->vehicle?->make ?? '') . ' ' . ($b->vehicle?->model ?? '')),
                $b->customer_name ?? $b->user?->full_name ?? '—',
                $b->start_datetime?->format('Y-m-d') ?? '—',
                $b->end_datetime?->format('Y-m-d') ?? '—',
                $b->with_driver ? 'Driver' : 'Self-drive',
                $b->status,
                $this->n((float) $b->total),
            ])
            ->values()->all();

        return [
            'title'   => 'Car Hire Bookings',
            'headers' => [
                'Booking #', 'Plate', 'Vehicle', 'Customer',
                'Start', 'End', 'Type', 'Status', 'Total',
            ],
            'rows'    => $rows,
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       INVOICES
       ══════════════════════════════════════════════════════════════════ */
    private function invoicesReport(array $f): array
    {
        $rows = $this->invoiceScope($f)
            ->map(fn ($i) => [
                (string) $i->invoice_number,
                $i->invoice_date?->format('Y-m-d') ?? '—',
                $i->bill_to,
                $i->attention ?? '—',
                $this->n((float) $i->total),
                $this->n((float) $i->amount_paid),
                $this->n((float) $i->balance),
                $i->status,
            ])
            ->values()->all();

        return [
            'title'   => 'Invoices',
            'headers' => ['Invoice #', 'Date', 'Bill To', 'Attention', 'Total', 'Paid', 'Balance', 'Status'],
            'rows'    => $rows,
        ];
    }

    /* ══════════════════════════════════════════════════════════════════
       SCOPES
       ══════════════════════════════════════════════════════════════════ */
    private function sheetScope(array $f)
    {
        return DailySheet::with([
                'outlet:id,name',
                'preparer:id,full_name',
                'approver:id,full_name',
                'items',
            ])
            ->where('status', 'approved')
            ->when($f['from'],      fn ($q) => $q->where('sheet_date', '>=', $f['from']))
            ->when($f['to'],        fn ($q) => $q->where('sheet_date', '<=', $f['to']))
            ->when($f['outlet_id'], fn ($q) => $q->where('outlet_id', $f['outlet_id']))
            ->orderBy('sheet_date')
            ->get();
    }

    private function expenseScope(array $f)
    {
        return Expense::with(['outlet:id,name'])
            ->where('status', 'approved')
            ->when($f['from'],      fn ($q) => $q->where('expense_date', '>=', $f['from']))
            ->when($f['to'],        fn ($q) => $q->where('expense_date', '<=', $f['to']))
            ->when($f['outlet_id'], fn ($q) => $q->where('outlet_id', $f['outlet_id']))
            ->orderBy('expense_date')
            ->get();
    }

    private function subscriptionScope(array $f)
    {
        return Subscription::with([
                'user:id,full_name',
                'outlet:id,name',
            ])
            ->whereIn('status', ['active'])
            ->when($f['from'],      fn ($q) => $q->where('start_date', '>=', $f['from']))
            ->when($f['to'],        fn ($q) => $q->where('start_date', '<=', $f['to']))
            ->when($f['outlet_id'], fn ($q) => $q->where('outlet_id', $f['outlet_id']))
            ->orderByDesc('start_date')
            ->get();
    }

    private function hostelScope(array $f)
    {
        return HostelOccupancy::with([
                'user:id,full_name',
                'room:id,hostel_id,room_number',
                'room.hostel:id,name',
                'payments',
            ])
            ->where('is_active', true)
            ->orderBy('check_in')
            ->get();
    }

    private function carScope(array $f)
    {
        return CarBooking::with([
                'vehicle:id,plate_no,make,model',
                'user:id,full_name',
            ])
            ->whereIn('status', ['completed', 'ongoing'])
            ->when($f['from'], fn ($q) => $q->where('created_at', '>=', $f['from']))
            ->when($f['to'],   fn ($q) => $q->where('created_at', '<=', $f['to'] . ' 23:59:59'))
            ->orderByDesc('created_at')
            ->get();
    }

    private function orderScope(array $f)
    {
        return Order::with(['outlet:id,name', 'user:id,full_name'])
            ->whereIn('status', ['completed', 'delivered'])
            ->when($f['from'],      fn ($q) => $q->where('created_at', '>=', $f['from']))
            ->when($f['to'],        fn ($q) => $q->where('created_at', '<=', $f['to'] . ' 23:59:59'))
            ->when($f['outlet_id'], fn ($q) => $q->where('outlet_id', $f['outlet_id']))
            ->orderByDesc('created_at')
            ->get();
    }

    private function invoiceScope(array $f)
    {
        return Invoice::query()
            ->when($f['from'], fn ($q) => $q->where('invoice_date', '>=', $f['from']))
            ->when($f['to'],   fn ($q) => $q->where('invoice_date', '<=', $f['to']))
            ->orderByDesc('invoice_date')
            ->get();
    }

    /* ══════════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════════ */
    private function readFilters(Request $request): array
    {
        $outletId = $request->filled('outlet_id') ? $request->integer('outlet_id') : null;

        return [
            'from'         => $request->filled('from') ? $request->date('from')->toDateString() : null,
            'to'           => $request->filled('to')   ? $request->date('to')->toDateString()   : null,
            'outlet_id'    => $outletId,
            'outlet_name'  => $outletId ? Outlet::find($outletId)?->name : null,
            'generated_by' => $request->user()?->full_name,
        ];
    }

    private function n(float $value): string
    {
        return number_format($value, 2);
    }

    private function titleCase(?string $s): string
    {
        if (!$s) return '—';
        return str_replace('_', ' ', ucwords($s, '_'));
    }
}