import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Plus,
  Trash2,
  Edit3,
  X,
  CheckCircle2,
  AlertCircle,
  Search,
  DollarSign,
  Calendar,
  CheckSquare,
  Square,
  Receipt
} from 'lucide-react';
import { Boarder, BoarderExtraBill, MessSettings } from '../types';
import { compareBoardersByRoom, formatReadableDate, formatReadableMonthWithPeriod, getBillingPeriod, isExtraBillInMonth, isSameMonth } from '../utils';
import { syncSettingsToFirestore } from '../services/firestoreService';

interface BoarderExtraBillsModalProps {
  isOpen: boolean;
  onClose: () => void;
  boarders: Boarder[];
  settings: MessSettings;
  setSettings: React.Dispatch<React.SetStateAction<MessSettings>>;
}

const PRESET_BILLS: Array<{
  label: string;
  title: string;
  amount: string;
  category: BoarderExtraBill['category'];
}> = [
  {
    label: 'Missed Bazaar Fine (৳200)',
    title: 'Missed Bazaar Duty Fine',
    amount: '200',
    category: 'bazar_fine',
  },
  {
    label: 'Missed Bazaar Fine (৳100)',
    title: 'Missed Bazaar Duty Fine',
    amount: '100',
    category: 'bazar_fine',
  },
  {
    label: 'Late Deposit Fine (৳100)',
    title: 'Late Deposit / Payment Fine',
    amount: '100',
    category: 'penalty',
  },
  {
    label: 'Personal Extra Charge',
    title: 'Personal Extra Bill',
    amount: '',
    category: 'personal_bill',
  },
];

