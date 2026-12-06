import React, { useRef, useState } from 'react';
import { 
  Printer, 
  Download, 
  Upload, 
  Trash2, 
  FileSpreadsheet, 
  FileText, 
  TrendingUp, 
  PlusCircle, 
  DollarSign, 
  RefreshCw,
  Info,
  ChevronDown,
  ChevronUp,
  Calculator,
  Lock,
  Sparkles,
  ArrowRightLeft,
  History,
  CalendarCheck,
  Database,
  AlertTriangle,
  CheckCircle2,
  RotateCcw
} from 'lucide-react';
import { Boarder, Deposit, DailyMealLog, BazaarCost, MiscellaneousCosts, MessSettings, MonthReport, BoarderSummary } from '../types';
import { formatReadableMonth, formatReadableMonthWithPeriod } from '../utils';
import PrintablePdfReportModal from './PrintablePdfReportModal';
import BoarderMealSheetModal from './BoarderMealSheetModal';
import DepositStatementModal from './DepositStatementModal';
import BoarderSettlementModal, { BoarderSettlementSubmitPayload } from './BoarderSettlementModal';
import { generateMonthlyReportPdf } from '../utils/pdfGenerator';

interface MonthEndReportProps {
  report: MonthReport;
  boarders: Boarder[];
  deposits: Deposit[];
  mealLogs: DailyMealLog[];
  bazaarCosts: BazaarCost[];
  miscCosts: MiscellaneousCosts;
  settings: MessSettings;
  onClearData: () => void;
  onSimulateData: () => void;
  onImportBackup: (importedState: any) => void;
  isManager?: boolean;
  onRequireManagerLogin?: () => void;
  onOpenHandoverModal?: () => void;
  onSelectMonth?: (month: string) => void;
  onMarkBoarderBalancePaid?: (payload: BoarderSettlementSubmitPayload) => void;
  onUndoBoarderSettlement?: (boarderId: string) => void;
}

