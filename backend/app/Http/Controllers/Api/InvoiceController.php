<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\InvoicePayment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class InvoiceController extends Controller
{
    private const STARTING_NUMBER = 1285;

    private const BANK_DETAILS = [
        'bank_name'      => 'FDH Bank',
        'account_name'   => 'Little Dove Investments',
        'account_number' => '1210000463677',
        'branch'         => 'Zomba',
    ];

    /* ══════════════════════════════════════════════════════════════════
       LIST
       ══════════════════════════════════════════════════════════════════ */
    public function index(Request $request)
    {
        $query = Invoice::with(['items', 'payments.recorder', 'creator'])
            ->orderByDesc('invoice_date')
            ->orderByDesc('id');

        if ($request->filled('status'))   $query->where('status', $request->string('status'));
        if ($request->filled('from'))     $query->where('invoice_date', '>=', $request->date('from'));
        if ($request->filled('to'))       $query->where('invoice_date', '<=', $request->date('to'));

        if ($request->filled('search')) {
            $s = $request->string('search')->toString();
            $query->where(function ($q) use ($s) {
                $q->where('invoice_number', 'like', "%{$s}%")
                  ->orWhere('bill_to', 'like', "%{$s}%")
                  ->orWhere('attention', 'like', "%{$s}%");
            });
        }

        return $query->get()->map(fn (Invoice $i) => $this->serialize($i));
    }

    /* ══════════════════════════════════════════════════════════════════
       NEXT NUMBER
       ══════════════════════════════════════════════════════════════════ */
    public function nextNumber()
    {
        return response()->json([
            'invoice_number' => $this->generateNumber(),
            'bank_details'   => self::BANK_DETAILS,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       SHOW
       ══════════════════════════════════════════════════════════════════ */
    public function show(Invoice $invoice)
    {
        return response()->json(
            $this->serialize($invoice->load(['items.user', 'payments.recorder', 'creator']))
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       STORE
       ─────────────────────────────────────────────────────────────────
       Required:
         - bill_to
         - invoice_date
         - items[].description
         - items[].unit_type (months | quantity)
         - items[].quantity_months
         - items[].unit_price

       Optional:
         - attention, address, phone, notes
         - items[].additional_description
         - initial_payment { amount, payment_method, reference, payment_date, notes }
       ══════════════════════════════════════════════════════════════════ */
    public function store(Request $request)
    {
        $data = $request->validate([
            'bill_to'                 => ['required', 'string', 'max:255'],
            'attention'               => ['nullable', 'string', 'max:255'],
            'address'                 => ['nullable', 'string', 'max:255'],
            'phone'                   => ['nullable', 'string', 'max:50'],
            'invoice_date'            => ['required', 'date'],
            'notes'                   => ['nullable', 'string', 'max:1000'],

            'items'                    => ['required', 'array', 'min:1'],
            'items.*.description'      => ['required', 'string', 'max:255'],
            'items.*.additional_description' => ['nullable', 'string', 'max:1000'],
            'items.*.unit_type'        => ['required', 'in:months,quantity'],
            'items.*.quantity_months'  => ['required', 'numeric', 'min:0.01'],
            'items.*.unit_price'       => ['required', 'numeric', 'min:0'],

            'initial_payment'                 => ['nullable', 'array'],
            'initial_payment.amount'          => ['required_with:initial_payment', 'numeric', 'min:0.01'],
            'initial_payment.payment_method'  => ['nullable', 'in:cash,mobile_money,bank,voucher'],
            'initial_payment.reference'       => ['nullable', 'string', 'max:100'],
            'initial_payment.payment_date'    => ['nullable', 'date'],
            'initial_payment.notes'           => ['nullable', 'string', 'max:500'],
        ]);

        return DB::transaction(function () use ($data, $request) {

            /* 1. Create the header */
            $invoice = Invoice::create([
                'invoice_number' => $this->generateNumber(),
                'bill_to'        => $data['bill_to'],
                'attention'      => $data['attention'] ?? null,
                'address'        => $data['address'] ?? null,
                'phone'          => $data['phone'] ?? null,
                'invoice_date'   => $data['invoice_date'],
                'notes'          => $data['notes'] ?? null,
                'status'         => 'issued',
                'created_by'     => $request->user()->id,
                'total'          => 0,
                'amount_paid'    => 0,
                'balance'        => 0,
            ]);

            /* 2. Items */
            $total = 0;
            foreach ($data['items'] as $line) {
                $qty    = (float) $line['quantity_months'];
                $price  = (float) $line['unit_price'];
                $lineTot = $qty * $price;

                InvoiceItem::create([
                    'invoice_id'             => $invoice->id,
                    'description'            => $line['description'],
                    'additional_description' => $line['additional_description'] ?? null,
                    'unit_type'              => $line['unit_type'],
                    'quantity_months'        => (int) $qty,
                    'unit_price'             => $price,
                    'total'                  => $lineTot,
                ]);

                $total += $lineTot;
            }

            /* 3. Persist total */
            $invoice->update(['total' => $total, 'balance' => $total]);

            /* 4. Optional initial payment */
            if (!empty($data['initial_payment']['amount'])) {
                InvoicePayment::create([
                    'invoice_id'     => $invoice->id,
                    'amount'         => $data['initial_payment']['amount'],
                    'payment_method' => $data['initial_payment']['payment_method'] ?? 'cash',
                    'reference'      => $data['initial_payment']['reference'] ?? null,
                    'payment_date'   => $data['initial_payment']['payment_date'] ?? now()->toDateString(),
                    'notes'          => $data['initial_payment']['notes'] ?? 'Initial payment',
                    'recorded_by'    => $request->user()->id,
                ]);

                $invoice->syncTotals();
                $invoice->update(['status' => $invoice->balance <= 0 ? 'paid' : 'issued']);
            }

            Log::info("Invoice {$invoice->invoice_number} created", [
                'by' => $request->user()->id, 'total' => $total,
            ]);

            return response()->json(
                $this->serialize($invoice->fresh()->load(['items.user', 'payments.recorder', 'creator'])),
                201
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       UPDATE — edit an issued invoice
       ══════════════════════════════════════════════════════════════════ */
    public function update(Request $request, Invoice $invoice)
    {
        if ($invoice->status === 'paid') {
            return response()->json(['error' => 'Paid invoices cannot be edited.'], 422);
        }

        $data = $request->validate([
            'bill_to'                 => ['sometimes', 'string', 'max:255'],
            'attention'               => ['sometimes', 'nullable', 'string', 'max:255'],
            'address'                 => ['sometimes', 'nullable', 'string', 'max:255'],
            'phone'                   => ['sometimes', 'nullable', 'string', 'max:50'],
            'invoice_date'            => ['sometimes', 'date'],
            'notes'                   => ['nullable', 'string', 'max:1000'],

            'items'                   => ['sometimes', 'array', 'min:1'],
            'items.*.description'     => ['required_with:items', 'string', 'max:255'],
            'items.*.additional_description' => ['nullable', 'string', 'max:1000'],
            'items.*.unit_type'       => ['required_with:items', 'in:months,quantity'],
            'items.*.quantity_months' => ['required_with:items', 'numeric', 'min:0.01'],
            'items.*.unit_price'      => ['required_with:items', 'numeric', 'min:0'],
        ]);

        return DB::transaction(function () use ($data, $invoice) {

            $fillable = ['bill_to', 'attention', 'address', 'phone', 'invoice_date', 'notes'];
            foreach ($fillable as $field) {
                if (array_key_exists($field, $data)) $invoice->{$field} = $data[$field];
            }
            $invoice->save();

            if (!empty($data['items'])) {
                $invoice->items()->delete();

                $total = 0;
                foreach ($data['items'] as $line) {
                    $qty   = (float) $line['quantity_months'];
                    $price = (float) $line['unit_price'];
                    $lt    = $qty * $price;

                    InvoiceItem::create([
                        'invoice_id'             => $invoice->id,
                        'description'            => $line['description'],
                        'additional_description' => $line['additional_description'] ?? null,
                        'unit_type'              => $line['unit_type'],
                        'quantity_months'        => (int) $qty,
                        'unit_price'             => $price,
                        'total'                  => $lt,
                    ]);
                    $total += $lt;
                }

                $invoice->update(['total' => $total]);
                $invoice->syncTotals();
            }

            return $this->serialize(
                $invoice->fresh()->load(['items.user', 'payments.recorder', 'creator'])
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       RECORD A PAYMENT
       ══════════════════════════════════════════════════════════════════ */
    public function recordPayment(Request $request, Invoice $invoice)
    {
        if ($invoice->status === 'cancelled') {
            return response()->json(['error' => 'Cannot pay a cancelled invoice.'], 422);
        }

        $data = $request->validate([
            'amount'         => ['required', 'numeric', 'min:0.01'],
            'payment_method' => ['required', 'in:cash,mobile_money,bank,voucher'],
            'reference'      => ['nullable', 'string', 'max:100'],
            'payment_date'   => ['required', 'date'],
            'notes'          => ['nullable', 'string', 'max:500'],
        ]);

        $remaining = (float) $invoice->balance;
        if ($data['amount'] > $remaining + 0.01) {
            return response()->json([
                'error' => 'Payment exceeds the remaining balance (' . $remaining . ').',
            ], 422);
        }

        return DB::transaction(function () use ($data, $invoice, $request) {
            InvoicePayment::create([
                'invoice_id'     => $invoice->id,
                'amount'         => $data['amount'],
                'payment_method' => $data['payment_method'],
                'reference'      => $data['reference'] ?? null,
                'payment_date'   => $data['payment_date'],
                'notes'          => $data['notes'] ?? null,
                'recorded_by'    => $request->user()->id,
            ]);

            $invoice->syncTotals();

            if ($invoice->balance <= 0) {
                $invoice->update(['status' => 'paid']);
            }

            return $this->serialize(
                $invoice->fresh()->load(['items.user', 'payments.recorder', 'creator'])
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       DELETE A PAYMENT
       ══════════════════════════════════════════════════════════════════ */
    public function deletePayment(Invoice $invoice, InvoicePayment $payment)
    {
        if ($payment->invoice_id !== $invoice->id) {
            return response()->json(['error' => 'Payment does not belong to this invoice.'], 422);
        }

        return DB::transaction(function () use ($invoice, $payment) {
            $payment->delete();
            $invoice->syncTotals();

            if ($invoice->balance > 0 && $invoice->status === 'paid') {
                $invoice->update(['status' => 'issued']);
            }

            return $this->serialize(
                $invoice->fresh()->load(['items.user', 'payments.recorder', 'creator'])
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       UPDATE STATUS
       ══════════════════════════════════════════════════════════════════ */
    public function updateStatus(Request $request, Invoice $invoice)
    {
        $data = $request->validate([
            'status' => ['required', 'in:issued,paid,cancelled'],
        ]);
        $invoice->update(['status' => $data['status']]);

        return $this->serialize($invoice->fresh()->load(['items.user', 'payments.recorder', 'creator']));
    }

    /* ══════════════════════════════════════════════════════════════════
       DESTROY
       ══════════════════════════════════════════════════════════════════ */
    public function destroy(Invoice $invoice)
    {
        if ($invoice->status === 'paid') {
            return response()->json(['error' => 'Paid invoices cannot be deleted.'], 422);
        }
        $invoice->delete();
        return response()->json(['message' => 'Invoice deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════════ */
    private function generateNumber(): string
    {
        $max = Invoice::query()
            ->lockForUpdate()
            ->selectRaw('MAX(CAST(invoice_number AS UNSIGNED)) as max_num')
            ->value('max_num');

        return (string) ($max ? ((int) $max + 1) : self::STARTING_NUMBER);
    }

    private function serialize(Invoice $invoice): array
    {
        return [
            'id'             => $invoice->id,
            'invoice_number' => $invoice->invoice_number,
            'bill_to'        => $invoice->bill_to,
            'attention'      => $invoice->attention,
            'address'        => $invoice->address,
            'phone'          => $invoice->phone,
            'invoice_date'   => $invoice->invoice_date?->toDateString(),
            'total'          => (float) $invoice->total,
            'amount_paid'    => (float) $invoice->amount_paid,
            'balance'        => (float) $invoice->balance,
            'status'         => $invoice->status,
            'notes'          => $invoice->notes,
            'created_at'     => $invoice->created_at,
            'creator'        => $invoice->creator ? [
                'id'        => $invoice->creator->id,
                'full_name' => $invoice->creator->full_name,
            ] : null,
            'items' => $invoice->items->map(fn (InvoiceItem $it) => [
                'id'                     => $it->id,
                'description'            => $it->description,
                'additional_description' => $it->additional_description,
                'unit_type'              => $it->unit_type,
                'quantity_months'        => (int) $it->quantity_months,
                'unit_price'             => (float) $it->unit_price,
                'total'                  => (float) $it->total,
            ]),
            'payments' => $invoice->payments->map(fn (InvoicePayment $p) => [
                'id'             => $p->id,
                'amount'         => (float) $p->amount,
                'payment_method' => $p->payment_method,
                'reference'      => $p->reference,
                'payment_date'   => $p->payment_date?->toDateString(),
                'notes'          => $p->notes,
                'recorder'       => $p->recorder ? [
                    'id'        => $p->recorder->id,
                    'full_name' => $p->recorder->full_name,
                ] : null,
            ]),
            'bank_details' => self::BANK_DETAILS,
        ];
    }
}
