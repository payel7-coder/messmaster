import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  CheckCircle2,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  AlertCircle,
  Wallet
} from 'lucide-react';
import { BoarderSummary, MessSettings } from '../types';
import {
  formatReadableMonthWithPeriod,
  formatShortMonthDay,
  getBillingPeriod,
  getSettlementDateForMonth,
  isSameMonth
} from '../utils';

export interface BoarderSettlementSubmitPayload {
  boarderId: string;
  type: 'due_payment' | 'surplus_refund';
  amount: number;
  date: string;
  method: string;
  note: string;
}

interface BoarderSettlementModalProps {
  isOpen: boolean;
  onClose: () => void;
  boarderSummary: BoarderSummary | null;
  roomNo?: string;
  settings: MessSettings;
  onConfirm: (payload: BoarderSettlementSubmitPayload) => void;
}

const PAYMENT_METHODS = ['Cash', 'bKash', 'Nagad', 'Rocket', 'Bank'];

export default function BoarderSettlementModal({
  isOpen,
  onClose,
  boarderSummary,
  roomNo,
  settings,
  onConfirm,
}: BoarderSettlementModalProps) {
  const isDue = (boarderSummary?.balance || 0) < 0;
  const maxSettleable = Number(Math.abs(boarderSummary?.balance || 0).toFixed(2));
  const settlementType: 'due_payment' | 'surplus_refund' = isDue ? 'due_payment' : 'surplus_refund';

  const [amountInput, setAmountInput] = useState<string>('');
  const [dateInput, setDateInput] = useState<string>('');
  const [method, setMethod] = useState<string>('Cash');
  const [customNote, setCustomNote] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const billingPeriod = getBillingPeriod(settings.currentMonth, settings);

  useEffect(() => {
    if (isOpen && boarderSummary) {
      const exactAmt = Number(Math.abs(boarderSummary.balance).toFixed(2));
      setAmountInput(exactAmt > 0 ? String(exactAmt) : '');
      setDateInput(getSettlementDateForMonth(settings.currentMonth, settings));
      setMethod('Cash');
      setCustomNote('');
      setErrorMsg(null);
    }
  }, [isOpen, boarderSummary?.boarderId, boarderSummary?.balance, settings.currentMonth, settings.extendedMonths]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen || !boarderSummary || maxSettleable < 0.01) return null;

  const parsedAmount = Number(parseFloat(amountInput || '0').toFixed(2));
  const isValidAmount = !isNaN(parsedAmount) && parsedAmount > 0 && parsedAmount <= maxSettleable + 0.01;
  const remainingAfter = Number(Math.max(0, maxSettleable - (isNaN(parsedAmount) ? 0 : parsedAmount)).toFixed(2));
  const isDateInPeriod = isSameMonth(dateInput, settings.currentMonth, settings);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Please enter an amount greater than ৳0.');
      return;
    }
    if (parsedAmount > maxSettleable + 0.01) {
      setErrorMsg(`Amount cannot exceed current ${isDue ? 'due' : 'surplus'} of ৳${maxSettleable.toFixed(2)}.`);
      return;
    }
    if (!dateInput) {
      setErrorMsg('Please select a settlement date.');
      return;
    }

    const clampedAmount = Number(Math.min(maxSettleable, parsedAmount).toFixed(2));
    const defaultNote = isDue
      ? `Due Paid (${method})`
      : `Surplus Refunded (${method})`;
    const finalNote = customNote.trim()
      ? `${defaultNote} — ${customNote.trim()}`
      : defaultNote;

    onConfirm({
      boarderId: boarderSummary.boarderId,
      type: settlementType,
      amount: clampedAmount,
      date: dateInput,
      method,
      note: finalNote,
    });
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] overflow-y-auto bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Top Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                isDue
                  ? 'bg-rose-500/20 border-rose-400/30 text-rose-300'
                  : 'bg-emerald-500/20 border-emerald-400/30 text-emerald-300'
              }`}
            >
              {isDue ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                {isDue ? 'Mark Boarder Due as Paid' : 'Mark Boarder Surplus as Paid'}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {boarderSummary.boarderName}
                {(roomNo || boarderSummary.roomNo) ? ` · ${roomNo || boarderSummary.roomNo}` : ''} · {formatReadableMonthWithPeriod(settings.currentMonth, settings)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Balance Summary Banner */}
          <div
            className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
              isDue
                ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                : 'bg-blue-50/70 border-blue-200 text-blue-950'
            }`}
          >
            <div className="space-y-0.5 text-xs">
              <div className="font-bold">
                {isDue ? 'Outstanding Due to Collect' : 'Excess Surplus to Refund'}
              </div>
              <div className="text-[11px] opacity-80 font-mono">
                Charged ৳{boarderSummary.totalCost.toFixed(2)} · Net Dep ৳{boarderSummary.totalDeposit.toFixed(2)}
              </div>
            </div>
            <div className="text-right">
              <div className={`text-lg font-extrabold font-mono tabular-nums ${isDue ? 'text-rose-700' : 'text-blue-700'}`}>
                ৳{maxSettleable.toFixed(2)}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Amount Input */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">
                {isDue ? 'Amount Received (৳)' : 'Amount Refunded (৳)'}
              </label>
              <button
                type="button"
                onClick={() => {
                  setAmountInput(String(maxSettleable));
                  setErrorMsg(null);
                }}
                className="text-[11px] font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                Full: ৳{maxSettleable.toFixed(2)}
              </button>
            </div>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">৳</span>
              <input
                type="number"
                required
                min="0.01"
                max={maxSettleable + 0.01}
                step="0.01"
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-7 pr-3 py-2 text-sm font-bold font-mono text-slate-900 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>
            {isValidAmount && remainingAfter > 0.01 && (
              <p className="text-[11px] text-amber-700 mt-1 font-medium">
                Partial settlement: Remaining {isDue ? 'due' : 'surplus'} after this payment will be <strong>৳{remainingAfter.toFixed(2)}</strong>.
              </p>
            )}
          </div>

          {/* Payment Method Pills */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Payment Method
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PAYMENT_METHODS.map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    method === m
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Date & Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Date</span>
              </label>
              <input
                type="date"
                required
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Note (Optional)
              </label>
              <input
                type="text"
                placeholder={isDue ? 'e.g. Cleared by hand' : 'e.g. Sent to bKash'}
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-800 focus:bg-white focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
              />
            </div>
          </div>

          {!isDateInPeriod && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-800 text-[11px] rounded-lg leading-snug">
              Date ({dateInput}) is outside {formatShortMonthDay(billingPeriod.startDate)} – {formatShortMonthDay(billingPeriod.endDate)}. To adjust this month&apos;s balance sheet, pick a date inside the active billing period.
            </div>
          )}

          {/* Cash Impact Hint */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 text-[11px] text-slate-600 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              {isDue ? (
                <>
                  Adds <strong className="text-emerald-700 font-mono">+৳{isNaN(parsedAmount) ? '0' : parsedAmount.toFixed(2)}</strong> to Actual Cash in Hand &amp; settles boarder due.
                </>
              ) : (
                <>
                  Deducts <strong className="text-rose-700 font-mono">-৳{isNaN(parsedAmount) ? '0' : parsedAmount.toFixed(2)}</strong> from Actual Cash in Hand as refund payout.
                </>
              )}
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              id="btn-confirm-boarder-settlement"
              disabled={!isValidAmount}
              className={`px-4 py-2 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                isDue
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isDue ? 'Mark Due Paid' : 'Mark Surplus Paid'} (৳{isNaN(parsedAmount) ? '0.00' : parsedAmount.toFixed(2)})
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