const CATEGORY_LABELS: Record<NonNullable<BoarderExtraBill['category']>, { label: string; badgeClass: string }> = {
  bazar_fine: {
    label: 'Bazar Fine',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  penalty: {
    label: 'Penalty',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  personal_bill: {
    label: 'Personal Bill',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  other: {
    label: 'Other',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export default function BoarderExtraBillsModal({
  isOpen,
  onClose,
  boarders,
  settings,
  setSettings,
}: BoarderExtraBillsModalProps) {
  const currentMonth = settings.currentMonth;
  const todayIso = new Date().toISOString().split('T')[0];
  const periodStart = getBillingPeriod(currentMonth, settings).startDate;
  const defaultDate = isSameMonth(todayIso, currentMonth, settings) ? todayIso : periodStart;

  const sortedActiveBoarders = useMemo(
    () => boarders.filter(b => b.isActive).sort(compareBoardersByRoom),
    [boarders]
  );

  const monthExtraBills = useMemo(() => {
    return (settings.boarderExtraBills || [])
      .filter(eb => isExtraBillInMonth(eb, currentMonth, settings))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [settings.boarderExtraBills, currentMonth, settings.extendedMonths]);

  const [viewMode, setViewMode] = useState<'create' | 'list'>(
    monthExtraBills.length === 0 ? 'create' : 'list'
  );
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [selectedBoarderIds, setSelectedBoarderIds] = useState<string[]>([]);
  const [boarderSearch, setBoarderSearch] = useState('');
  const [title, setTitle] = useState('Missed Bazaar Duty Fine');
  const [amountInput, setAmountInput] = useState('200');
  const [category, setCategory] = useState<NonNullable<BoarderExtraBill['category']>>('bazar_fine');
  const [date, setDate] = useState(defaultDate);
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDate(isSameMonth(todayIso, currentMonth, settings) ? todayIso : periodStart);
    setFeedback(null);
  }, [isOpen, currentMonth, periodStart, settings.extendedMonths, todayIso]);

  if (!isOpen) return null;

  const filteredBoarders = sortedActiveBoarders.filter(b => {
    const q = boarderSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.name.toLowerCase().includes(q) ||
      (b.roomNo || '').toLowerCase().includes(q)
    );
  });

  const resetForm = () => {
    setEditingBillId(null);
    setSelectedBoarderIds([]);
    setBoarderSearch('');
    setTitle('Missed Bazaar Duty Fine');
    setAmountInput('200');
    setCategory('bazar_fine');
    setDate(defaultDate);
    setNote('');
  };

  const handleToggleBoarder = (id: string) => {
    if (editingBillId) {
      // Editing applies to a single bill's boarder
      setSelectedBoarderIds([id]);
      return;
    }
    setSelectedBoarderIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleStartEdit = (bill: BoarderExtraBill) => {
    setEditingBillId(bill.id);
    setSelectedBoarderIds([bill.boarderId]);
    setTitle(bill.title);
    setAmountInput(String(bill.amount));
    setCategory(bill.category || 'other');
    setDate(bill.date);
    setNote(bill.note || '');
    setFeedback(null);
    setViewMode('create');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsedAmount = parseFloat(amountInput);
    if (!title.trim()) {
      setFeedback({ type: 'error', text: 'Please enter a bill or fine reason.' });
      return;
    }
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setFeedback({ type: 'error', text: 'Please enter a valid positive amount in Taka.' });
      return;
    }
    if (selectedBoarderIds.length === 0) {
      setFeedback({ type: 'error', text: 'Select at least one boarder to charge this bill.' });
      return;
    }

    const billMonth = isSameMonth(date, currentMonth, settings)
      ? currentMonth
      : (date ? date.slice(0, 7) : currentMonth);
    const existingList = settings.boarderExtraBills || [];
    let updatedList: BoarderExtraBill[];

    if (editingBillId) {
      updatedList = existingList.map(item =>
        item.id === editingBillId
          ? {
              ...item,
              boarderId: selectedBoarderIds[0],
              month: billMonth,
              date,
              title: title.trim(),
              amount: Number(parsedAmount.toFixed(2)),
              category,
              note: note.trim() || undefined,
            }
          : item
      );
      setFeedback({
        type: 'success',
        text: `Updated extra bill "${title.trim()}" (৳${parsedAmount.toLocaleString('en-IN')}).`,
      });
    } else {
      const nowIso = new Date().toISOString();
      const newRecords: BoarderExtraBill[] = selectedBoarderIds.map((bId, idx) => ({
        id: `eb_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        boarderId: bId,
        month: billMonth,
        date,
        title: title.trim(),
        amount: Number(parsedAmount.toFixed(2)),
        category,
        note: note.trim() || undefined,
        createdAt: nowIso,
      }));
      updatedList = [...newRecords, ...existingList];
      setFeedback({
        type: 'success',
        text: `Added ৳${parsedAmount.toLocaleString('en-IN')} (${title.trim()}) to ${selectedBoarderIds.length} boarder${selectedBoarderIds.length > 1 ? 's' : ''}.`,
      });
    }

    const updatedSettings: MessSettings = {
      ...settings,
      boarderExtraBills: updatedList,
    };

    setSettings(updatedSettings);
    localStorage.setItem('mess_settings', JSON.stringify(updatedSettings));
    syncSettingsToFirestore(updatedSettings);

    resetForm();
    setViewMode('list');
  };

  const handleDelete = (billId: string) => {
    const existingList = settings.boarderExtraBills || [];
    const updatedSettings: MessSettings = {
      ...settings,
      boarderExtraBills: existingList.filter(b => b.id !== billId),
    };
    setSettings(updatedSettings);
    localStorage.setItem('mess_settings', JSON.stringify(updatedSettings));
    syncSettingsToFirestore(updatedSettings);
    setFeedback({ type: 'success', text: 'Extra bill removed and boarder balance recalculated.' });
  };

  const totalMonthExtraBills = monthExtraBills.reduce((sum, eb) => sum + (eb.amount || 0), 0);

  return createPortal(
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-5 py-6 animate-fadeIn">
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-rose-500/20 border border-rose-400/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">
                Boarder Extra Bills & Fines
              </h3>
              <p className="text-[11px] text-slate-400">
                Assign individual fines (e.g. missed bazaar duty ৳200) or personal charges for {formatReadableMonthWithPeriod(currentMonth, settings)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            id="btn-close-extra-bills-modal"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer transition-colors"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher + Summary Bar */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setViewMode('create');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'create'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{editingBillId ? 'Edit Bill / Fine' : 'Add Bill / Fine'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'list'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Ledger ({monthExtraBills.length})</span>
            </button>
          </div>

          <div className="text-xs font-mono tabular-nums text-slate-600">
            Month Total:{' '}
            <strong className="text-rose-700 font-bold">
              ৳ {totalMonthExtraBills.toLocaleString('en-IN')}
            </strong>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                feedback.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {feedback.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              )}
              <span className="font-medium">{feedback.text}</span>
            </div>
          )}

          {viewMode === 'create' ? (
            <form onSubmit={handleSave} className="space-y-4">
              {/* Quick Presets */}
              <div>
                <span className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                  Quick Presets
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_BILLS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setTitle(preset.title);
                        if (preset.amount) setAmountInput(preset.amount);
                        if (preset.category) setCategory(preset.category);
                      }}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-700 cursor-pointer transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reason / Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    id="input-extra-bill-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Missed Bazaar Duty Fine"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount per Selected Boarder (৳) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">৳</span>
                    <input
                      type="number"
                      required
                      min="1"
                      step="any"
                      id="input-extra-bill-amount"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="200"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-7 pr-3 py-2 text-xs font-bold font-mono text-slate-900 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as NonNullable<BoarderExtraBill['category']>)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                  >
                    <option value="bazar_fine">Bazar Duty Fine</option>
                    <option value="penalty">Penalty / Fine</option>
                    <option value="personal_bill">Personal Extra Bill</option>
                    <option value="other">Other Individual Charge</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Optional Note
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Missed scheduled Tuesday morning bazar turn"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              {/* Boarder Multi-Select / Picker */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-800">
                    {editingBillId
                      ? 'Select Boarder'
                      : `Select Boarder(s) to Charge (${selectedBoarderIds.length} selected)`}
                  </div>
                  <div className="relative w-full sm:w-48">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
                    <input
                      type="text"
                      value={boarderSearch}
                      onChange={(e) => setBoarderSearch(e.target.value)}
                      placeholder="Search name or room..."
                      className="w-full bg-white border border-slate-200 rounded-lg pl-7 pr-2.5 py-1 text-[11px] focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="max-h-48 overflow-y-auto p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-white">
                  {filteredBoarders.length === 0 ? (
                    <div className="col-span-2 text-center py-6 text-xs text-slate-400">
                      No active boarders match your search.
                    </div>
                  ) : (
                    filteredBoarders.map((b) => {
                      const isSelected = selectedBoarderIds.includes(b.id);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => handleToggleBoarder(b.id)}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-rose-50/70 border-rose-300 text-rose-950'
                              : 'bg-slate-50/50 border-slate-200/80 hover:bg-slate-100/70 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-rose-600 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="text-xs font-semibold truncate">{b.name}</span>
                          </div>
                          {b.roomNo && (
                            <span className="text-[10px] font-mono bg-white border border-slate-200 px-1.5 py-0.5 rounded text-slate-600 shrink-0">
                              {b.roomNo}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Impact Note */}
              <div className="bg-blue-50/60 border border-blue-200/80 rounded-xl px-3.5 py-2.5 text-[11px] text-blue-900">
                <strong>Direct Balance Impact:</strong> This charge is added strictly to the selected boarder(s) Total Charged (excluded from general meal rate & shared bills).
              </div>

              {/* Submit Row */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                {editingBillId && (
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setViewMode('list');
                    }}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="submit"
                  id="btn-save-extra-bill"
                  className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-4 py-2.5 rounded-xl cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    {editingBillId
                      ? 'Update Extra Bill'
                      : selectedBoarderIds.length > 1
                      ? `Apply ৳${parseFloat(amountInput) || 0} to ${selectedBoarderIds.length} Boarders`
                      : 'Add Extra Bill'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              {monthExtraBills.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-2.5">
                  <DollarSign className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700">
                    No extra bills or fines recorded for {formatReadableMonthWithPeriod(currentMonth, settings)}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setViewMode('create')}
                    className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3.5 py-2 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add First Extra Bill / Fine</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {monthExtraBills.map((eb) => {
                    const b = boarders.find(m => m.id === eb.boarderId);
                    const catMeta = CATEGORY_LABELS[eb.category || 'other'];
                    return (
                      <div
                        key={eb.id}
                        className="p-3.5 bg-white hover:bg-slate-50/70 flex items-start sm:items-center justify-between gap-3 transition-colors"
                      >
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              {b ? b.name : 'Unknown Boarder'}
                            </span>
                            {b?.roomNo && (
                              <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                                {b.roomNo}
                              </span>
                            )}
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${catMeta.badgeClass}`}>
                              {catMeta.label}
                            </span>
                          </div>
                          <p className="text-xs font-medium text-slate-700">{eb.title}</p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span className="font-mono">{formatReadableDate(eb.date)}</span>
                            {eb.note && (
                              <>
                                <span>·</span>
                                <span className="text-slate-500 truncate max-w-xs">{eb.note}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-sm font-bold font-mono tabular-nums text-rose-700">
                            +৳ {eb.amount.toLocaleString('en-IN')}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(eb)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer transition-colors"
                            title="Edit bill"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(eb.id)}
                            className="p-1.5 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                            title="Delete bill"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
