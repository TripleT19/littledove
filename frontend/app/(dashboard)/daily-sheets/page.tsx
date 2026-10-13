'use client';

import { useEffect, useState, useCallback } from 'react';
import { api, getErr } from '@/lib/api';
import { fmtDate, todayLocal, fmtNum, fmtMoney } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/Modal';
import { getUser, User } from '@/lib/auth';
import { toast } from 'sonner';
import {
  Loader2, Eye, Trash2, Pencil, Check, X, AlertTriangle,
  CheckCircle2, Circle, Sun, Moon, RotateCcw, Info, Store, RefreshCw,
  HelpCircle, ArrowUpCircle, ShieldCheck, ClipboardList, Package, Lock,
  ChevronDown,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
type InputUnit = 'qty' | 'portions';

interface TakeLine {
  inventory_item_id: number;
  menu_item_id: number | null;
  name: string;
  unit: string;
  portion_unit: string;
  portions_per_unit: number;
  stock_qty: number;
  stock_portions: number;
  price: number;
  cost_price: number;
  has_price: boolean;
  selected: boolean;
  input_unit: InputUnit;
  input_value: number;
}

interface CloseLine {
  id: number;
  name: string;
  unit: string;
  portion_unit: string;
  portions_per_unit: number;
  opening_qty: number;
  taken_qty: number;
  taken_portions: number;
  used_input: number;
  left_input: number;
  input_unit: InputUnit;
  price: number;
}

interface ConfirmAction {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'danger' | 'success' | 'primary' | 'warning' | 'purple';
  icon?: 'delete' | 'approve' | 'reopen' | 'escalate' | 'help' | 'take' | 'close' | 'reject';
  onConfirm: () => Promise<void> | void;
}

const FOOD_OUTLET_TYPES = ['cafe', 'restaurant', 'bakery'];

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function DailySheetsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [sheets, setSheets] = useState<any[]>([]);
  const [outlets, setOutlets] = useState<any[]>([]);
  const [outletsLoaded, setOutletsLoaded] = useState(false);
  const [listLoading, setListLoading] = useState(false);

  const [viewing, setViewing] = useState<any | null>(null);

  /* Take modal */
  const [takeOpen, setTakeOpen] = useState(false);
  const [takeEditingId, setTakeEditingId] = useState<number | null>(null);
  const [takeDate, setTakeDate] = useState('');
  const [takeOutlet, setTakeOutlet] = useState(0);
  const [takeLines, setTakeLines] = useState<TakeLine[]>([]);
  const [takeLoading, setTakeLoading] = useState(false);
  const [takeSaving, setTakeSaving] = useState(false);
  const [takeError, setTakeError] = useState<string | null>(null);
  const [inventorySourceName, setInventorySourceName] = useState<string | null>(null);

  /* Close modal */
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeSheetId, setCloseSheetId] = useState<number | null>(null);
  const [closeLines, setCloseLines] = useState<CloseLine[]>([]);
  const [closeNotes, setCloseNotes] = useState('');
  const [closeSaving, setCloseSaving] = useState(false);

  /* Reject modal */
  const [rejecting, setRejecting] = useState<any | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  /* Escalate modal */
  const [escalating, setEscalating] = useState<any | null>(null);
  const [escalationReason, setEscalationReason] = useState('');

  /* Override modal */
  const [overriding, setOverriding] = useState<any | null>(null);
  const [overrideDecision, setOverrideDecision] = useState<'approved' | 'rejected'>('approved');
  const [overrideNotes, setOverrideNotes] = useState('');

  /* Confirm */
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  /* ══════════════════════════════════════════════════════════════════
     BOOTSTRAP
     ══════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    const cached = getUser();
    if (cached) {
      setUser({
        ...cached,
        id: Number(cached.id),
        outlet_id: cached.outlet_id != null ? Number(cached.outlet_id) : null,
      });
    }
    setTakeDate(todayLocal());
  }, []);

  useEffect(() => {
    api.get('/outlets')
      .then((r) => {
        const raw = Array.isArray(r.data) ? r.data : (r.data?.data ?? []);
        setOutlets(
          raw.map((o: any) => ({
            ...o,
            id: Number(o.id),
            inventory_outlet_id:
              o.inventory_outlet_id != null ? Number(o.inventory_outlet_id) : null,
          }))
        );
      })
      .catch(() => toast.error('Failed to load outlets'))
      .finally(() => setOutletsLoaded(true));

    loadSheets();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!outletsLoaded) return;
    if (user?.outlet_id != null) {
      setTakeOutlet(Number(user.outlet_id));
      return;
    }
    const firstFood = outlets.find((o) => FOOD_OUTLET_TYPES.includes(o.type));
    setTakeOutlet((prev) => prev || firstFood?.id || outlets[0]?.id || 0);
  }, [user, outlets, outletsLoaded]);

  const loadSheets = useCallback(async () => {
    setListLoading(true);
    try {
      const { data } = await api.get('/daily-sheets');
      setSheets(Array.isArray(data) ? data : (data?.data ?? []));
    } catch {
      setSheets([]);
    } finally {
      setListLoading(false);
    }
  }, []);

  /* ══════════════════════════════════════════════════════════════════
     ROLE HELPERS
     ══════════════════════════════════════════════════════════════════ */
  const isManager = ['admin', 'coo', 'manager'].includes(user?.role || '');
  const isChef = user?.role === 'chef' || user?.role === 'baker';
  const isCOO = user?.role === 'coo';
  const isAdminUser = user?.role === 'admin';
  const isSeniorReviewer = isCOO || isAdminUser;
  const needsConfirmation = !isChef;

  /* ══════════════════════════════════════════════════════════════════
     HELPERS
     ══════════════════════════════════════════════════════════════════ */
  const money = fmtMoney;
  const num = fmtNum;

  const outletName = (
    id: number | string | null | undefined,
    fallbackName?: string | null
  ) => {
    if (fallbackName) return fallbackName;
    if (id == null) return '—';
    const numericId = Number(id);
    const found = outlets.find((o) => Number(o.id) === numericId);
    return found?.name || `Outlet #${id}`;
  };

  const foodOutlets = outlets.filter((o) => FOOD_OUTLET_TYPES.includes(o.type));

  const statusBadge = (s: string) => {
    const map: Record<string, string> = {
      open: 'badge-yellow',
      submitted: 'badge-blue',
      rejected: 'badge-red',
      approved: 'badge-green',
    };
    return map[s] || 'badge-slate';
  };

  const statusLabel = (s: string) =>
    s === 'open'        ? 'Open · taken recorded'
    : s === 'submitted' ? 'Awaiting approval'
    : s === 'rejected'  ? 'Needs correction'
    : s === 'approved'  ? 'Approved'
    : s;

  const toBase = (value: number, unit: InputUnit, ppu: number) =>
    unit === 'portions' ? value / (ppu || 1) : value;

  const fromBase = (value: number, unit: InputUnit, ppu: number) =>
    unit === 'portions' ? value * (ppu || 1) : value;

  const otherValue = (value: number, unit: InputUnit, ppu: number) =>
    unit === 'qty' ? value * (ppu || 1) : value / (ppu || 1);

  /* ══════════════════════════════════════════════════════════════════
     CONFIRM
     ══════════════════════════════════════════════════════════════════ */
  const runConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try {
      await confirm.onConfirm();
      setConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  /* ══════════════════════════════════════════════════════════════════
     TAKE MODAL
     ══════════════════════════════════════════════════════════════════ */
  const loadTakeData = async (oid: number, sheetToEdit?: any) => {
    setTakeLoading(true);
    setTakeError(null);
    try {
      const { data } = await api.get('/daily-sheets/opening', {
        params: { outlet_id: oid },
      });

      if (data.inventory_outlet_name) {
        setInventorySourceName(data.inventory_outlet_name);
      }

      const existing = sheetToEdit
        ? await api.get(`/daily-sheets/${sheetToEdit.id}`).then((r) => r.data)
        : null;

      const existingMap = new Map<number, any>();
      (existing?.items || []).forEach((it: any) =>
        existingMap.set(Number(it.inventory_item_id), it)
      );

      let items = data.items ?? [];
      if (sheetToEdit && existing) {
        const existingIds = new Set<number>(
          (existing.items || []).map((it: any) => Number(it.inventory_item_id))
        );
        items = items.filter((it: any) => existingIds.has(Number(it.inventory_item_id)));
      }

      setTakeLines(
        items.map((it: any) => {
          const ex = existingMap.get(Number(it.inventory_item_id));
          return {
            inventory_item_id: Number(it.inventory_item_id),
            menu_item_id: it.menu_item_id ?? null,
            name: it.name,
            unit: it.unit,
            portion_unit: it.portion_unit,
            portions_per_unit: Number(it.portions_per_unit) || 1,
            stock_qty: Number(it.stock_qty) || 0,
            stock_portions: Number(it.stock_portions) || 0,
            price: Number(it.price) || 0,
            cost_price: Number(it.cost_price) || 0,
            has_price: !!it.has_price,
            selected: !!ex,
            input_unit: 'qty' as InputUnit,
            input_value: ex ? Number(ex.taken_qty) : 0,
          };
        })
      );

      if (!items.length && !sheetToEdit) {
        setTakeError(
          `No inventory items found for ${outletName(oid)}. Add items from the Inventory page first.`
        );
      }
    } catch (err) {
      setTakeError(getErr(err, 'Failed to load inventory'));
    } finally {
      setTakeLoading(false);
    }
  };

  const openTakeModal = (sheetToEdit?: any) => {
    if (needsConfirmation && !sheetToEdit) {
      setConfirm({
        title: 'Record items taken?',
        message:
          'You are about to record items taken from inventory. This is normally done by the chef or baker. The stock will be reduced immediately.',
        confirmLabel: 'Yes, take items',
        variant: 'primary',
        icon: 'take',
        onConfirm: async () => {
          setTakeEditingId(null);
          setTakeOpen(true);
          setTakeLines([]);
          setInventorySourceName(null);

          const oid = takeOutlet || user?.outlet_id || foodOutlets[0]?.id || 0;
          if (!oid) {
            setTakeError('No outlet selected.');
            return;
          }
          if (!takeOutlet) setTakeOutlet(oid);
          await loadTakeData(oid);
        },
      });
      return;
    }

    setTakeEditingId(sheetToEdit ? sheetToEdit.id : null);
    setTakeOpen(true);
    setTakeLines([]);
    setInventorySourceName(null);

    let oid = takeOutlet;
    let d = takeDate || todayLocal();

    if (sheetToEdit) {
      oid = Number(sheetToEdit.outlet?.id ?? sheetToEdit.outlet_id ?? oid);
      d = (sheetToEdit.sheet_date || '').slice(0, 10) || d;
      setTakeOutlet(oid);
      setTakeDate(d);
    } else if (user?.outlet_id && isChef) {
      oid = Number(user.outlet_id);
      setTakeOutlet(oid);
    }

    if (!oid) {
      setTakeError('No outlet assigned to your account.');
      return;
    }

    void loadTakeData(oid, sheetToEdit);
  };

  const updateTakeLine = (i: number, patch: Partial<TakeLine>) => {
    setTakeLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  };

  const toggleTakeUnit = (i: number) => {
    setTakeLines((ls) =>
      ls.map((l, idx) => {
        if (idx !== i) return l;
        const newUnit: InputUnit = l.input_unit === 'qty' ? 'portions' : 'qty';
        const base = toBase(l.input_value, l.input_unit, l.portions_per_unit);
        const newValue = Number(fromBase(base, newUnit, l.portions_per_unit).toFixed(2));
        return { ...l, input_unit: newUnit, input_value: newValue };
      })
    );
  };

  const performSaveTake = async () => {
    const chosen = takeLines.filter((l) => l.selected && l.input_value > 0);
    if (!chosen.length) {
      toast.error('Tick at least one item and enter the quantity taken.');
      return;
    }

    setTakeSaving(true);
    try {
      const payload = {
        outlet_id: takeOutlet,
        sheet_date: takeDate,
        items: chosen.map((l) => ({
          inventory_item_id: l.inventory_item_id,
          taken_qty: Number(toBase(l.input_value, l.input_unit, l.portions_per_unit).toFixed(4)),
        })),
      };

      if (takeEditingId) {
        await api.patch(`/daily-sheets/${takeEditingId}`, payload);
        toast.success('Taken quantities updated');
      } else {
        await api.post('/daily-sheets', payload);
        toast.success('Items taken — close the day in the evening');
      }

      setTakeOpen(false);
      setTakeLines([]);
      setTakeEditingId(null);
      setTakeError(null);
      await loadSheets();
    } catch (err) {
      toast.error(getErr(err, 'Failed to save'));
    } finally {
      setTakeSaving(false);
    }
  };

  const saveTake = async () => {
    if (needsConfirmation) {
      const count = takeLines.filter((l) => l.selected && l.input_value > 0).length;
      setConfirm({
        title: 'Confirm taken items',
        message: `You are about to save ${count} item${count === 1 ? '' : 's'} as taken. This will reduce inventory immediately.`,
        confirmLabel: 'Yes, save',
        variant: 'primary',
        icon: 'take',
        onConfirm: performSaveTake,
      });
      return;
    }
    await performSaveTake();
  };

  /* ══════════════════════════════════════════════════════════════════
     CLOSE MODAL
     ══════════════════════════════════════════════════════════════════ */
  const loadCloseData = async (sheet: any) => {
    try {
      const { data } = await api.get(`/daily-sheets/${sheet.id}`);
      setCloseSheetId(data.id);
      setCloseNotes(data.notes || '');
      setCloseLines(
        (data.items || []).map((it: any) => ({
          id: it.id,
          name: it.name,
          unit: it.unit,
          portion_unit: it.portion_unit,
          portions_per_unit: Number(it.portions_per_unit) || 1,
          opening_qty: Number(it.opening_qty) || 0,
          taken_qty: Number(it.taken_qty) || 0,
          taken_portions: Number(it.taken_portions) || 0,
          used_input: Number(it.used_qty) || 0,
          left_input: Number(it.left_qty) || 0,
          input_unit: 'qty' as InputUnit,
          price: Number(it.unit_price) || 0,
        }))
      );
      setCloseOpen(true);
    } catch (err) {
      toast.error(getErr(err));
    }
  };

  const openCloseModal = (sheet: any) => {
    if (needsConfirmation) {
      setConfirm({
        title: 'Close the day?',
        message:
          'You are about to close the day by entering used quantities. This is normally done by the chef or baker. Leftovers will be returned to inventory.',
        confirmLabel: 'Yes, close day',
        variant: 'primary',
        icon: 'close',
        onConfirm: () => loadCloseData(sheet),
      });
      return;
    }
    void loadCloseData(sheet);
  };

  const setUsed = (i: number, v: number) => {
    setCloseLines((ls) =>
      ls.map((l, idx) => {
        if (idx !== i) return l;
        const takenBase = l.taken_qty;
        const usedBase = Math.min(
          toBase(Math.max(0, v), l.input_unit, l.portions_per_unit),
          takenBase
        );
        const leftBase = Math.max(0, takenBase - usedBase);
        return {
          ...l,
          used_input: Math.max(0, v),
          left_input: Number(
            fromBase(leftBase, l.input_unit, l.portions_per_unit).toFixed(2)
          ),
        };
      })
    );
  };

  const toggleCloseUnit = (i: number) => {
    setCloseLines((ls) =>
      ls.map((l, idx) => {
        if (idx !== i) return l;
        const newUnit: InputUnit = l.input_unit === 'qty' ? 'portions' : 'qty';
        const usedBase = toBase(l.used_input, l.input_unit, l.portions_per_unit);
        const leftBase = toBase(l.left_input, l.input_unit, l.portions_per_unit);
        return {
          ...l,
          input_unit: newUnit,
          used_input: Number(fromBase(usedBase, newUnit, l.portions_per_unit).toFixed(2)),
          left_input: Number(fromBase(leftBase, newUnit, l.portions_per_unit).toFixed(2)),
        };
      })
    );
  };

  const isRowBalanced = (l: CloseLine) => {
    const usedBase = toBase(l.used_input, l.input_unit, l.portions_per_unit);
    const leftBase = toBase(l.left_input, l.input_unit, l.portions_per_unit);
    return Math.abs(l.taken_qty - (usedBase + leftBase)) < 0.01;
  };

  const closeBalanced = closeLines.every(isRowBalanced);

  const closeTotals = closeLines.reduce(
    (acc, l) => {
      const usedBase = toBase(l.used_input, l.input_unit, l.portions_per_unit);
      acc.used += usedBase * l.portions_per_unit * l.price;
      return acc;
    },
    { used: 0 }
  );

  const performSaveClose = async () => {
    if (!closeSheetId) return;
    if (!closeBalanced) {
      toast.error('Please balance used + left = taken for every item.');
      return;
    }

    setCloseSaving(true);
    try {
      await api.post(`/daily-sheets/${closeSheetId}/close`, {
        notes: closeNotes,
        items: closeLines.map((l) => ({
          id: l.id,
          used_qty: Number(toBase(l.used_input, l.input_unit, l.portions_per_unit).toFixed(4)),
          left_qty: Number(toBase(l.left_input, l.input_unit, l.portions_per_unit).toFixed(4)),
        })),
      });
      toast.success('Day closed — submitted for approval');
      setCloseOpen(false);
      setCloseLines([]);
      setCloseSheetId(null);
      await loadSheets();
    } catch (err) {
      toast.error(getErr(err, 'Failed to close'));
    } finally {
      setCloseSaving(false);
    }
  };

  const saveClose = async () => {
    if (needsConfirmation) {
      setConfirm({
        title: 'Confirm closing the day',
        message:
          'This will submit the sheet for approval and return leftovers to inventory. Continue?',
        confirmLabel: 'Yes, submit',
        variant: 'primary',
        icon: 'close',
        onConfirm: performSaveClose,
      });
      return;
    }
    await performSaveClose();
  };

  /* ══════════════════════════════════════════════════════════════════
     ACTIONS
     ══════════════════════════════════════════════════════════════════ */
  const viewSheet = async (id: number) => {
    try {
      const { data } = await api.get(`/daily-sheets/${id}`);
      setViewing(data);
    } catch (err) {
      toast.error(getErr(err));
    }
  };

  const requestApprove = (id: number) =>
    setConfirm({
      title: 'Approve this sheet?',
      message:
        'Once approved, this sheet is locked. It cannot be edited or deleted, and inventory values are finalised.',
      confirmLabel: 'Approve sheet',
      variant: 'success',
      icon: 'approve',
      onConfirm: async () => {
        try {
          await api.post(`/daily-sheets/${id}/approve`);
          toast.success('Sheet approved');
          setViewing(null);
          await loadSheets();
        } catch (e) {
          toast.error(getErr(e));
        }
      },
    });

  const requestReopen = (id: number) =>
    setConfirm({
      title: 'Reopen for corrections?',
      message:
        'This resets used/left quantities so you can edit and close the day again. Leftovers will be moved back out of inventory.',
      confirmLabel: 'Reopen sheet',
      variant: 'primary',
      icon: 'reopen',
      onConfirm: async () => {
        try {
          await api.post(`/daily-sheets/${id}/reopen`);
          toast.success('Reopened — make your corrections');
          setViewing(null);
          await loadSheets();
        } catch (e) {
          toast.error(getErr(e));
        }
      },
    });

  const requestDelete = (id: number) =>
    setConfirm({
      title: 'Delete this sheet?',
      message:
        'All inventory changes made by this sheet will be reversed and the sheet will be permanently removed. This cannot be undone.',
      confirmLabel: 'Delete sheet',
      variant: 'danger',
      icon: 'delete',
      onConfirm: async () => {
        try {
          await api.delete(`/daily-sheets/${id}`);
          toast.success('Sheet deleted · inventory restored');
          setViewing(null);
          await loadSheets();
        } catch (e) {
          toast.error(getErr(e));
        }
      },
    });

  const sendReject = async () => {
    if (!rejecting) return;
    if (rejectNote.trim().length < 3)
      return toast.error('Please explain what to correct.');
    try {
      await api.post(`/daily-sheets/${rejecting.id}/reject`, { manager_notes: rejectNote });
      toast.success('Sent back to chef');
      setRejecting(null);
      setRejectNote('');
      setViewing(null);
      await loadSheets();
    } catch (e) {
      toast.error(getErr(e));
    }
  };

  const sendEscalation = async () => {
    if (!escalating) return;
    if (escalationReason.trim().length < 5)
      return toast.error('Please describe why this needs COO attention (min 5 characters).');
    try {
      await api.post(`/daily-sheets/${escalating.id}/escalate`, { reason: escalationReason });
      toast.success('Escalated to the COO');
      setEscalating(null);
      setEscalationReason('');
      setViewing(null);
      await loadSheets();
    } catch (e) {
      toast.error(getErr(e));
    }
  };

  const sendOverride = async () => {
    if (!overriding) return;
    if (overrideNotes.trim().length < 5)
      return toast.error('Please provide a reason for the override (min 5 characters).');
    try {
      await api.post(`/daily-sheets/${overriding.id}/override`, {
        decision: overrideDecision,
        notes: overrideNotes,
      });
      toast.success(
        overrideDecision === 'approved'
          ? 'Sheet approved · manager decision overridden'
          : 'Sheet rejected · manager decision overridden'
      );
      setOverriding(null);
      setOverrideNotes('');
      setViewing(null);
      await loadSheets();
    } catch (e) {
      toast.error(getErr(e));
    }
  };

  const selectedCount = takeLines.filter((l) => l.selected && l.input_value > 0).length;

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Daily Sheets"
        subtitle="Take items in the morning · Close the day in the evening · Manager approval"
        action={
          <div className="flex gap-2 flex-wrap">
            <button onClick={loadSheets} disabled={listLoading} className="btn-outline">
              {listLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              className="btn-accent"
              onClick={() => openTakeModal()}
              disabled={!foodOutlets.length}
            >
              <Sun className="h-4 w-4" />
              <span className="hidden sm:inline">Take Items</span>
              <span className="sm:hidden">Take</span>
            </button>
          </div>
        }
      />

      {/* Context banner */}
      {user?.outlet_id != null && isChef && (
        <div className="card mb-4 flex items-center gap-3 text-sm text-slate-700 !py-3">
          <Store className="h-4 w-4 text-sky-500 shrink-0" />
          <span>You are working at <strong>{outletName(user.outlet_id)}</strong></span>
        </div>
      )}

      {isManager && (
        <div className="card mb-4 flex items-start gap-3 text-sm text-slate-700 !py-3">
          <Info className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
          <span>
            Taking items and closing days is normally done by the chef or baker.
            Your actions will require confirmation.
          </span>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
         SHEETS — desktop table
         ══════════════════════════════════════════════════════════════ */}
      <div className="hidden md:block card overflow-hidden !p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Outlet</th>
                <th>Prepared By</th>
                <th className="text-right">Taken Value</th>
                <th className="text-right">Revenue</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sheets.map((s: any) => (
                <tr key={s.id}>
                  <td className="font-medium">{fmtDate(s.sheet_date)}</td>
                  <td>{outletName(s.outlet_id, s.outlet?.name)}</td>
                  <td>{s.preparer?.full_name || '—'}</td>
                  <td className="text-right text-sky-700 font-semibold">
                    {money(s.total_taken_value)}
                  </td>
                  <td className="text-right text-emerald-700 font-semibold">
                    {money(s.total_revenue)}
                  </td>
                  <td>
                    <div className="flex flex-col gap-1 items-start">
                      <span className={statusBadge(s.status)}>{statusLabel(s.status)}</span>
                      {s.escalated_at && (
                        <span className="badge-purple inline-flex items-center gap-1 text-[10px]">
                          <ArrowUpCircle className="h-3 w-3" /> Escalated
                        </span>
                      )}
                      {s.overridden_at && (
                        <span className="badge-purple inline-flex items-center gap-1 text-[10px]">
                          <ShieldCheck className="h-3 w-3" /> Overridden
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="flex justify-end gap-2 flex-wrap">
                      <button onClick={() => viewSheet(s.id)} className="btn-outline btn-sm">
                        <Eye className="h-3 w-3" /> View
                      </button>
                      {s.status === 'open' && (
                        <>
                          <button onClick={() => openCloseModal(s)} className="btn-primary btn-sm">
                            <Moon className="h-3 w-3" /> Close Day
                          </button>
                          <button onClick={() => openTakeModal(s)} className="btn-outline btn-sm" title="Edit taken items">
                            <Pencil className="h-3 w-3" />
                          </button>
                        </>
                      )}
                      {s.status === 'rejected' && isChef && (
                        <button onClick={() => requestReopen(s.id)} className="btn-primary btn-sm">
                          <RotateCcw className="h-3 w-3" /> Reopen
                        </button>
                      )}
                      {s.status !== 'approved' && (
                        <button onClick={() => requestDelete(s.id)} className="btn-danger btn-sm">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!sheets.length && !listLoading && (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-slate-400">
                    <ClipboardList className="h-10 w-10 mx-auto mb-3 text-slate-300" />
                    <div className="font-medium text-slate-500">No daily sheets yet</div>
                    <div className="text-xs mt-1">
                      Click <strong>Take Items</strong> to record the first take.
                    </div>
                  </td>
                </tr>
              )}
              {listLoading && !sheets.length && (
                <tr>
                  <td colSpan={7} className="py-14 text-center">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-500" />
                    <div className="text-xs text-slate-500 mt-2">Loading sheets…</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
         SHEETS — mobile cards
         ══════════════════════════════════════════════════════════════ */}
      <div className="md:hidden space-y-3">
        {sheets.map((s: any) => (
          <div key={s.id} className="card !p-0 overflow-hidden">
            <div className="p-3.5">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-bold text-slate-900 truncate">
                    {fmtDate(s.sheet_date)}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {outletName(s.outlet_id, s.outlet?.name)}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {s.preparer?.full_name || '—'}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className={statusBadge(s.status)}>{statusLabel(s.status)}</span>
                  {s.escalated_at && (
                    <span className="badge-purple inline-flex items-center gap-1 text-[9px]">
                      <ArrowUpCircle className="h-2.5 w-2.5" /> Escalated
                    </span>
                  )}
                  {s.overridden_at && (
                    <span className="badge-purple inline-flex items-center gap-1 text-[9px]">
                      <ShieldCheck className="h-2.5 w-2.5" /> Overridden
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <div className="text-[9px] uppercase tracking-wider text-sky-700 font-bold">
                    Taken Value
                  </div>
                  <div className="text-[13px] font-bold text-sky-700 mt-0.5 tabular-nums">
                    {money(s.total_taken_value)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                    Revenue
                  </div>
                  <div className="text-[13px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                    {money(s.total_revenue)}
                  </div>
                </div>
              </div>
            </div>

            {/* Action row */}
            <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50/60 border-t border-slate-100">
              <button
                onClick={() => viewSheet(s.id)}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition"
              >
                <Eye className="h-3.5 w-3.5" /> View
              </button>

              {s.status === 'open' && (
                <>
                  <button
                    onClick={() => openTakeModal(s)}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition"
                    title="Edit taken items"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => openCloseModal(s)}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-sky-600 active:bg-sky-700 transition"
                  >
                    <Moon className="h-3.5 w-3.5" /> Close
                  </button>
                </>
              )}

              {s.status === 'rejected' && isChef && (
                <button
                  onClick={() => requestReopen(s.id)}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-sky-600 active:bg-sky-700 transition"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reopen
                </button>
              )}

              {s.status !== 'approved' && (
                <button
                  onClick={() => requestDelete(s.id)}
                  className="flex items-center justify-center rounded-lg border border-red-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-red-600 hover:bg-red-50 active:bg-red-100 transition shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}

        {!sheets.length && !listLoading && (
          <div className="card py-14 text-center text-slate-400">
            <ClipboardList className="h-10 w-10 mx-auto mb-3 text-slate-300" />
            <div className="font-medium text-slate-500 text-[13px]">No daily sheets yet</div>
            <div className="text-[11px] mt-1">
              Click <strong>Take</strong> to record the first take.
            </div>
          </div>
        )}

        {listLoading && !sheets.length && (
          <div className="card py-14 text-center">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-500" />
            <div className="text-xs text-slate-500 mt-2">Loading sheets…</div>
          </div>
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════
         TAKE MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={takeOpen}
        onClose={() => setTakeOpen(false)}
        title={takeEditingId ? 'Edit Taken Items' : 'Take Items from Inventory'}
        maxWidth="max-w-6xl"
      >
        {!takeEditingId && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 mb-4">
            <div className="col-span-2 sm:col-span-1">
              <label className="label">Outlet</label>
              <select
                className="input"
                value={takeOutlet}
                disabled={isChef && user?.outlet_id != null}
                onChange={(e) => setTakeOutlet(+e.target.value)}
              >
                {foodOutlets.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Date</label>
              <input
                type="date"
                className="input"
                value={takeDate}
                onChange={(e) => setTakeDate(e.target.value)}
              />
            </div>
            <div className="col-span-2 sm:col-span-1 flex items-end">
              <button
                onClick={() => loadTakeData(takeOutlet)}
                disabled={takeLoading}
                className="btn-outline w-full"
              >
                {takeLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <><RefreshCw className="h-4 w-4" /> Reload</>
                )}
              </button>
            </div>
          </div>
        )}

        {takeEditingId && (
          <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-100 mb-4 flex items-start gap-2">
            <Lock className="h-4 w-4 mt-0.5 shrink-0" />
            <span>Editing mode. Only quantities of items already recorded can be changed.</span>
          </div>
        )}

        {inventorySourceName && !takeEditingId && (
          <div className="rounded-xl bg-sky-50 p-3 text-xs text-sky-800 ring-1 ring-sky-100 mb-4 flex items-start gap-2">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span>Stock drawn from <strong>{inventorySourceName}</strong> (shared inventory).</span>
          </div>
        )}

        {takeError && (
          <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-100 mb-4 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <div>{takeError}</div>
          </div>
        )}

        {!takeError && !takeEditingId && (
          <div className="rounded-xl bg-sky-50 p-3 text-xs text-sky-800 ring-1 ring-sky-100 mb-4 hidden md:block">
            Tick items you took today. Enter in <strong>kg/pcs</strong> or <strong>portions</strong> — tap the unit chip to switch.
          </div>
        )}

        {/* ══ DESKTOP table ══ */}
        <div className="hidden md:block overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th className="w-12"></th>
                <th>Item</th>
                <th className="text-right">In Stock</th>
                <th className="text-right">Amount Taken</th>
                <th className="text-right">Equals</th>
                <th className="text-right">Remaining</th>
                <th className="text-right">Price / Portion</th>
                <th className="text-right">Taken Value</th>
              </tr>
            </thead>
            <tbody>
              {takeLines.map((l, i) => {
                const takenBase = toBase(l.input_value, l.input_unit, l.portions_per_unit);
                const remainingBase = Math.max(0, l.stock_qty - (l.selected ? takenBase : 0));
                const otherUnit: InputUnit = l.input_unit === 'qty' ? 'portions' : 'qty';
                const otherDisplay = otherValue(l.input_value, l.input_unit, l.portions_per_unit);
                const takenValue = takenBase * l.portions_per_unit * l.price;

                return (
                  <tr key={l.inventory_item_id} className={l.selected ? 'bg-sky-50/40' : ''}>
                    <td>
                      <button onClick={() => updateTakeLine(i, { selected: !l.selected })} className="p-1">
                        {l.selected ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        ) : (
                          <Circle className="h-5 w-5 text-slate-300" />
                        )}
                      </button>
                    </td>
                    <td>
                      <div className="font-medium">{l.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {l.portions_per_unit} {l.portion_unit}/{l.unit}
                      </div>
                    </td>
                    <td className="text-right">
                      <div className="font-semibold">{num(l.stock_qty)} {l.unit}</div>
                      <div className="text-[11px] text-slate-500">
                        {num(l.stock_portions)} {l.portion_unit}
                      </div>
                    </td>
                    <td className="text-right">
                      {l.selected && (
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            className="input !py-1.5 !w-24 text-right"
                            value={l.input_value}
                            onChange={(e) => updateTakeLine(i, { input_value: +e.target.value || 0 })}
                          />
                          <button
                            type="button"
                            onClick={() => toggleTakeUnit(i)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700 transition"
                          >
                            {l.input_unit === 'qty' ? l.unit : l.portion_unit}
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="text-right font-semibold text-sky-700">
                      {l.selected ? <> = {num(otherDisplay)} {otherUnit === 'qty' ? l.unit : l.portion_unit}</> : <span className="text-slate-400">—</span>}
                    </td>
                    <td className="text-right font-semibold text-brand-700">
                      {l.selected ? (
                        <>
                          <div>{num(remainingBase)} {l.unit}</div>
                          <div className="text-[11px] text-slate-500">
                            {num(remainingBase * l.portions_per_unit)} {l.portion_unit}
                          </div>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="text-right">
                      {l.has_price && l.price > 0 ? (
                        <span className="font-semibold text-brand-700">{money(l.price)}</span>
                      ) : (
                        <span className="badge-red text-[10px]">no price set</span>
                      )}
                    </td>
                    <td className="text-right font-semibold text-emerald-700">
                      {l.selected && l.price > 0 ? money(takenValue) : '—'}
                    </td>
                  </tr>
                );
              })}
              {!takeLines.length && !takeLoading && !takeError && (
                <tr>
                  <td colSpan={8} className="py-14 text-center text-slate-400">
                    <Package className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                    Nothing to show.
                  </td>
                </tr>
              )}
              {takeLoading && (
                <tr>
                  <td colSpan={8} className="py-14 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-sky-500 mx-auto" />
                    <div className="mt-2 text-xs text-slate-500">
                      Loading inventory for {outletName(takeOutlet)}…
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* ══ MOBILE cards ══ */}
        <div className="md:hidden space-y-2.5">
          {takeLoading && (
            <div className="py-10 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-sky-500 mx-auto" />
              <div className="mt-2 text-xs text-slate-500">
                Loading inventory for {outletName(takeOutlet)}…
              </div>
            </div>
          )}

          {!takeLoading && !takeLines.length && !takeError && (
            <div className="py-10 text-center text-slate-400">
              <Package className="h-8 w-8 mx-auto mb-2 text-slate-300" />
              <div className="text-[12px]">Nothing to show.</div>
            </div>
          )}

          {takeLines.map((l, i) => {
            const takenBase = toBase(l.input_value, l.input_unit, l.portions_per_unit);
            const remainingBase = Math.max(0, l.stock_qty - (l.selected ? takenBase : 0));
            const otherUnit: InputUnit = l.input_unit === 'qty' ? 'portions' : 'qty';
            const otherDisplay = otherValue(l.input_value, l.input_unit, l.portions_per_unit);
            const takenValue = takenBase * l.portions_per_unit * l.price;

            return (
              <div
                key={l.inventory_item_id}
                className={`rounded-xl border-2 overflow-hidden transition ${
                  l.selected ? 'border-sky-300 bg-sky-50/40' : 'border-slate-200 bg-white'
                }`}
              >
                {/* Header with checkbox */}
                <button
                  onClick={() => updateTakeLine(i, { selected: !l.selected })}
                  className="w-full flex items-start gap-3 p-3 text-left active:bg-slate-50"
                >
                  <div className="pt-0.5 shrink-0">
                    {l.selected ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <Circle className="h-5 w-5 text-slate-300" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-slate-900">{l.name}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {l.portions_per_unit} {l.portion_unit}/{l.unit}
                    </div>
                  </div>
                  {l.has_price && l.price > 0 ? (
                    <div className="text-[10px] font-bold text-emerald-700 whitespace-nowrap shrink-0">
                      {money(l.price)}/{l.portion_unit}
                    </div>
                  ) : (
                    <span className="badge-red text-[9px] shrink-0">no price</span>
                  )}
                </button>

                {/* Selected — show input + calcs */}
                {l.selected && (
                  <div className="px-3 pb-3 space-y-2.5 border-t border-sky-100 pt-3">
                    {/* Stock */}
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">In stock</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {num(l.stock_qty)} {l.unit} · {num(l.stock_portions)} {l.portion_unit}
                      </span>
                    </div>

                    {/* Amount input */}
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1.5">
                        Amount Taken
                      </div>
                      <div className="flex items-stretch gap-2">
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          inputMode="decimal"
                          className="input !py-2.5 text-right tabular-nums flex-1"
                          value={l.input_value}
                          onChange={(e) => updateTakeLine(i, { input_value: +e.target.value || 0 })}
                        />
                        <button
                          type="button"
                          onClick={() => toggleTakeUnit(i)}
                          className="shrink-0 rounded-lg border-2 border-slate-200 bg-white px-3 py-2 text-[11px] font-bold text-slate-700 hover:border-sky-400 hover:text-sky-700 active:bg-sky-50 transition"
                        >
                          {l.input_unit === 'qty' ? l.unit : l.portion_unit}
                        </button>
                      </div>
                    </div>

                    {/* Equals / Remaining */}
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg bg-sky-50 ring-1 ring-sky-100 px-2.5 py-2">
                        <div className="text-[9px] uppercase tracking-wider text-sky-700 font-bold">
                          Equals
                        </div>
                        <div className="font-bold text-sky-800 mt-0.5 tabular-nums">
                          {num(otherDisplay)} {otherUnit === 'qty' ? l.unit : l.portion_unit}
                        </div>
                      </div>
                      <div className="rounded-lg bg-brand-50 ring-1 ring-brand-100 px-2.5 py-2">
                        <div className="text-[9px] uppercase tracking-wider text-brand-700 font-bold">
                          Remaining
                        </div>
                        <div className="font-bold text-brand-800 mt-0.5 tabular-nums">
                          {num(remainingBase)} {l.unit}
                        </div>
                      </div>
                    </div>

                    {/* Taken value */}
                    {l.price > 0 && l.input_value > 0 && (
                      <div className="flex items-center justify-between pt-2 border-t border-sky-100">
                        <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                          Taken Value
                        </span>
                        <span className="text-[13px] font-bold text-emerald-700 tabular-nums">
                          {money(takenValue)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Summary */}
        {selectedCount > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 border-t border-slate-100 pt-4">
            <div>
              <div className="text-[10px] sm:text-xs uppercase tracking-wider text-slate-500 font-semibold">
                Items Selected
              </div>
              <div className="text-lg sm:text-xl font-bold text-slate-800 tabular-nums">
                {selectedCount}
              </div>
            </div>
            <div className="text-right sm:text-left">
              <div className="text-[10px] sm:text-xs uppercase tracking-wider text-slate-500 font-semibold">
                Total Taken Value
              </div>
              <div className="text-lg sm:text-xl font-bold text-emerald-700 tabular-nums">
                {money(
                  takeLines
                    .filter((l) => l.selected)
                    .reduce((sum, l) => {
                      const base = toBase(l.input_value, l.input_unit, l.portions_per_unit);
                      return sum + base * l.portions_per_unit * l.price;
                    }, 0)
                )}
              </div>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 justify-center sm:justify-start">
            <Info className="h-3 w-3 shrink-0" /> Working on {outletName(takeOutlet)}
          </div>
          <div className="flex gap-2">
            <button onClick={() => setTakeOpen(false)} className="btn-outline flex-1 sm:flex-initial">
              Cancel
            </button>
            <button
              onClick={saveTake}
              disabled={takeSaving || selectedCount === 0}
              className="btn-primary flex-1 sm:flex-initial"
            >
              {takeSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : takeEditingId ? (
                <><Check className="h-4 w-4" /> Save Changes</>
              ) : (
                <><Sun className="h-4 w-4" /> Save Taken</>
              )}
            </button>
          </div>
        </div>
      </Modal>

      {/* ════════════════════════════════════════════════════════════════
         CLOSE MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        title="Close the Day"
        maxWidth="max-w-6xl"
      >
        <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 ring-1 ring-emerald-100 mb-4">
          Enter <strong>used</strong> (sold). <strong>Left</strong> is calculated automatically as
          <strong> taken − used</strong>. Leftovers are returned to inventory.
        </div>

        {/* ══ DESKTOP table ══ */}
        <div className="hidden md:block overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="text-right">Taken</th>
                <th className="text-right">Used</th>
                <th className="text-right">Equals</th>
                <th className="text-right">Left (auto)</th>
                <th className="text-right">Balance</th>
                <th className="text-right">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {closeLines.map((l, i) => {
                const balanced = isRowBalanced(l);
                const usedBase = toBase(l.used_input, l.input_unit, l.portions_per_unit);
                const leftBase = toBase(l.left_input, l.input_unit, l.portions_per_unit);
                const diff = l.taken_qty - (usedBase + leftBase);
                const unitLabel = l.input_unit === 'qty' ? l.unit : l.portion_unit;
                const otherLabel = l.input_unit === 'qty' ? l.portion_unit : l.unit;
                const usedOther = otherValue(l.used_input, l.input_unit, l.portions_per_unit);
                const leftOther = otherValue(l.left_input, l.input_unit, l.portions_per_unit);
                const revenue = usedBase * l.portions_per_unit * l.price;

                return (
                  <tr key={l.id}>
                    <td>
                      <div className="font-medium">{l.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {l.portions_per_unit} {l.portion_unit}/{l.unit}
                      </div>
                    </td>
                    <td className="text-right">
                      <div className="font-semibold">{num(l.taken_qty)} {l.unit}</div>
                      <div className="text-[11px] text-slate-500">
                        {num(l.taken_portions)} {l.portion_unit}
                      </div>
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          className="input !py-1.5 !w-24 text-right"
                          value={l.used_input}
                          onChange={(e) => setUsed(i, +e.target.value || 0)}
                        />
                        <button
                          type="button"
                          onClick={() => toggleCloseUnit(i)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700 transition"
                        >
                          {unitLabel}
                        </button>
                      </div>
                    </td>
                    <td className="text-right text-sky-700 font-semibold">
                      = {num(usedOther)} {otherLabel}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex flex-col items-end gap-1">
                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-sm font-semibold text-slate-700">
                          <Lock className="h-3 w-3 text-slate-400" />
                          {num(l.left_input)} {unitLabel}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          = {num(leftOther)} {otherLabel}
                        </div>
                      </div>
                    </td>
                    <td className="text-right">
                      {balanced ? (
                        <span className="badge-green inline-flex items-center gap-1">
                          <Check className="h-3 w-3" /> Balanced
                        </span>
                      ) : (
                        <span className="badge-red inline-flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> Off by {num(Math.abs(diff))}
                        </span>
                      )}
                    </td>
                    <td className="text-right text-emerald-700 font-semibold">
                      {money(revenue)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* ══ MOBILE cards ══ */}
        <div className="md:hidden space-y-2.5">
          {closeLines.map((l, i) => {
            const balanced = isRowBalanced(l);
            const usedBase = toBase(l.used_input, l.input_unit, l.portions_per_unit);
            const leftBase = toBase(l.left_input, l.input_unit, l.portions_per_unit);
            const diff = l.taken_qty - (usedBase + leftBase);
            const unitLabel = l.input_unit === 'qty' ? l.unit : l.portion_unit;
            const otherLabel = l.input_unit === 'qty' ? l.portion_unit : l.unit;
            const usedOther = otherValue(l.used_input, l.input_unit, l.portions_per_unit);
            const leftOther = otherValue(l.left_input, l.input_unit, l.portions_per_unit);
            const revenue = usedBase * l.portions_per_unit * l.price;

            return (
              <div
                key={l.id}
                className={`rounded-xl border-2 overflow-hidden ${
                  balanced ? 'border-emerald-200 bg-white' : 'border-red-200 bg-red-50/40'
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2 p-3 border-b border-slate-100">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-slate-900">{l.name}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {l.portions_per_unit} {l.portion_unit}/{l.unit}
                    </div>
                  </div>
                  {balanced ? (
                    <span className="badge-green inline-flex items-center gap-1 text-[9px] shrink-0">
                      <Check className="h-2.5 w-2.5" /> Balanced
                    </span>
                  ) : (
                    <span className="badge-red inline-flex items-center gap-1 text-[9px] shrink-0">
                      <AlertTriangle className="h-2.5 w-2.5" /> Off {num(Math.abs(diff))}
                    </span>
                  )}
                </div>

                {/* Body */}
                <div className="p-3 space-y-2.5">
                  {/* Taken (read-only) */}
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">Taken</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {num(l.taken_qty)} {l.unit} · {num(l.taken_portions)} {l.portion_unit}
                    </span>
                  </div>

                  {/* Used input */}
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1.5">
                      Used (sold)
                    </div>
                    <div className="flex items-stretch gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        inputMode="decimal"
                        className="input !py-2.5 text-right tabular-nums flex-1"
                        value={l.used_input}
                        onChange={(e) => setUsed(i, +e.target.value || 0)}
                      />
                      <button
                        type="button"
                        onClick={() => toggleCloseUnit(i)}
                        className="shrink-0 rounded-lg border-2 border-slate-200 bg-white px-3 py-2 text-[11px] font-bold text-slate-700 hover:border-sky-400 hover:text-sky-700 active:bg-sky-50 transition"
                      >
                        {unitLabel}
                      </button>
                    </div>
                    <div className="mt-1.5 text-[10px] text-sky-700">
                      = {num(usedOther)} {otherLabel}
                    </div>
                  </div>

                  {/* Left (auto) + Revenue */}
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg bg-slate-50 ring-1 ring-slate-200 px-2.5 py-2">
                      <div className="text-[9px] uppercase tracking-wider text-slate-600 font-bold flex items-center gap-1">
                        <Lock className="h-2.5 w-2.5" />
                        Left (auto)
                      </div>
                      <div className="font-bold text-slate-800 mt-0.5 tabular-nums">
                        {num(l.left_input)} {unitLabel}
                      </div>
                      <div className="text-[9px] text-slate-500 mt-0.5">
                        = {num(leftOther)} {otherLabel}
                      </div>
                    </div>
                    <div className="rounded-lg bg-emerald-50 ring-1 ring-emerald-100 px-2.5 py-2">
                      <div className="text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                        Revenue
                      </div>
                      <div className="font-bold text-emerald-700 mt-0.5 tabular-nums">
                        {money(revenue)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Total */}
        <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
          <div className="text-right">
            <div className="text-[10px] sm:text-xs uppercase tracking-wider text-slate-500 font-semibold">
              Revenue (Used Value)
            </div>
            <div className="text-lg sm:text-xl font-bold text-emerald-700 tabular-nums">
              {money(closeTotals.used)}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <label className="label">Closing Notes (optional)</label>
          <textarea
            className="input"
            rows={2}
            value={closeNotes}
            onChange={(e) => setCloseNotes(e.target.value)}
            placeholder="e.g. Two portions were damaged and discarded."
          />
        </div>

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button onClick={() => setCloseOpen(false)} className="btn-outline w-full sm:w-auto">
            Cancel
          </button>
          <button
            onClick={saveClose}
            disabled={closeSaving || !closeBalanced}
            className="btn-primary w-full sm:w-auto"
          >
            {closeSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <><Moon className="h-4 w-4" /> Close &amp; Submit</>
            )}
          </button>
        </div>
      </Modal>

      {/* ════════════════════════════════════════════════════════════════
         VIEW MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title="Daily Sheet Details"
        maxWidth="max-w-6xl"
      >
        {viewing && (
          <div>
            {/* Header chips */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-4 mb-4 text-[12px] sm:text-sm text-slate-600">
              <span className="flex items-center gap-1.5">
                <ClipboardList className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400" />
                <strong>{fmtDate(viewing.sheet_date)}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <Store className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400" />
                {outletName(viewing.outlet_id, viewing.outlet?.name)}
              </span>
              <span className="flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400" />
                {viewing.preparer?.full_name}
              </span>
              <span className={statusBadge(viewing.status)}>{statusLabel(viewing.status)}</span>
            </div>

            {/* Summary tiles */}
            <div className="grid grid-cols-2 gap-2 sm:gap-3 mb-4">
              <div className="rounded-xl bg-sky-50 p-3 ring-1 ring-sky-100">
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-sky-700 font-semibold">
                  Taken Value
                </div>
                <div className="mt-1 text-[14px] sm:text-lg font-bold text-sky-800 tabular-nums">
                  {money(viewing.total_taken_value)}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-100">
                <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-emerald-700 font-semibold">
                  Revenue
                </div>
                <div className="mt-1 text-[14px] sm:text-lg font-bold text-emerald-800 tabular-nums">
                  {money(viewing.total_revenue)}
                </div>
              </div>
            </div>

            {/* Manager feedback */}
            {viewing.manager_notes && !viewing.override_notes && (
              <div className="mb-3 rounded-xl bg-red-50 p-3 text-[12px] text-red-700 ring-1 ring-red-100 flex gap-2">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <div>
                  <strong>Manager feedback:</strong>
                  <div className="mt-1">{viewing.manager_notes}</div>
                </div>
              </div>
            )}

            {/* Escalated */}
            {viewing.escalated_at && (
              <div className="mb-3 rounded-xl bg-purple-50 p-3 text-[12px] text-purple-800 ring-1 ring-purple-100 flex gap-2">
                <ArrowUpCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <div>
                  <strong>Escalated to COO</strong> by {viewing.escalator?.full_name} on{' '}
                  {new Date(viewing.escalated_at).toLocaleString()}
                  {viewing.escalation_reason && (
                    <div className="mt-1 text-[11px] italic">"{viewing.escalation_reason}"</div>
                  )}
                </div>
              </div>
            )}

            {/* Overridden */}
            {viewing.overridden_at && (
              <div className="mb-3 rounded-xl bg-amber-50 p-3 text-[12px] text-amber-800 ring-1 ring-amber-100 flex gap-2">
                <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0" />
                <div>
                  <strong>Overridden by {viewing.overrider?.full_name}</strong>{' '}
                  ({viewing.overrider?.role?.toUpperCase()}) on{' '}
                  {new Date(viewing.overridden_at).toLocaleString()}
                  {viewing.override_notes && (
                    <div className="mt-1 text-[11px] italic">"{viewing.override_notes}"</div>
                  )}
                </div>
              </div>
            )}

            {/* Timestamps */}
            <div className="grid grid-cols-2 gap-2 sm:gap-3 mb-4">
              <div className="rounded-xl bg-sky-50 p-3 text-[11px] sm:text-xs text-sky-800 ring-1 ring-sky-100 flex items-center gap-2">
                <Sun className="h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold">Taken</div>
                  <div className="truncate">
                    {viewing.taken_at ? new Date(viewing.taken_at).toLocaleString() : '—'}
                  </div>
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3 text-[11px] sm:text-xs text-emerald-800 ring-1 ring-emerald-100 flex items-center gap-2">
                <Moon className="h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold">Closed</div>
                  <div className="truncate">
                    {viewing.closed_at ? new Date(viewing.closed_at).toLocaleString() : 'not yet'}
                  </div>
                </div>
              </div>
            </div>

            {/* ══ DESKTOP items table ══ */}
            <div className="hidden md:block overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="text-right">Opening</th>
                    <th className="text-right">Taken</th>
                    <th className="text-right">Used</th>
                    <th className="text-right">Left</th>
                    <th className="text-right">Balance</th>
                    <th className="text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {viewing.items?.map((it: any) => (
                    <tr key={it.id}>
                      <td className="font-medium">{it.name || '—'}</td>
                      <td className="text-right text-xs">
                        <div>{num(it.opening_qty)} {it.unit}</div>
                        <div className="text-slate-500">
                          {num(it.opening_portions)} {it.portion_unit}
                        </div>
                      </td>
                      <td className="text-right">
                        <div>{num(it.taken_qty)} {it.unit}</div>
                        <div className="text-slate-500 text-xs">
                          {num(it.taken_portions)} {it.portion_unit}
                        </div>
                      </td>
                      <td className="text-right">
                        <div className="font-semibold text-emerald-700">
                          {num(it.used_qty)} {it.unit}
                        </div>
                        <div className="text-slate-500 text-xs">
                          {num(it.used_portions)} {it.portion_unit}
                        </div>
                      </td>
                      <td className="text-right">
                        <div className="font-semibold text-sky-700">
                          {num(it.left_qty)} {it.unit}
                        </div>
                        <div className="text-slate-500 text-xs">
                          {num(it.left_portions)} {it.portion_unit}
                        </div>
                      </td>
                      <td className="text-right font-semibold text-brand-700">
                        <div>{num(it.balance_qty)} {it.unit}</div>
                        <div className="text-xs">
                          {num(it.balance_portions)} {it.portion_unit}
                        </div>
                      </td>
                      <td className="text-right text-emerald-700 font-semibold">
                        {money(it.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ══ MOBILE items cards ══ */}
            <div className="md:hidden space-y-2.5">
              {viewing.items?.map((it: any) => (
                <div key={it.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  {/* Item header */}
                  <div className="bg-gradient-to-r from-sky-50 to-emerald-50 px-3 py-2 border-b border-slate-100">
                    <div className="text-[13px] font-semibold text-slate-900">
                      {it.name || '—'}
                    </div>
                  </div>

                  {/* Body — grid of numbers */}
                  <div className="p-3 space-y-2 text-[11px]">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-slate-50 ring-1 ring-slate-100 px-2.5 py-2">
                        <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                          Opening
                        </div>
                        <div className="font-semibold text-slate-800 mt-0.5 tabular-nums">
                          {num(it.opening_qty)} {it.unit}
                        </div>
                        <div className="text-[9px] text-slate-500">
                          {num(it.opening_portions)} {it.portion_unit}
                        </div>
                      </div>
                      <div className="rounded-lg bg-sky-50 ring-1 ring-sky-100 px-2.5 py-2">
                        <div className="text-[9px] uppercase tracking-wider text-sky-700 font-bold">
                          Taken
                        </div>
                        <div className="font-semibold text-sky-800 mt-0.5 tabular-nums">
                          {num(it.taken_qty)} {it.unit}
                        </div>
                        <div className="text-[9px] text-sky-600">
                          {num(it.taken_portions)} {it.portion_unit}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-emerald-50 ring-1 ring-emerald-100 px-2.5 py-2">
                        <div className="text-[9px] uppercase tracking-wider text-emerald-700 font-bold">
                          Used
                        </div>
                        <div className="font-semibold text-emerald-700 mt-0.5 tabular-nums">
                          {num(it.used_qty)} {it.unit}
                        </div>
                        <div className="text-[9px] text-emerald-600">
                          {num(it.used_portions)} {it.portion_unit}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 ring-1 ring-slate-100 px-2.5 py-2">
                        <div className="text-[9px] uppercase tracking-wider text-slate-600 font-bold">
                          Left
                        </div>
                        <div className="font-semibold text-slate-800 mt-0.5 tabular-nums">
                          {num(it.left_qty)} {it.unit}
                        </div>
                        <div className="text-[9px] text-slate-500">
                          {num(it.left_portions)} {it.portion_unit}
                        </div>
                      </div>
                    </div>

                    {/* Revenue */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                        Revenue
                      </span>
                      <span className="text-[13px] font-bold text-emerald-700 tabular-nums">
                        {money(it.revenue)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Chef / Baker actions */}
            {isChef && viewing.status !== 'approved' && viewing.status !== 'open' && (
              <div className="mt-6 border-t border-slate-100 pt-4">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Your actions
                </div>
                <div className="flex flex-wrap gap-2 justify-end">
                  {viewing.status === 'rejected' && (
                    <>
                      {!viewing.escalated_at && (
                        <button
                          onClick={() => { setEscalating(viewing); setEscalationReason(''); }}
                          className="btn-purple"
                        >
                          <ArrowUpCircle className="h-4 w-4" /> Escalate to COO
                        </button>
                      )}
                      <button onClick={() => requestReopen(viewing.id)} className="btn-primary">
                        <RotateCcw className="h-4 w-4" /> Reopen for Corrections
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Manager actions */}
            {isManager && viewing.status !== 'open' && (
              <div className="mt-6 border-t border-slate-100 pt-4">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Review actions
                </div>

                {viewing.status === 'approved' ? (
                  <div className="flex flex-wrap gap-2 justify-end items-center">
                    <div className="rounded-xl bg-emerald-50 px-3 py-2 text-[11px] sm:text-xs font-medium text-emerald-700 ring-1 ring-emerald-200 inline-flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4" /> Approved · locked
                    </div>
                    {isSeniorReviewer && (
                      <button onClick={() => requestReopen(viewing.id)} className="btn-outline">
                        <RotateCcw className="h-4 w-4" /> Reopen
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap gap-2 sm:justify-end">
                    <button
                      onClick={() => { setRejecting(viewing); setRejectNote(''); }}
                      className="btn-danger"
                    >
                      <X className="h-4 w-4" /> Request Changes
                    </button>

                    {isSeniorReviewer && viewing.checked_by && viewing.status === 'rejected' && (
                      <button
                        onClick={() => { setOverriding(viewing); setOverrideDecision('approved'); setOverrideNotes(''); }}
                        className="btn-purple"
                      >
                        <ShieldCheck className="h-4 w-4" /> Override Manager
                      </button>
                    )}

                    <button onClick={() => requestApprove(viewing.id)} className="btn-success">
                      <Check className="h-4 w-4" /> Approve
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ════════════════════════════════════════════════════════════════
         REJECT MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title="Request Changes"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-amber-50 p-3 text-[12px] text-amber-800 ring-1 ring-amber-100 flex gap-2">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <div>
              Explain what the chef needs to correct. They will see this and can reopen the sheet to fix the quantities.
            </div>
          </div>
          <div>
            <label className="label">Notes to Chef</label>
            <textarea
              className="input"
              rows={4}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="e.g. The beef used quantities look too high — please re-count."
            />
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
            <button onClick={() => setRejecting(null)} className="btn-outline w-full sm:w-auto">
              Cancel
            </button>
            <button onClick={sendReject} className="btn-danger w-full sm:w-auto">
              <X className="h-4 w-4" /> Send Back to Chef
            </button>
          </div>
        </div>
      </Modal>

      {/* ════════════════════════════════════════════════════════════════
         ESCALATE MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!escalating}
        onClose={() => setEscalating(null)}
        title="Escalate to COO"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-purple-50 p-3 text-[12px] text-purple-800 ring-1 ring-purple-100 flex gap-2">
            <ArrowUpCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <div>
              The Chief Operations Officer will review this sheet and can override the manager's decision. Only use this when the manager's feedback is blocking your work.
            </div>
          </div>
          <div>
            <label className="label">Why does this need COO attention?</label>
            <textarea
              className="input"
              rows={4}
              value={escalationReason}
              onChange={(e) => setEscalationReason(e.target.value)}
              placeholder="Explain the situation clearly…"
            />
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
            <button onClick={() => setEscalating(null)} className="btn-outline w-full sm:w-auto">
              Cancel
            </button>
            <button onClick={sendEscalation} className="btn-purple w-full sm:w-auto">
              <ArrowUpCircle className="h-4 w-4" /> Send to COO
            </button>
          </div>
        </div>
      </Modal>

      {/* ════════════════════════════════════════════════════════════════
         OVERRIDE MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!overriding}
        onClose={() => setOverriding(null)}
        title="Override Manager Decision"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-amber-50 p-3 text-[12px] text-amber-800 ring-1 ring-amber-100 flex gap-2">
            <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0" />
            <div>
              As <strong>{user?.role === 'coo' ? 'COO' : 'Admin'}</strong>, you are overriding the manager's decision on this sheet. Both the chef and the manager will see this.
            </div>
          </div>

          <div>
            <label className="label">New Decision</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOverrideDecision('approved')}
                className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-3 text-sm font-semibold transition ${
                  overrideDecision === 'approved'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                }`}
              >
                <Check className="h-4 w-4" /> Approve
              </button>
              <button
                type="button"
                onClick={() => setOverrideDecision('rejected')}
                className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-3 text-sm font-semibold transition ${
                  overrideDecision === 'rejected'
                    ? 'border-red-500 bg-red-50 text-red-700 ring-2 ring-red-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-red-300'
                }`}
              >
                <X className="h-4 w-4" /> Reject
              </button>
            </div>
          </div>

          <div>
            <label className="label">Reason for Override</label>
            <textarea
              className="input"
              rows={4}
              value={overrideNotes}
              onChange={(e) => setOverrideNotes(e.target.value)}
              placeholder="Explain why you are overriding the manager's decision…"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
            <button onClick={() => setOverriding(null)} className="btn-outline w-full sm:w-auto">
              Cancel
            </button>
            <button onClick={sendOverride} className="btn-purple w-full sm:w-auto">
              <ShieldCheck className="h-4 w-4" /> Confirm Override
            </button>
          </div>
        </div>
      </Modal>

      {/* ════════════════════════════════════════════════════════════════
         CONFIRM MODAL
         ════════════════════════════════════════════════════════════════ */}
      <Modal
        open={!!confirm}
        onClose={() => !confirmBusy && setConfirm(null)}
        title={confirm?.title ?? ''}
        maxWidth="max-w-md"
      >
        {confirm && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 ${
                  confirm.variant === 'danger'
                    ? 'bg-red-50 text-red-600 ring-red-100'
                    : confirm.variant === 'success'
                      ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                      : confirm.variant === 'purple'
                        ? 'bg-purple-50 text-purple-600 ring-purple-100'
                        : confirm.variant === 'warning'
                          ? 'bg-amber-50 text-amber-600 ring-amber-100'
                          : 'bg-sky-50 text-sky-600 ring-sky-100'
                }`}
              >
                {confirm.icon === 'delete'   ? <Trash2 className="h-5 w-5" />
                : confirm.icon === 'approve' ? <Check className="h-5 w-5" />
                : confirm.icon === 'reject'  ? <X className="h-5 w-5" />
                : confirm.icon === 'reopen'  ? <RotateCcw className="h-5 w-5" />
                : confirm.icon === 'escalate'? <ArrowUpCircle className="h-5 w-5" />
                : confirm.icon === 'take'    ? <Sun className="h-5 w-5" />
                : confirm.icon === 'close'   ? <Moon className="h-5 w-5" />
                : <HelpCircle className="h-5 w-5" />}
              </div>
              <p className="text-sm text-slate-600 pt-1.5 leading-relaxed">
                {confirm.message}
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button
                onClick={() => setConfirm(null)}
                disabled={confirmBusy}
                className="btn-outline w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                onClick={runConfirm}
                disabled={confirmBusy}
                className={`w-full sm:w-auto ${
                  confirm.variant === 'danger'
                    ? 'btn-danger'
                    : confirm.variant === 'success'
                      ? 'btn-success'
                      : confirm.variant === 'purple'
                        ? 'btn-purple'
                        : 'btn-primary'
                }`}
              >
                {confirmBusy ? (
                  <><Loader2 className="h-4 w-4 animate-spin" /> Working…</>
                ) : (
                  confirm.confirmLabel
                )}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}