export default function MonthEndReport({
  report,
  boarders,
  deposits,
  mealLogs,
  bazaarCosts,
  miscCosts,
  settings,
  onClearData,
  onSimulateData,
  onImportBackup,
  isManager = false,
  onRequireManagerLogin,
  onOpenHandoverModal,
  onSelectMonth,
  onMarkBoarderBalancePaid,
  onUndoBoarderSettlement,
}: MonthEndReportProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showMealSheetModal, setShowMealSheetModal] = useState(false);
  const [showDepositStatementModal, setShowDepositStatementModal] = useState(false);
  const [settlingBoarder, setSettlingBoarder] = useState<BoarderSummary | null>(null);
  const [openHubMenu, setOpenHubMenu] = useState<'pdfs' | 'data' | null>(null);
  const hubMenuRef = useRef<HTMLDivElement>(null);
  const hasSpecialFeast = (report.totalSpecialMealCost || 0) > 0;
  const hasExtraBills = (report.totalExtraBills || 0) > 0;
  const totalTableCols = 7 + (hasSpecialFeast ? 1 : 0) + (hasExtraBills ? 1 : 0);
  const grandTotalCharged =
    report.totalBazaarCost +
    report.totalFixedCost +
    (report.totalSpecialMealCost || 0) +
    (report.totalExtraBills || 0);

  React.useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (hubMenuRef.current && !hubMenuRef.current.contains(e.target as Node)) {
        setOpenHubMenu(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenHubMenu(null);
    };
    if (openHubMenu) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleEsc);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openHubMenu]);

  // State for tracking which boarders' step-by-step calculations are expanded
  const [expandedBoarders, setExpandedBoarders] = useState<Record<string, boolean>>({});

  // Toggle all calculations
  const toggleAllCalculations = () => {
    const allExpanded = report.boardersReport.length > 0 && report.boardersReport.every(b => expandedBoarders[b.boarderId]);
    const nextState: Record<string, boolean> = {};
    report.boardersReport.forEach(b => {
      nextState[b.boarderId] = !allExpanded;
    });
    setExpandedBoarders(nextState);
  };

  const isAllExpanded = report.boardersReport.length > 0 && report.boardersReport.every(b => expandedBoarders[b.boarderId]);

  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  // Direct download PDF function
  const handleDownloadReportPdf = () => {
    try {
      setIsDownloadingPdf(true);
      const doc = generateMonthlyReportPdf(
        report,
        boarders,
        deposits,
        mealLogs,
        bazaarCosts,
        miscCosts,
        settings,
        {
          includeBazaarList: true,
          includeFixedCostsBreakdown: true,
          includeMemberSlips: false,
        }
      );
      const cleanMessName = (settings.messName || 'Mess').replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`${cleanMessName}_Monthly_Report_${report.month}.pdf`);
    } catch (err) {
      console.error('Error generating PDF report:', err);
      setShowPdfModal(true);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // Export database state to JSON file
  const handleExportBackup = () => {
    const backupState = {
      boarders,
      deposits,
      mealLogs,
      bazaarCosts,
      miscCosts,
      settings,
      backupVersion: "1.0",
      exportedAt: new Date().toISOString()
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupState, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `Mess_Meal_Backup_${settings.currentMonth}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // Import database state from JSON
  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const importedData = JSON.parse(event.target?.result as string);
        if (importedData && Array.isArray(importedData.boarders) && Array.isArray(importedData.deposits)) {
          onImportBackup(importedData);
          alert("Backup state imported successfully!");
        } else {
          alert("Invalid backup file structure! Please make sure it's a valid Mess Meal Manager backup file.");
        }
      } catch (err) {
        alert("Failed to parse JSON backup file!");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      
      {/* Printable Report Header Panel (Hidden on standard screen, visible during printing) */}
      <div className="hidden print:block font-sans p-6 text-gray-900 border-b border-gray-300">
        <div className="text-center">
          <h1 className="text-2xl font-bold uppercase tracking-wide">{settings.messName}</h1>
          <p className="text-sm font-semibold text-gray-600 mt-1">Monthly Meal Sheet & Audit Statement</p>
          <p className="text-xs text-gray-500 font-mono mt-0.5">Month: {formatReadableMonthWithPeriod(report.month, settings)}</p>
        </div>
      </div>

      {/* Main Control Hub */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 print:hidden flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-600" />
            <span>Audit & Month-End Calculations Hub</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isManager 
              ? "Generate physical invoice slips, export vector PDF reports, or backup mess data."
              : "Review month-end calculations, meal costs, and shared bill balances."}
          </p>
        </div>

        <div ref={hubMenuRef} className="flex flex-wrap items-center gap-2">
          {/* ONLY MANAGERS CAN SEE MEAL SHEET PDF, MONTHLY AUDIT PDF, AND DIRECT PRINT OPTIONS */}
          {isManager ? (
            <>
              {onOpenHandoverModal && (
                <button
                  type="button"
                  onClick={onOpenHandoverModal}
                  id="btn-close-month-handover"
                  className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-3.5 py-2 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  title="Finalize monthly calculations, settle balances, and handover to new incoming manager"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Close Month & Handover</span>
                </button>
              )}

              {/* Grouped PDF Export Menu */}
              <div className="relative">
                <button
                  type="button"
                  id="btn-report-export-pdfs-menu"
                  onClick={() => setOpenHubMenu(prev => (prev === 'pdfs' ? null : 'pdfs'))}
                  className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-3.5 py-2 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Export PDFs</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${openHubMenu === 'pdfs' ? 'rotate-180' : ''}`} />
                </button>

                {openHubMenu === 'pdfs' && (
                  <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-64 bg-white border border-slate-200/90 rounded-xl shadow-xl py-1.5 z-40 animate-scaleIn">
                    <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                      PDF Statements
                    </div>

                    <button
                      type="button"
                      id="btn-generate-pdf-modal"
                      onClick={() => {
                        setOpenHubMenu(null);
                        setShowPdfModal(true);
                      }}
                      className="w-full flex items-start gap-2.5 px-3 py-2.5 text-left hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <FileText className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-semibold text-slate-900">Monthly Audit PDF</div>
                        <div className="text-[11px] text-slate-500">Preview & customize member slips</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      id="btn-download-pdf-direct"
                      disabled={isDownloadingPdf}
                      onClick={() => {
                        setOpenHubMenu(null);
                        handleDownloadReportPdf();
                      }}
                      className="w-full flex items-start gap-2.5 px-3 py-2.5 text-left hover:bg-slate-50 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <Download className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          {isDownloadingPdf ? 'Downloading…' : 'Quick Download Audit PDF'}
                        </div>
                        <div className="text-[11px] text-slate-500">Instant save with vouchers</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      id="btn-generate-meal-sheet-modal"
                      onClick={() => {
                        setOpenHubMenu(null);
                        setShowMealSheetModal(true);
                      }}
                      className="w-full flex items-start gap-2.5 px-3 py-2.5 text-left hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-semibold text-slate-900">Meal Sheet PDF</div>
                        <div className="text-[11px] text-slate-500">31-day attendance by room no.</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      id="btn-report-deposit-statement-pdf"
                      onClick={() => {
                        setOpenHubMenu(null);
                        setShowDepositStatementModal(true);
                      }}
                      className="w-full flex items-start gap-2.5 px-3 py-2.5 text-left hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <DollarSign className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-semibold text-slate-900">Deposit Statement PDF</div>
                        <div className="text-[11px] text-slate-500">All boarders cash & balances</div>
                      </div>
                    </button>
                  </div>
                )}
              </div>

              {/* Grouped Data & Backup Menu */}
              <div className="relative">
                <button
                  type="button"
                  id="btn-report-data-backup-menu"
                  onClick={() => setOpenHubMenu(prev => (prev === 'data' ? null : 'data'))}
                  className="flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-xs px-3.5 py-2 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Database className="w-3.5 h-3.5 text-slate-500" />
                  <span>Data & Backup</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${openHubMenu === 'data' ? 'rotate-180' : ''}`} />
                </button>

                {openHubMenu === 'data' && (
                  <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200/90 rounded-xl shadow-xl py-1.5 z-40 animate-scaleIn">
                    <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                      Backup & Maintenance
                    </div>

                    <button
                      type="button"
                      id="btn-export-json"
                      onClick={() => {
                        setOpenHubMenu(null);
                        handleExportBackup();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
                    >
                      <Download className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Backup JSON</span>
                    </button>

                    <button
                      type="button"
                      id="btn-import-json"
                      onClick={() => {
                        setOpenHubMenu(null);
                        fileInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
                    >
                      <Upload className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Restore from JSON</span>
                    </button>

                    <div className="my-1 border-t border-slate-100" />

                    <button
                      type="button"
                      id="btn-clear-month"
                      onClick={() => {
                        setOpenHubMenu(null);
                        onClearData();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left hover:bg-rose-50 text-xs font-semibold text-rose-700 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Wipe Month Data</span>
                    </button>
                  </div>
                )}
              </div>

              <input
                type="file"
                ref={fileInputRef}
                onChange={handleImportFileChange}
                accept=".json"
                className="hidden"
              />
            </>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600 px-2.5 py-1">
                Public Read-Only View
              </span>
              <button
                onClick={onRequireManagerLogin}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-3.5 py-2 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                title="Manager login required for PDF exports, print, and administrative tools"
              >
                <Lock className="w-3.5 h-3.5 text-white" />
                <span>Manager PDF & Print</span>
              </button>
            </div>
          )}

        </div>
      </div>

      {/* --- SECTION 1: MASTER SUMMARY SHEET TABLE --- */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-6 overflow-hidden print:border-none print:shadow-none print:p-0">
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-4 mb-4 print:mb-2 gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 uppercase tracking-tight flex items-center gap-1.5">
              <FileSpreadsheet className="w-5 h-5 text-blue-600 print:hidden" />
              Mess Master Balance Sheet
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Consolidated summary of all boarder balances for {formatReadableMonthWithPeriod(report.month, settings)}</p>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <button
              onClick={toggleAllCalculations}
              className="flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs px-3 py-1.5 rounded-lg border border-blue-100 cursor-pointer transition-colors"
            >
              <Calculator className="w-3.5 h-3.5 text-blue-600" />
              {isAllExpanded ? 'Hide All Calculations' : 'Show All Calculations'}
            </button>
          </div>
          <span className="hidden print:inline-block text-xs font-semibold text-slate-500">
            Printed: {new Date().toLocaleDateString('en-GB')}
          </span>
        </div>

        {/* Settlement Summary Strip */}
        {(() => {
          const totalUnpaidDues = report.boardersReport
            .filter(r => r.balance < -0.01)
            .reduce((s, r) => s + Math.abs(r.balance), 0);
          const totalUnpaidSurplus = report.boardersReport
            .filter(r => r.balance > 0.01)
            .reduce((s, r) => s + r.balance, 0);
          const totalDueCollected = report.boardersReport
            .reduce((s, r) => s + (r.duePaidAmount || 0), 0);
          const totalSurplusRefunded = report.boardersReport
            .reduce((s, r) => s + (r.surplusRefundedAmount || 0), 0);

          if (
            totalUnpaidDues < 0.01 &&
            totalUnpaidSurplus < 0.01 &&
            totalDueCollected < 0.01 &&
            totalSurplusRefunded < 0.01
          ) {
            return null;
          }

          return (
            <div className="mb-4 grid grid-cols-2 lg:grid-cols-4 gap-2.5 print:hidden">
              <div className="bg-rose-50/70 border border-rose-200/80 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-rose-800">Remaining Dues</span>
                <span className="font-mono font-bold text-xs text-rose-700">৳ {totalUnpaidDues.toFixed(2)}</span>
              </div>
              <div className="bg-blue-50/70 border border-blue-200/80 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-blue-800">Remaining Surplus</span>
                <span className="font-mono font-bold text-xs text-blue-700">৳ {totalUnpaidSurplus.toFixed(2)}</span>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-emerald-800">Due Collected</span>
                <span className="font-mono font-bold text-xs text-emerald-700">৳ {totalDueCollected.toFixed(2)}</span>
              </div>
              <div className="bg-teal-50/70 border border-teal-200/80 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-teal-800">Surplus Paid</span>
                <span className="font-mono font-bold text-xs text-teal-700">৳ {totalSurplusRefunded.toFixed(2)}</span>
              </div>
            </div>
          );
        })()}

        {/* Big Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/50 text-gray-500 uppercase text-[9px] font-bold tracking-wider print:bg-transparent">
                <th className="p-3">Member Name</th>
                <th className="p-3 text-center">Meals Logged</th>
                <th className="p-3 text-right">Meal Cost (A)</th>
                <th className="p-3 text-right">Fixed Bills (B)</th>
                {hasSpecialFeast && <th className="p-3 text-right text-purple-700">Special Feast (C)</th>}
                {hasExtraBills && (
                  <th className="p-3 text-right text-rose-700">
                    Extra / Fines ({hasSpecialFeast ? 'D' : 'C'})
                  </th>
                )}
                <th className="p-3 text-right">
                  Total Charged (A+B{hasSpecialFeast ? '+C' : ''}{hasExtraBills ? (hasSpecialFeast ? '+D' : '+C') : ''})
                </th>
                <th className="p-3 text-right">Total Deposited</th>
                <th className="p-3 text-right">Net Balance Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {report.boardersReport.map((bSum) => {
                const bDetails = boarders.find(b => b.id === bSum.boarderId);
                const isMemberActive = bDetails ? bDetails.isActive : true;
                const isExpanded = !!expandedBoarders[bSum.boarderId];

                return (
                  <React.Fragment key={bSum.boarderId}>
                    <tr 
                      className="hover:bg-blue-50/30 cursor-pointer transition-colors group print:hover:bg-transparent"
                      onClick={() => {
                        setExpandedBoarders(prev => ({
                          ...prev,
                          [bSum.boarderId]: !prev[bSum.boarderId]
                        }));
                      }}
                      title="Click to toggle step-by-step calculations"
                    >
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-400 print:hidden shrink-0">
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5 text-blue-500" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600" />
                            )}
                          </span>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-gray-900">{bSum.boarderName}</span>
                              {bDetails?.roomNo && (
                                <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded font-mono font-medium">
                                  {bDetails.roomNo}
                                </span>
                              )}
                              {!isMemberActive && <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-gray-100 text-gray-400">INACTIVE</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-center font-semibold text-gray-700">{bSum.totalMeals}</td>
                      <td className="p-3 text-right font-mono text-gray-600">৳ {bSum.mealCost.toFixed(2)}</td>
                      <td className="p-3 text-right font-mono text-gray-600">৳ {bSum.fixedCostShare.toFixed(2)}</td>
                      {hasSpecialFeast && (
                        <td className="p-3 text-right font-mono font-medium text-purple-700">
                          {(bSum.specialMealCost || 0) > 0 ? (
                            <span>৳ {(bSum.specialMealCost || 0).toFixed(2)}</span>
                          ) : (
                            <span className="text-slate-300">৳ 0.00</span>
                          )}
                        </td>
                      )}
                      {hasExtraBills && (
                        <td className="p-3 text-right font-mono font-medium text-rose-700">
                          {(bSum.extraBillCost || 0) > 0 ? (
                            <span>৳ {(bSum.extraBillCost || 0).toFixed(2)}</span>
                          ) : (
                            <span className="text-slate-300">৳ 0.00</span>
                          )}
                        </td>
                      )}
                      <td className="p-3 text-right font-mono font-bold text-slate-800">৳ {bSum.totalCost.toFixed(2)}</td>
                      <td className="p-3 text-right font-mono font-bold text-blue-700">৳ {bSum.totalDeposit.toFixed(2)}</td>
                      <td className="p-3 text-right">
                        {(() => {
                          const hasSettlement =
                            (bSum.duePaidAmount || 0) > 0 || (bSum.surplusRefundedAmount || 0) > 0;
                          const isSettled =
                            Math.abs(bSum.balance) < 0.01 &&
                            (bSum.settlementStatus === 'due_settled' ||
                              bSum.settlementStatus === 'surplus_settled' ||
                              bSum.settlementStatus === 'settled');

                          return (
                            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                              {isSettled ? (
                                <span className="inline-flex items-center gap-1 font-mono font-bold px-2 py-1 rounded text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 print:bg-transparent print:border-none">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600 print:hidden" />
                                  {bSum.settlementStatus === 'due_settled'
                                    ? `Due Paid (৳${(bSum.duePaidAmount || 0).toFixed(2)})`
                                    : bSum.settlementStatus === 'surplus_settled'
                                      ? `Surplus Paid (৳${(bSum.surplusRefundedAmount || 0).toFixed(2)})`
                                      : 'Settled (৳0.00)'}
                                </span>
                              ) : (
                                <span
                                  className={`font-mono font-bold px-2 py-1 rounded text-[11px] ${
                                    bSum.balance >= 0
                                      ? 'bg-blue-50 text-blue-800 border border-blue-100 print:bg-transparent print:border-none'
                                      : 'bg-rose-50 text-rose-800 border border-rose-100 print:bg-transparent print:border-none'
                                  }`}
                                >
                                  {bSum.balance >= 0 ? '+' : ''}৳ {bSum.balance.toFixed(2)}{' '}
                                  {bSum.balance >= 0 ? '(Refund)' : '(Due)'}
                                </span>
                              )}

                              {!isSettled && (bSum.duePaidAmount || 0) > 0 && (
                                <span className="text-[10px] font-mono font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded print:hidden">
                                  Paid ৳{(bSum.duePaidAmount || 0).toFixed(0)}
                                </span>
                              )}
                              {!isSettled && (bSum.surplusRefundedAmount || 0) > 0 && (
                                <span className="text-[10px] font-mono font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded print:hidden">
                                  Refunded ৳{(bSum.surplusRefundedAmount || 0).toFixed(0)}
                                </span>
                              )}

                              {isManager && onMarkBoarderBalancePaid && Math.abs(bSum.balance) >= 0.01 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSettlingBoarder(bSum);
                                  }}
                                  className={`print:hidden text-[10px] font-bold px-2 py-1 rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                                    bSum.balance < 0
                                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                                      : 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600'
                                  }`}
                                  title={
                                    bSum.balance < 0
                                      ? 'Mark this boarder due as paid'
                                      : 'Mark this boarder surplus as paid/refunded'
                                  }
                                >
                                  {bSum.balance < 0 ? 'Mark Paid' : 'Pay Surplus'}
                                </button>
                              )}

                              {isManager && onUndoBoarderSettlement && hasSettlement && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onUndoBoarderSettlement(bSum.boarderId);
                                  }}
                                  className="print:hidden inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-1 rounded-md bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 cursor-pointer transition-colors"
                                  title="Undo payment settlement and restore balance"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Undo</span>
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                    </tr>
                    
                    {/* EXPANDED DETAILED CALCULATION STEP BREAKDOWN */}
                    {isExpanded && (() => {
                      const bExtraList = (report.extraBills || []).filter(eb => eb.boarderId === bSum.boarderId);
                      return (
                      <tr className="bg-slate-50/50 print:bg-white">
                        <td colSpan={totalTableCols} className="p-4 border-t border-b border-slate-100 print:border-slate-300">
                          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3 print:border-slate-300 print:shadow-none">
                            <div className="flex items-center gap-1.5 text-slate-800 font-bold border-b border-slate-100 pb-2 text-[11px] print:text-black">
                              <Calculator className="w-4 h-4 text-blue-600 print:hidden" />
                              <span>Formula & Step-by-Step Audit for {bSum.boarderName}{(bDetails?.roomNo || bSum.roomNo) ? ` (${bDetails?.roomNo || bSum.roomNo})` : ''}</span>
                            </div>
                            
                            <div className={`grid grid-cols-1 sm:grid-cols-2 ${
                              hasSpecialFeast && hasExtraBills
                                ? 'lg:grid-cols-3 xl:grid-cols-6'
                                : hasSpecialFeast || hasExtraBills
                                  ? 'lg:grid-cols-5'
                                  : 'lg:grid-cols-4'
                            } gap-3`}>
                              
                              {/* Step 1 */}
                              <div className="space-y-1 bg-slate-50 p-2.5 rounded-lg border border-slate-100 print:bg-white print:border-slate-300">
                                <div className="text-[9px] uppercase font-bold text-slate-400 print:text-gray-600">Step 1: Meals Expense (A)</div>
                                <div className="font-bold text-slate-800 text-[11px] print:text-black">৳ {bSum.mealCost.toFixed(2)}</div>
                                <div className="text-[10px] text-slate-500 leading-normal">
                                  <span>Meals ({bSum.totalMeals}) * Meal Rate (৳{report.mealRate.toFixed(4)})</span>
                                </div>
                              </div>

                              {/* Step 2 */}
                              <div className="space-y-1 bg-slate-50 p-2.5 rounded-lg border border-slate-100 print:bg-white print:border-slate-300">
                                <div className="text-[9px] uppercase font-bold text-slate-400 print:text-gray-600">Step 2: Shared Bills (B)</div>
                                <div className="font-bold text-slate-800 text-[11px] print:text-black">৳ {bSum.fixedCostShare.toFixed(2)}</div>
                                <div className="text-[10px] text-slate-500 leading-normal">
                                  <span>Bills (৳{report.totalFixedCost.toFixed(2)}) / {boarders.filter(b => b.isActive).length} Members</span>
                                </div>
                              </div>

                              {/* Step 3: Special Feast (C) */}
                              {hasSpecialFeast && (
                                <div className="space-y-1 bg-purple-50/70 p-2.5 rounded-lg border border-purple-200 print:bg-white print:border-slate-300">
                                  <div className="text-[9px] uppercase font-bold text-purple-700 flex items-center gap-1 print:text-gray-600">
                                    <Sparkles className="w-3 h-3 text-purple-600 print:hidden" />
                                    <span>Step 3: Special Feast (C)</span>
                                  </div>
                                  <div className="font-bold text-purple-950 text-[11px] print:text-black">
                                    ৳ {(bSum.specialMealCost || 0).toFixed(2)}
                                  </div>
                                  <div className="text-[10px] text-purple-800 leading-normal">
                                    <span>Distributed only among feast diners</span>
                                  </div>
                                </div>
                              )}

                              {/* Extra Bills / Fines Step */}
                              {hasExtraBills && (
                                <div className="space-y-1 bg-rose-50/70 p-2.5 rounded-lg border border-rose-200 print:bg-white print:border-slate-300">
                                  <div className="text-[9px] uppercase font-bold text-rose-700 flex items-center gap-1 print:text-gray-600">
                                    <AlertTriangle className="w-3 h-3 text-rose-600 print:hidden" />
                                    <span>Step {hasSpecialFeast ? '4' : '3'}: Extra / Fines ({hasSpecialFeast ? 'D' : 'C'})</span>
                                  </div>
                                  <div className="font-bold text-rose-950 text-[11px] print:text-black">
                                    ৳ {(bSum.extraBillCost || 0).toFixed(2)}
                                  </div>
                                  <div className="text-[10px] text-rose-800 leading-normal">
                                    <span>
                                      {bExtraList.length > 0
                                        ? bExtraList.map(eb => `${eb.title} (৳${eb.amount})`).join(', ')
                                        : 'No individual fines/charges'}
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* Total Charged */}
                              <div className="space-y-1 bg-slate-50 p-2.5 rounded-lg border border-slate-100 print:bg-white print:border-slate-300">
                                <div className="text-[9px] uppercase font-bold text-slate-400 print:text-gray-600">
                                  Step {3 + (hasSpecialFeast ? 1 : 0) + (hasExtraBills ? 1 : 0)}: Total Charged
                                </div>
                                <div className="font-bold text-slate-800 text-[11px] print:text-black">৳ {bSum.totalCost.toFixed(2)}</div>
                                <div className="text-[10px] text-slate-500 leading-normal">
                                  <span>
                                    Meals (৳{bSum.mealCost.toFixed(2)}) + Bills (৳{bSum.fixedCostShare.toFixed(2)})
                                    {hasSpecialFeast ? ` + Feast (৳${(bSum.specialMealCost || 0).toFixed(2)})` : ''}
                                    {hasExtraBills ? ` + Extra (৳${(bSum.extraBillCost || 0).toFixed(2)})` : ''}
                                  </span>
                                </div>
                              </div>

                              {/* Net Balance */}
                              <div className="space-y-1 bg-slate-50 p-2.5 rounded-lg border border-slate-100 print:bg-white print:border-slate-300">
                                <div className="text-[9px] uppercase font-bold text-slate-400 print:text-gray-600">
                                  Step {4 + (hasSpecialFeast ? 1 : 0) + (hasExtraBills ? 1 : 0)}: Net Balance
                                </div>
                                <div className={`font-bold text-[11px] ${bSum.balance >= 0 ? 'text-blue-700 print:text-black' : 'text-rose-700 print:text-black'}`}>
                                  ৳ {bSum.balance.toFixed(2)}
                                </div>
                                <div className="text-[10px] text-slate-500 leading-normal">
                                  <span>Deposit (৳{bSum.totalDeposit.toFixed(2)}) - Charged (৳{bSum.totalCost.toFixed(2)})</span>
                                </div>
                              </div>

                            </div>

                            <div className="text-[9px] text-slate-400 bg-slate-50/50 p-2 rounded border border-dashed border-slate-200 mt-1 print:bg-white print:border-slate-300">
                              <span className="font-bold text-slate-500 print:text-black block mb-0.5">Fixed Bills Shared Calculation:</span>
                              Cooker (৳{miscCosts.cookerBill}) + Utilities (৳{miscCosts.utilityBill}) + Gas (৳{miscCosts.gasBill}) + WiFi (৳{miscCosts.wifiBill}) + House Rent (৳{miscCosts.houseRent}) + Other (৳{miscCosts.otherCosts})
                              {miscCosts.customBills && miscCosts.customBills.length > 0 && (
                                <> + {miscCosts.customBills.map(b => `${b.name} (৳${b.amount})`).join(' + ')}</>
                              )} = <strong>৳{report.totalFixedCost.toFixed(2)}</strong> shared by {boarders.filter(b => b.isActive).length} active members.
                            </div>
                          </div>
                        </td>
                      </tr>
                      );
                    })()}
                  </React.Fragment>
                );
              })}
              
              {/* Grand Total Row */}
              <tr className="border-t-2 border-gray-300 font-bold bg-gray-50/80 print:bg-transparent text-[11px]">
                <td className="p-3 text-gray-900">GRAND TOTALS</td>
                <td className="p-3 text-center text-gray-900">{report.totalMeals}</td>
                <td className="p-3 text-right text-gray-800">৳ {report.totalBazaarCost.toLocaleString('en-IN')}</td>
                <td className="p-3 text-right text-gray-800">
                  ৳ {(report.totalFixedCost).toLocaleString('en-IN')}
                </td>
                {hasSpecialFeast && (
                  <td className="p-3 text-right text-purple-800 font-mono font-bold">
                    ৳ {(report.totalSpecialMealCost || 0).toLocaleString('en-IN')}
                  </td>
                )}
                {hasExtraBills && (
                  <td className="p-3 text-right text-rose-800 font-mono font-bold">
                    ৳ {(report.totalExtraBills || 0).toLocaleString('en-IN')}
                  </td>
                )}
                <td className="p-3 text-right text-slate-900">
                  ৳ {grandTotalCharged.toLocaleString('en-IN')}
                </td>
                <td className="p-3 text-right text-blue-800">৳ {report.totalDeposits.toLocaleString('en-IN')}</td>
                <td className="p-3 text-right">
                  <span className={`font-bold px-2 py-1 rounded ${
                    report.totalDeposits - grandTotalCharged >= 0
                      ? 'text-blue-800 bg-blue-50/60'
                      : 'text-rose-800 bg-rose-50/60'
                  }`}>
                    ৳ {(report.totalDeposits - grandTotalCharged).toFixed(2)}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Info footer for table transparency */}
        <div className="border-t border-gray-100 pt-4 mt-4 text-[10px] text-gray-400 space-y-1 print:hidden">
          <p><strong>Formula Guide:</strong></p>
          <ul className="list-disc pl-4 space-y-0.5">
            <li>Meal Rate = Total Regular Bazaar (৳{report.totalBazaarCost}) / Total Active Meals ({report.totalMeals}) = <strong>৳{report.mealRate.toFixed(4)}/meal</strong></li>
            <li>Fixed Bills Share = Total bills (৳{report.totalFixedCost}) / Active boarders ({boarders.filter(b => b.isActive).length}) = <strong>৳{report.boardersReport[0]?.fixedCostShare || 0} per member</strong></li>
            {hasSpecialFeast && (
              <li className="text-purple-700 font-medium">
                Special Feasts = ৳{(report.totalSpecialMealCost || 0).toLocaleString('en-IN')} distributed only among participating boarders (completely excluded from regular daily meal rate).
              </li>
            )}
            {hasExtraBills && (
              <li className="text-rose-700 font-medium">
                Individual Extra Bills / Fines = ৳{(report.totalExtraBills || 0).toLocaleString('en-IN')} added strictly to the assigned boarders' accounts (excluded from shared meal rate & common bills).
              </li>
            )}
            <li>Net balance = Total Deposits - Total Charged (Meals Cost + Fixed Bills Share{hasSpecialFeast ? ' + Special Feast Share' : ''}{hasExtraBills ? ' + Extra Bills / Fines' : ''}). Positive is receivable back, negative is due to pay.</li>
          </ul>
        </div>
      </div>

      {/* --- SECTION 2: PRINTABLE MEMBERS CASH MEMOS / BILL SLIPS --- */}
      <div className="space-y-6">
        
        <div className="border-b border-slate-200 pb-3 print:hidden">
          <h3 className="text-base font-bold text-slate-900 uppercase tracking-tight flex items-center gap-1.5">
            <FileText className="w-5 h-5 text-blue-600" />
            Individual Invoice Slips
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Individual invoice summaries that can be printed, sliced, and distributed to each boarder.</p>
        </div>

        {/* Grid layout of individual vouchers */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 print:grid-cols-2 print:gap-4 print:space-y-0">
          
          {report.boardersReport.map((bSum) => {
            const bDetails = boarders.find(b => b.id === bSum.boarderId);
            const isMemberActive = bDetails ? bDetails.isActive : true;

            return (
              <div 
                key={bSum.boarderId} 
                className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between print:border-slate-400 print:shadow-none print:rounded-none print:p-4 print:break-inside-avoid print:h-[290px]"
              >
                {/* Slips Top header */}
                <div>
                  <div className="flex justify-between items-start border-b border-dashed border-slate-200 pb-2.5 mb-3.5">
                    <div>
                      <h4 className="font-mono font-bold text-[10px] uppercase tracking-wide text-slate-400">Invoice Voucher</h4>
                      <h3 className="font-bold text-xs text-slate-900 mt-0.5">{settings.messName}</h3>
                    </div>
                    <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded font-mono uppercase">
                      {report.month}
                    </span>
                  </div>

                  {/* Bill Details Info */}
                  <div className="text-[11px] space-y-1 text-gray-600">
                    <p className="flex justify-between">
                      <span className="text-gray-400">Boarder Name:</span>
                      <strong className="text-gray-950 font-bold">{bSum.boarderName}</strong>
                    </p>
                    <p className="flex justify-between">
                      <span className="text-gray-400">Phone:</span>
                      <span className="font-mono">{bDetails?.phone || 'N/A'}</span>
                    </p>
                    <p className="flex justify-between border-t border-gray-100 pt-1.5 mt-1.5">
                      <span>Meals Eaten:</span>
                      <strong className="text-gray-800">{bSum.totalMeals} meals (Rate ৳{report.mealRate.toFixed(2)})</strong>
                    </p>
                    
                    <p className="flex justify-between">
                      <span>Meal Expenses:</span>
                      <span className="font-mono font-bold text-gray-700">৳{bSum.mealCost.toFixed(2)}</span>
                    </p>
                    <p className="flex justify-between">
                      <span>Shared Common Bills:</span>
                      <span className="font-mono font-bold text-gray-700">৳{bSum.fixedCostShare.toFixed(2)}</span>
                    </p>
                    {(bSum.specialMealCost || 0) > 0 && (
                      <p className="flex justify-between text-purple-700">
                        <span>Special Feast Share:</span>
                        <span className="font-mono font-bold">৳{(bSum.specialMealCost || 0).toFixed(2)}</span>
                      </p>
                    )}
                    {(bSum.extraBillCost || 0) > 0 && (
                      <p className="flex justify-between text-rose-700">
                        <span>Extra Bills / Fines:</span>
                        <span className="font-mono font-bold">৳{(bSum.extraBillCost || 0).toFixed(2)}</span>
                      </p>
                    )}
                    
                    <div className="border-t border-dashed border-gray-200 pt-1.5 mt-1.5 text-xs">
                      <p className="flex justify-between text-gray-900 font-bold">
                        <span>Total Due Charged:</span>
                        <span className="font-mono">৳{bSum.totalCost.toFixed(2)}</span>
                      </p>
                      <p className="flex justify-between text-blue-700 font-bold mt-0.5">
                        <span>Total Deposited:</span>
                        <span className="font-mono">৳{bSum.totalDeposit.toFixed(2)}</span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Voucher Bottom Balance indicator and Signature line */}
                <div className="mt-4 border-t border-slate-100 pt-3 flex flex-col gap-2 print:mt-2.5">
                  {(() => {
                    const hasSettlement =
                      (bSum.duePaidAmount || 0) > 0 || (bSum.surplusRefundedAmount || 0) > 0;
                    const isSettled =
                      Math.abs(bSum.balance) < 0.01 &&
                      (bSum.settlementStatus === 'due_settled' ||
                        bSum.settlementStatus === 'surplus_settled' ||
                        bSum.settlementStatus === 'settled');

                    return (
                      <>
                        <div
                          className={`p-2 rounded flex justify-between items-center text-xs font-bold ${
                            isSettled
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 print:bg-transparent print:border-emerald-300'
                              : bSum.balance >= 0
                                ? 'bg-blue-50 text-blue-800 border border-blue-100 print:bg-transparent print:border-blue-300'
                                : 'bg-rose-50 text-rose-800 border border-rose-100 print:bg-transparent print:border-rose-300'
                          }`}
                        >
                          <span>{isSettled ? 'Status:' : 'Net Closing:'}</span>
                          <span className="font-mono uppercase font-bold text-sm">
                            {isSettled
                              ? bSum.settlementStatus === 'due_settled'
                                ? `DUE PAID: ৳${(bSum.duePaidAmount || 0).toFixed(2)}`
                                : bSum.settlementStatus === 'surplus_settled'
                                  ? `SURPLUS PAID: ৳${(bSum.surplusRefundedAmount || 0).toFixed(2)}`
                                  : 'SETTLED: ৳0.00'
                              : `${bSum.balance >= 0 ? 'Surplus: ৳' : 'Due: ৳'}${Math.abs(bSum.balance).toFixed(2)}`}
                          </span>
                        </div>

                        {isManager && (onMarkBoarderBalancePaid || onUndoBoarderSettlement) && (
                          <div className="flex items-center justify-end gap-1.5 print:hidden">
                            {onMarkBoarderBalancePaid && Math.abs(bSum.balance) >= 0.01 && (
                              <button
                                type="button"
                                onClick={() => setSettlingBoarder(bSum)}
                                className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold text-white cursor-pointer transition-colors ${
                                  bSum.balance < 0
                                    ? 'bg-emerald-600 hover:bg-emerald-700'
                                    : 'bg-blue-600 hover:bg-blue-700'
                                }`}
                              >
                                {bSum.balance < 0 ? 'Mark Due Paid' : 'Mark Surplus Paid'}
                              </button>
                            )}
                            {onUndoBoarderSettlement && hasSettlement && (
                              <button
                                type="button"
                                onClick={() => onUndoBoarderSettlement(bSum.boarderId)}
                                className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition-colors"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Undo Paid</span>
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {/* Signatures placeholders only on printed version to preserve space */}
                  <div className="hidden print:flex justify-between text-[8px] text-gray-400 font-bold mt-4">
                    <span className="border-t border-gray-300 pt-0.5 w-16 text-center">Boarder</span>
                    <span className="border-t border-gray-300 pt-0.5 w-16 text-center">Manager</span>
                  </div>
                </div>

              </div>
            );
          })}

        </div>

      </div>

      {/* 5. Monthly Closure & Manager Handover Archive History */}
      {settings.closureHistory && settings.closureHistory.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3.5 print:hidden">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <History className="w-4 h-4 text-blue-600" />
                <span>Monthly Closure & Manager Handover History</span>
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Archived records of finalized months, outgoing managers, and cash transitions.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {settings.closureHistory.length} Month{settings.closureHistory.length > 1 ? 's' : ''} Archived
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {settings.closureHistory.map((record) => {
              const isCurrentViewed = record.month === report.month;
              return (
                <div 
                  key={record.id} 
                  className={`p-3.5 rounded-xl border transition-all ${
                    isCurrentViewed 
                      ? 'border-blue-400 bg-blue-50/40 shadow-xs' 
                      : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <CalendarCheck className="w-3.5 h-3.5 text-blue-600" />
                      {formatReadableMonth(record.month)}
                    </span>
                    <span className="text-[9.5px] font-mono text-slate-400">
                      {new Date(record.closedAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="mt-2 text-[11px] space-y-1 text-slate-600">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Outgoing Manager:</span>
                      <strong className="text-slate-800">{record.outgoingManagerName}</strong>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Incoming Manager:</span>
                      <strong className="text-emerald-700">{record.incomingManagerName}</strong>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Final Meal Rate:</span>
                      <strong className="text-blue-700 font-mono">৳ {record.mealRate.toFixed(4)}</strong>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Cash Handed Over:</span>
                      <strong className="text-slate-900 font-mono">৳ {record.cashHandoverAmount.toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="flex justify-between items-center pt-0.5 border-t border-slate-200/60">
                      <span className="text-slate-500">Settlement:</span>
                      <span className="font-semibold text-[10px] text-slate-700">
                        {record.balanceSettlementType === 'carried_forward' ? 'Carried to next month' : 'Cash Settled'}
                      </span>
                    </div>
                  </div>

                  {record.handoverNotes && (
                    <p className="mt-2 text-[10px] text-slate-500 bg-white p-2 rounded-lg border border-slate-200 italic">
                      "{record.handoverNotes}"
                    </p>
                  )}

                  {onSelectMonth && !isCurrentViewed && (
                    <button
                      type="button"
                      onClick={() => onSelectMonth(record.month)}
                      className="mt-2.5 w-full text-center py-1 rounded-lg text-[10.5px] font-bold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 transition-colors cursor-pointer"
                    >
                      View {formatReadableMonth(record.month)} Audit Sheet
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Printable PDF Report Modal - Manager Only */}
      {isManager && (
        <PrintablePdfReportModal
          isOpen={showPdfModal}
          onClose={() => setShowPdfModal(false)}
          report={report}
          boarders={boarders}
          deposits={deposits}
          mealLogs={mealLogs}
          bazaarCosts={bazaarCosts}
          miscCosts={miscCosts}
          settings={settings}
        />
      )}

      {/* Boarder Daily Meal Sheet PDF Modal - Manager Only */}
      {isManager && (
        <BoarderMealSheetModal
          isOpen={showMealSheetModal}
          onClose={() => setShowMealSheetModal(false)}
          boarders={boarders}
          mealLogs={mealLogs}
          settings={settings}
          report={report}
        />
      )}

      {/* All Boarders Deposit Statement PDF Modal - Manager Only */}
      {isManager && (
        <DepositStatementModal
          isOpen={showDepositStatementModal}
          onClose={() => setShowDepositStatementModal(false)}
          boarders={boarders}
          deposits={deposits}
          settings={settings}
          report={report}
        />
      )}

      {/* Boarder Due / Surplus Mark as Paid Modal - Manager Only */}
      {isManager && onMarkBoarderBalancePaid && (
        <BoarderSettlementModal
          isOpen={Boolean(settlingBoarder)}
          onClose={() => setSettlingBoarder(null)}
          boarderSummary={settlingBoarder}
          roomNo={boarders.find(b => b.id === settlingBoarder?.boarderId)?.roomNo}
          settings={settings}
          onConfirm={(payload) => {
            onMarkBoarderBalancePaid(payload);
            setSettlingBoarder(null);
          }}
        />
      )}

    </div>
  );
}
