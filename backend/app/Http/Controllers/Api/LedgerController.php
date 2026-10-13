<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Contractor;
use App\Models\Project;
use App\Models\ProjectPayment;
use App\Models\ProjectWorkEntry;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LedgerController extends Controller
{
    public const PROJECT_TYPES = [
        'building'      => 'Building',
        'renovation'    => 'Renovation',
        'maintenance'   => 'Maintenance',
        'electrical'    => 'Electrical',
        'plumbing'      => 'Plumbing',
        'painting'      => 'Painting',
        'roofing'       => 'Roofing',
        'landscaping'   => 'Landscaping',
        'other'         => 'Other',
    ];

    public const PROJECT_STATUSES = [
        'planning'    => 'Planning',
        'in_progress' => 'In Progress',
        'on_hold'     => 'On Hold',
        'completed'   => 'Completed',
        'cancelled'   => 'Cancelled',
    ];

    public const ENTRY_STATUSES = [
        'pending'     => 'Pending',
        'in_progress' => 'In Progress',
        'completed'   => 'Completed',
    ];

    public const PAYMENT_METHODS = [
        'cash'         => 'Cash',
        'mobile_money' => 'Mobile Money',
        'bank'         => 'Bank Transfer',
        'cheque'       => 'Cheque',
        'voucher'      => 'Voucher',
    ];

    /* ══════════════════════════════════════════════════════════════════
       STATS — overall aggregations
       ══════════════════════════════════════════════════════════════════ */
    public function stats()
    {
        $projectStatus = Project::selectRaw('status, COUNT(*) as count')
            ->groupBy('status')->pluck('count', 'status');

        $budgetTotal = (float) Project::sum('budget');
        $workTotal   = (float) ProjectWorkEntry::sum('amount');
        $paidTotal   = (float) ProjectPayment::sum('amount');
        $balance     = $workTotal - $paidTotal;

        $contractorBalances = Contractor::with([])->get()->map(fn ($c) => [
            'id'        => $c->id,
            'name'      => $c->name,
            'work'      => $c->work_total,
            'paid'      => $c->paid_total,
            'balance'   => $c->balance,
        ]);

        $withBalance   = $contractorBalances->where('balance', '>', 0.01);
        $totalOwed     = (float) $withBalance->sum('balance');
        $overpaid      = (float) $contractorBalances->where('balance', '<', -0.01)->sum('balance');

        return response()->json([
            'projects' => [
                'total'     => (int) $projectStatus->sum(),
                'planning'  => (int) ($projectStatus['planning'] ?? 0),
                'active'    => (int) ($projectStatus['in_progress'] ?? 0),
                'on_hold'   => (int) ($projectStatus['on_hold'] ?? 0),
                'completed' => (int) ($projectStatus['completed'] ?? 0),
                'cancelled' => (int) ($projectStatus['cancelled'] ?? 0),
                'budget'    => $budgetTotal,
            ],
            'contractors' => [
                'total'         => $contractorBalances->count(),
                'with_balance'  => $withBalance->count(),
                'total_owed'    => $totalOwed,
                'overpaid'      => abs($overpaid),
            ],
            'financials' => [
                'work_total'   => $workTotal,
                'paid_total'   => $paidTotal,
                'balance'      => $balance,
                'budget_total' => $budgetTotal,
                'budget_used'  => $budgetTotal > 0 ? round(($workTotal / $budgetTotal) * 100, 1) : 0,
            ],
            'entries' => [
                'total'       => ProjectWorkEntry::count(),
                'pending'     => ProjectWorkEntry::where('status', 'pending')->count(),
                'in_progress' => ProjectWorkEntry::where('status', 'in_progress')->count(),
                'completed'   => ProjectWorkEntry::where('status', 'completed')->count(),
            ],
            'meta' => [
                'project_types'    => $this->keyed(self::PROJECT_TYPES),
                'project_statuses' => $this->keyed(self::PROJECT_STATUSES),
                'entry_statuses'   => $this->keyed(self::ENTRY_STATUSES),
                'payment_methods'  => $this->keyed(self::PAYMENT_METHODS),
            ],
        ]);
    }

    private function keyed(array $map): array
    {
        return collect($map)->map(fn ($label, $key) => ['key' => $key, 'label' => $label])->values()->all();
    }

    /* ══════════════════════════════════════════════════════════════════
       PROJECTS
       ══════════════════════════════════════════════════════════════════ */
    public function projects(Request $request)
    {
        $query = Project::with(['outlet:id,name', 'creator:id,full_name'])
            ->orderByDesc('created_at');

        if ($request->filled('status')) $query->where('status', $request->string('status'));
        if ($request->filled('type'))   $query->where('type', $request->string('type'));
        if ($request->filled('outlet_id')) $query->where('outlet_id', $request->integer('outlet_id'));
        if ($request->filled('search')) {
            $s = $request->string('search')->toString();
            $query->where(function ($q) use ($s) {
                $q->where('name', 'like', "%{$s}%")
                  ->orWhere('description', 'like', "%{$s}%");
            });
        }

        return $query->get()->map(fn (Project $p) => $this->serializeProject($p));
    }

    public function storeProject(Request $request)
    {
        $data = $request->validate([
            'name'               => ['required', 'string', 'max:255'],
            'description'        => ['nullable', 'string', 'max:2000'],
            'type'               => ['required', 'string', 'max:40', 'in:' . implode(',', array_keys(self::PROJECT_TYPES))],
            'status'             => ['sometimes', 'string', 'max:30', 'in:' . implode(',', array_keys(self::PROJECT_STATUSES))],
            'budget'             => ['nullable', 'numeric', 'min:0'],
            'start_date'         => ['nullable', 'date'],
            'expected_end_date'  => ['nullable', 'date', 'after_or_equal:start_date'],
            'actual_end_date'    => ['nullable', 'date'],
            'outlet_id'          => ['nullable', 'exists:outlets,id'],
            'notes'              => ['nullable', 'string', 'max:2000'],
        ]);

        $data['status']     = $data['status'] ?? 'planning';
        $data['budget']     = $data['budget'] ?? 0;
        $data['created_by'] = $request->user()->id;

        $project = Project::create($data);

        return response()->json(
            $this->serializeProject($project->load(['outlet', 'creator'])),
            201
        );
    }

    public function updateProject(Request $request, Project $project)
    {
        $data = $request->validate([
            'name'               => ['sometimes', 'string', 'max:255'],
            'description'        => ['nullable', 'string', 'max:2000'],
            'type'               => ['sometimes', 'string', 'max:40', 'in:' . implode(',', array_keys(self::PROJECT_TYPES))],
            'status'             => ['sometimes', 'string', 'max:30', 'in:' . implode(',', array_keys(self::PROJECT_STATUSES))],
            'budget'             => ['nullable', 'numeric', 'min:0'],
            'start_date'         => ['nullable', 'date'],
            'expected_end_date'  => ['nullable', 'date'],
            'actual_end_date'    => ['nullable', 'date'],
            'outlet_id'          => ['nullable', 'exists:outlets,id'],
            'notes'              => ['nullable', 'string', 'max:2000'],
        ]);

        $project->update($data);

        return $this->serializeProject(
            $project->fresh()->load(['outlet', 'creator'])
        );
    }

    public function destroyProject(Project $project)
    {
        if ($project->workEntries()->exists() || $project->payments()->exists()) {
            return response()->json([
                'error' => 'Cannot delete — this project has recorded work or payments. Mark it as cancelled instead.',
            ], 422);
        }

        $project->delete();
        return response()->json(['message' => 'Project deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       CONTRACTORS
       ══════════════════════════════════════════════════════════════════ */
    public function contractors(Request $request)
    {
        $query = Contractor::query()->orderBy('name');

        if ($request->filled('search')) {
            $s = $request->string('search')->toString();
            $query->where(function ($q) use ($s) {
                $q->where('name', 'like', "%{$s}%")
                  ->orWhere('phone', 'like', "%{$s}%")
                  ->orWhere('specialty', 'like', "%{$s}%");
            });
        }
        if ($request->filled('active')) {
            $query->where('is_active', $request->boolean('active'));
        }

        return $query->get()->map(fn (Contractor $c) => $this->serializeContractor($c));
    }

    public function storeContractor(Request $request)
    {
        $data = $request->validate([
            'name'      => ['required', 'string', 'max:255'],
            'phone'     => ['nullable', 'string', 'max:50'],
            'email'     => ['nullable', 'email', 'max:255'],
            'specialty' => ['nullable', 'string', 'max:100'],
            'notes'     => ['nullable', 'string', 'max:2000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $data['is_active'] = $data['is_active'] ?? true;

        $contractor = Contractor::create($data);

        return response()->json($this->serializeContractor($contractor), 201);
    }

    public function updateContractor(Request $request, Contractor $contractor)
    {
        $data = $request->validate([
            'name'      => ['sometimes', 'string', 'max:255'],
            'phone'     => ['nullable', 'string', 'max:50'],
            'email'     => ['nullable', 'email', 'max:255'],
            'specialty' => ['nullable', 'string', 'max:100'],
            'notes'     => ['nullable', 'string', 'max:2000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $contractor->update($data);

        return $this->serializeContractor($contractor->fresh());
    }

    public function destroyContractor(Contractor $contractor)
    {
        if ($contractor->workEntries()->exists() || $contractor->payments()->exists()) {
            return response()->json([
                'error' => 'Cannot delete — this contractor has work entries or payments. Mark them inactive instead.',
            ], 422);
        }

        $contractor->delete();
        return response()->json(['message' => 'Contractor deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       CONTRACTOR STATEMENT — full ledger with running balance
       ══════════════════════════════════════════════════════════════════ */
    public function statement(Request $request, Contractor $contractor)
    {
        /* Query params: ?from= ?to= (dates) ?project_id= */
        $from = $request->filled('from') ? $request->date('from')->toDateString() : null;
        $to   = $request->filled('to')   ? $request->date('to')->toDateString()   : null;
        $projectId = $request->filled('project_id') ? $request->integer('project_id') : null;

        /* Fetch work entries */
        $workQuery = ProjectWorkEntry::with(['project:id,name', 'recorder:id,full_name'])
            ->where('contractor_id', $contractor->id);
        if ($from) $workQuery->where('entry_date', '>=', $from);
        if ($to)   $workQuery->where('entry_date', '<=', $to);
        if ($projectId) $workQuery->where('project_id', $projectId);
        $entries = $workQuery->get();

        /* Fetch payments */
        $payQuery = ProjectPayment::with(['project:id,name', 'recorder:id,full_name'])
            ->where('contractor_id', $contractor->id);
        if ($from) $payQuery->where('payment_date', '>=', $from);
        if ($to)   $payQuery->where('payment_date', '<=', $to);
        if ($projectId) $payQuery->where('project_id', $projectId);
        $payments = $payQuery->get();

        /* Build combined ledger */
        $ledger = collect()
            ->merge($entries->map(fn ($e) => [
                'id'         => "work-{$e->id}",
                'type'       => 'work',
                'date'       => $e->entry_date->toDateString(),
                'description'=> $e->description,
                'project'    => $e->project?->only(['id', 'name']),
                'status'     => $e->status,
                'debit'      => (float) $e->amount,
                'credit'     => 0.0,
                'notes'      => $e->notes,
                'reference'  => null,
                'method'     => null,
                'recorder'   => $e->recorder?->full_name,
                'raw_id'     => $e->id,
            ]))
            ->merge($payments->map(fn ($p) => [
                'id'         => "pay-{$p->id}",
                'type'       => 'payment',
                'date'       => $p->payment_date->toDateString(),
                'description'=> "Payment to {$contractor->name}",
                'project'    => $p->project?->only(['id', 'name']),
                'status'     => 'paid',
                'debit'      => 0.0,
                'credit'     => (float) $p->amount,
                'notes'      => $p->notes,
                'reference'  => $p->reference,
                'method'     => $p->payment_method,
                'recorder'   => $p->recorder?->full_name,
                'raw_id'     => $p->id,
            ]))
            ->sortBy([['date', 'asc'], ['id', 'asc']])
            ->values();

        /* Compute running balance */
        $balance = 0;
        $ledger = $ledger->map(function ($row) use (&$balance) {
            $balance += $row['debit'] - $row['credit'];
            $row['running_balance'] = $balance;
            return $row;
        });

        /* Per-project breakdown */
        $projectIds = collect()
            ->merge($entries->pluck('project_id'))
            ->merge($payments->pluck('project_id'))
            ->unique()
            ->filter()
            ->values();

        $byProject = $projectIds->map(function ($pid) use ($entries, $payments) {
            $work = (float) $entries->where('project_id', $pid)->sum('amount');
            $paid = (float) $payments->where('project_id', $pid)->sum('amount');
            $project = Project::find($pid);
            return [
                'project_id'   => $pid,
                'project_name' => $project?->name,
                'work_total'   => $work,
                'paid_total'   => $paid,
                'balance'      => $work - $paid,
            ];
        })->sortByDesc('balance')->values();

        $workTotal = (float) $entries->sum('amount');
        $paidTotal = (float) $payments->sum('amount');

        return response()->json([
            'contractor' => $this->serializeContractor($contractor),
            'range' => ['from' => $from, 'to' => $to, 'project_id' => $projectId],
            'summary' => [
                'work_total'      => $workTotal,
                'paid_total'      => $paidTotal,
                'balance'         => $workTotal - $paidTotal,
                'entries_count'   => $entries->count(),
                'payments_count'  => $payments->count(),
                'projects_count'  => $projectIds->count(),
            ],
            'by_project' => $byProject,
            'ledger'     => $ledger,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       WORK ENTRIES
       ══════════════════════════════════════════════════════════════════ */
    public function workEntries(Request $request)
    {
        $query = ProjectWorkEntry::with([
                'project:id,name',
                'contractor:id,name',
                'recorder:id,full_name',
            ])
            ->orderByDesc('entry_date')
            ->orderByDesc('id');

        if ($request->filled('project_id'))    $query->where('project_id', $request->integer('project_id'));
        if ($request->filled('contractor_id')) $query->where('contractor_id', $request->integer('contractor_id'));
        if ($request->filled('status'))        $query->where('status', $request->string('status'));
        if ($request->filled('from'))          $query->where('entry_date', '>=', $request->date('from'));
        if ($request->filled('to'))            $query->where('entry_date', '<=', $request->date('to'));
        if ($request->filled('search')) {
            $s = $request->string('search')->toString();
            $query->where('description', 'like', "%{$s}%");
        }

        return $query->limit(500)->get()->map(fn ($e) => $this->serializeWorkEntry($e));
    }

    public function storeWorkEntry(Request $request)
    {
        $data = $request->validate([
            'project_id'    => ['required', 'exists:projects,id'],
            'contractor_id' => ['required', 'exists:contractors,id'],
            'description'   => ['required', 'string', 'max:500'],
            'amount'        => ['required', 'numeric', 'min:0.01'],
            'entry_date'    => ['required', 'date'],
            'status'        => ['sometimes', 'string', 'max:30', 'in:' . implode(',', array_keys(self::ENTRY_STATUSES))],
            'notes'         => ['nullable', 'string', 'max:2000'],
        ]);

        $data['status']      = $data['status'] ?? 'completed';
        $data['recorded_by'] = $request->user()->id;

        $entry = ProjectWorkEntry::create($data);

        return response()->json(
            $this->serializeWorkEntry($entry->load(['project', 'contractor', 'recorder'])),
            201
        );
    }

    public function updateWorkEntry(Request $request, ProjectWorkEntry $entry)
    {
        $data = $request->validate([
            'project_id'    => ['sometimes', 'exists:projects,id'],
            'contractor_id' => ['sometimes', 'exists:contractors,id'],
            'description'   => ['sometimes', 'string', 'max:500'],
            'amount'        => ['sometimes', 'numeric', 'min:0.01'],
            'entry_date'    => ['sometimes', 'date'],
            'status'        => ['sometimes', 'string', 'max:30', 'in:' . implode(',', array_keys(self::ENTRY_STATUSES))],
            'notes'         => ['nullable', 'string', 'max:2000'],
        ]);

        $entry->update($data);

        return $this->serializeWorkEntry(
            $entry->fresh()->load(['project', 'contractor', 'recorder'])
        );
    }

    public function destroyWorkEntry(ProjectWorkEntry $entry)
    {
        $entry->delete();
        return response()->json(['message' => 'Work entry deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       PAYMENTS
       ══════════════════════════════════════════════════════════════════ */
    public function payments(Request $request)
    {
        $query = ProjectPayment::with([
                'project:id,name',
                'contractor:id,name',
                'recorder:id,full_name',
            ])
            ->orderByDesc('payment_date')
            ->orderByDesc('id');

        if ($request->filled('project_id'))    $query->where('project_id', $request->integer('project_id'));
        if ($request->filled('contractor_id')) $query->where('contractor_id', $request->integer('contractor_id'));
        if ($request->filled('method'))        $query->where('payment_method', $request->string('method'));
        if ($request->filled('from'))          $query->where('payment_date', '>=', $request->date('from'));
        if ($request->filled('to'))            $query->where('payment_date', '<=', $request->date('to'));
        if ($request->filled('search')) {
            $s = $request->string('search')->toString();
            $query->where(function ($q) use ($s) {
                $q->where('reference', 'like', "%{$s}%")
                  ->orWhere('notes', 'like', "%{$s}%");
            });
        }

        return $query->limit(500)->get()->map(fn ($p) => $this->serializePayment($p));
    }

    public function storePayment(Request $request)
    {
        $data = $request->validate([
            'project_id'     => ['required', 'exists:projects,id'],
            'contractor_id'  => ['required', 'exists:contractors,id'],
            'amount'         => ['required', 'numeric', 'min:0.01'],
            'payment_date'   => ['required', 'date'],
            'payment_method' => ['required', 'string', 'max:30', 'in:' . implode(',', array_keys(self::PAYMENT_METHODS))],
            'reference'      => ['nullable', 'string', 'max:100'],
            'notes'          => ['nullable', 'string', 'max:2000'],
        ]);

        $data['recorded_by'] = $request->user()->id;

        $payment = ProjectPayment::create($data);

        return response()->json(
            $this->serializePayment($payment->load(['project', 'contractor', 'recorder'])),
            201
        );
    }

    public function updatePayment(Request $request, ProjectPayment $payment)
    {
        $data = $request->validate([
            'project_id'     => ['sometimes', 'exists:projects,id'],
            'contractor_id'  => ['sometimes', 'exists:contractors,id'],
            'amount'         => ['sometimes', 'numeric', 'min:0.01'],
            'payment_date'   => ['sometimes', 'date'],
            'payment_method' => ['sometimes', 'string', 'max:30', 'in:' . implode(',', array_keys(self::PAYMENT_METHODS))],
            'reference'      => ['nullable', 'string', 'max:100'],
            'notes'          => ['nullable', 'string', 'max:2000'],
        ]);

        $payment->update($data);

        return $this->serializePayment(
            $payment->fresh()->load(['project', 'contractor', 'recorder'])
        );
    }

    public function destroyPayment(ProjectPayment $payment)
    {
        $payment->delete();
        return response()->json(['message' => 'Payment deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       SERIALIZERS
       ══════════════════════════════════════════════════════════════════ */
    private function serializeProject(Project $p): array
    {
        /* Per-contractor breakdown within this project */
        $contractorIds = collect()
            ->merge($p->workEntries()->pluck('contractor_id'))
            ->merge($p->payments()->pluck('contractor_id'))
            ->unique()->filter()->values();

        $contractors = $contractorIds->map(function ($cid) use ($p) {
            $c = Contractor::find($cid);
            if (!$c) return null;
            $work = (float) $p->workEntries()->where('contractor_id', $cid)->sum('amount');
            $paid = (float) $p->payments()->where('contractor_id', $cid)->sum('amount');
            return [
                'id'      => $c->id,
                'name'    => $c->name,
                'work'    => $work,
                'paid'    => $paid,
                'balance' => $work - $paid,
            ];
        })->filter()->values();

        return [
            'id'                 => $p->id,
            'name'               => $p->name,
            'description'        => $p->description,
            'type'               => $p->type,
            'type_label'         => self::PROJECT_TYPES[$p->type] ?? $p->type,
            'status'             => $p->status,
            'status_label'       => self::PROJECT_STATUSES[$p->status] ?? $p->status,
            'budget'             => (float) $p->budget,
            'start_date'         => $p->start_date?->toDateString(),
            'expected_end_date'  => $p->expected_end_date?->toDateString(),
            'actual_end_date'    => $p->actual_end_date?->toDateString(),
            'notes'              => $p->notes,
            'created_at'         => $p->created_at,
            'outlet'             => $p->outlet ? ['id' => $p->outlet->id, 'name' => $p->outlet->name] : null,
            'creator'            => $p->creator ? ['id' => $p->creator->id, 'full_name' => $p->creator->full_name] : null,
            'work_total'         => $p->work_total,
            'paid_total'         => $p->paid_total,
            'balance'            => $p->balance,
            'budget_remaining'   => $p->budget_remaining,
            'budget_used_pct'    => (float) $p->budget > 0
                ? round(($p->work_total / (float) $p->budget) * 100, 1)
                : 0,
            'entries_count'      => $p->workEntries()->count(),
            'payments_count'     => $p->payments()->count(),
            'contractors'        => $contractors,
        ];
    }

    private function serializeContractor(Contractor $c): array
    {
        return [
            'id'             => $c->id,
            'name'           => $c->name,
            'phone'          => $c->phone,
            'email'          => $c->email,
            'specialty'      => $c->specialty,
            'notes'          => $c->notes,
            'is_active'      => (bool) $c->is_active,
            'created_at'     => $c->created_at,
            'work_total'     => $c->work_total,
            'paid_total'     => $c->paid_total,
            'balance'        => $c->balance,
            'entries_count'  => $c->workEntries()->count(),
            'payments_count' => $c->payments()->count(),
            'projects_count' => collect()
                ->merge($c->workEntries()->pluck('project_id'))
                ->merge($c->payments()->pluck('project_id'))
                ->unique()->count(),
        ];
    }

    private function serializeWorkEntry(ProjectWorkEntry $e): array
    {
        return [
            'id'          => $e->id,
            'description' => $e->description,
            'amount'      => (float) $e->amount,
            'entry_date'  => $e->entry_date?->toDateString(),
            'status'      => $e->status,
            'status_label'=> self::ENTRY_STATUSES[$e->status] ?? $e->status,
            'notes'       => $e->notes,
            'created_at'  => $e->created_at,
            'project'     => $e->project ? ['id' => $e->project->id, 'name' => $e->project->name] : null,
            'contractor'  => $e->contractor ? ['id' => $e->contractor->id, 'name' => $e->contractor->name] : null,
            'recorder'    => $e->recorder ? ['id' => $e->recorder->id, 'full_name' => $e->recorder->full_name] : null,
        ];
    }

    private function serializePayment(ProjectPayment $p): array
    {
        return [
            'id'             => $p->id,
            'amount'         => (float) $p->amount,
            'payment_date'   => $p->payment_date?->toDateString(),
            'payment_method' => $p->payment_method,
            'method_label'   => self::PAYMENT_METHODS[$p->payment_method] ?? $p->payment_method,
            'reference'      => $p->reference,
            'notes'          => $p->notes,
            'created_at'     => $p->created_at,
            'project'        => $p->project ? ['id' => $p->project->id, 'name' => $p->project->name] : null,
            'contractor'     => $p->contractor ? ['id' => $p->contractor->id, 'name' => $p->contractor->name] : null,
            'recorder'       => $p->recorder ? ['id' => $p->recorder->id, 'full_name' => $p->recorder->full_name] : null,
        ];
    }
}