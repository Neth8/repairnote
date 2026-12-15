import React, { useState, useEffect } from 'react';
import {
  X, CheckCircle2, PackageCheck, Calendar, DollarSign,
  AlertTriangle, History, FileDown, CheckSquare, Square, Wrench, ShieldAlert
} from 'lucide-react';
import StatusBadge from './StatusBadge';
import { generateJobInvoicePDF } from '../utils/pdfGenerator';

export default function JobDetailModal({
  job,
  history,
  loadingHistory,
  onClose,
  onUpdateJob,
  roleMode, // 'company' or 'technician'
  defaultStaffName
}) {
  if (!job) return null;

  const [actorName, setActorName] = useState(
    roleMode === 'technician' ? 'Technician' : (defaultStaffName || '')
  );

  // Tech Receive checklist state
  const [techCheckedItems, setTechCheckedItems] = useState({});
  const [initialEstDate, setInitialEstDate] = useState(job.estimated_return_date || '');

  // Edit Estimated Date state
  const [editingDate, setEditingDate] = useState(false);
  const [newEstDate, setNewEstDate] = useState(job.estimated_return_date || '');
  const [dateChangeNote, setDateChangeNote] = useState('');

  // Tech Repair Done state
  const [repairCost, setRepairCost] = useState(job.repair_cost || '');
  const [techDoneNote, setTechDoneNote] = useState(job.tech_notes || '');

  // Company Return Verification state
  const [companyReturnItems, setCompanyReturnItems] = useState({});
  const [companyReturnNote, setCompanyReturnNote] = useState('');

  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const acc = Array.isArray(job.accessories) ? job.accessories : [];
    const tMap = {};
    const cMap = {};
    acc.forEach((item, idx) => {
      tMap[idx] = Boolean(item.tech_received);
      cMap[idx] = Boolean(item.company_returned);
    });
    setTechCheckedItems(tMap);
    setCompanyReturnItems(cMap);
    setNewEstDate(job.estimated_return_date || '');
    setInitialEstDate(job.estimated_return_date || '');
    setRepairCost(job.repair_cost || '');
    setTechDoneNote(job.tech_notes || '');
  }, [job]);

  const accessories = Array.isArray(job.accessories) ? job.accessories : [];

  const getActor = () => {
    if (roleMode === 'technician') return 'Technician';
    const name = actorName.trim() || 'Company Staff';
    localStorage.setItem('repairnote_staff_name', name);
    return `${name} (Company)`;
  };

  // Action 1: Technician Accepts Job
  const handleTechAccept = async () => {
    setBusy(true);
    await onUpdateJob(
      job.id,
      { status: 'accepted' },
      { actor: 'Technician', action: 'Accepted Repair Job', note: 'Job accepted by technician.' }
    );
    setBusy(false);
  };

  // Action 2: Technician Marks Received + Verifies Accessories + Optional Rough Date
  const handleTechReceive = async (e) => {
    e.preventDefault();
    setBusy(true);
    const updatedAcc = accessories.map((item, idx) => ({
      ...item,
      tech_received: Boolean(techCheckedItems[idx]),
    }));

    const missingByTech = updatedAcc.filter((a) => a.sent && !a.tech_received).map((a) => a.name);
    const noteParts = [];
    if (initialEstDate) noteParts.push(`Est. return date set to ${initialEstDate}.`);
    if (missingByTech.length > 0) {
      noteParts.push(`WARNING: Tech did NOT receive: ${missingByTech.join(', ')}`);
    } else if (updatedAcc.length > 0) {
      noteParts.push('All included accessories verified received.');
    }

    await onUpdateJob(
      job.id,
      {
        status: 'received_by_tech',
        accessories: updatedAcc,
        estimated_return_date: initialEstDate || null,
      },
      {
        actor: 'Technician',
        action: 'Device Received by Technician',
        note: noteParts.join(' ') || 'Device handed over to technician.',
      }
    );
    setBusy(false);
  };

  // Action 3: Technician Updates Estimated Return Date (Mandatory Note!)
  const handleUpdateEstDate = async (e) => {
    e.preventDefault();
    if (!newEstDate || !dateChangeNote.trim()) return;
    setBusy(true);

    await onUpdateJob(
      job.id,
      { estimated_return_date: newEstDate },
      {
        actor: 'Technician',
        action: `Updated Est. Return Date (${job.estimated_return_date || 'None'} → ${newEstDate})`,
        note: dateChangeNote.trim(),
      }
    );
    setEditingDate(false);
    setDateChangeNote('');
    setBusy(false);
  };

  // Action 4: Technician Completes Repair with Cost & Note
  const handleTechComplete = async (e) => {
    e.preventDefault();
    setBusy(true);
    const costNum = parseFloat(repairCost) || 0;

    await onUpdateJob(
      job.id,
      {
        status: 'repair_done',
        repair_cost: costNum,
        tech_notes: techDoneNote.trim(),
      },
      {
        actor: 'Technician',
        action: `Marked Repair Done (Cost: LKR ${costNum.toLocaleString()})`,
        note: techDoneNote.trim() || 'Repair completed.',
      }
    );
    setBusy(false);
  };

  // Action 5: Company Receives Repaired Device Back & Verifies Accessories
  const handleCompanyVerifyReturn = async (e) => {
    e.preventDefault();
    setBusy(true);

    const updatedAcc = accessories.map((item, idx) => ({
      ...item,
      company_returned: Boolean(companyReturnItems[idx]),
    }));

    const missingOnReturn = updatedAcc.filter((a) => a.sent && !a.company_returned).map((a) => a.name);
    const hasMissing = missingOnReturn.length > 0;

    const alertText = hasMissing
      ? `RED ALERT - Missing returned items: ${missingOnReturn.join(', ')}. ${companyReturnNote.trim()}`
      : `All sent accessories verified returned. ${companyReturnNote.trim()}`;

    await onUpdateJob(
      job.id,
      {
        status: 'returned_closed',
        accessories: updatedAcc,
        has_missing_return_items: hasMissing,
      },
      {
        actor: getActor(),
        action: hasMissing ? 'Received Back WITH MISSING ITEMS' : 'Received Back & Verified Complete',
        note: alertText.trim(),
      }
    );
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden my-auto border border-slate-200 flex flex-col max-h-[92vh]">
        {/* Top Header */}
        <div className={`px-6 py-4 flex items-center justify-between text-white ${job.has_missing_return_items ? 'bg-red-700' : 'bg-slate-900'}`}>
          <div>
            <div className="flex items-center gap-3">
              <span className="text-xl font-black tracking-tight text-sky-400">#{job.job_code}</span>
              <h2 className="text-lg font-bold truncate">{job.brand_model}</h2>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Customer: <strong className="text-white">{job.customer_name}</strong> • SN: <span className="font-mono">{job.serial_no}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => generateJobInvoicePDF(job)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition"
              title="Download Customer PDF Invoice"
            >
              <FileDown className="w-4 h-4" />
              <span className="hidden sm:inline">PDF Invoice</span>
            </button>
            <button onClick={onClose} className="text-slate-300 hover:text-white p-1.5 rounded-lg">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6">
          {/* Status & Key Metrics Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <StatusBadge status={job.status} hasMissing={job.has_missing_return_items} />
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-slate-500 block">Est. Return Date</span>
                <span className="font-bold text-slate-900 text-sm">
                  {job.estimated_return_date || 'Not set yet'}
                </span>
              </div>
              <div className="border-l border-slate-200 pl-4">
                <span className="text-slate-500 block">Repair Cost</span>
                <span className="font-bold text-emerald-700 text-sm">
                  LKR {Number(job.repair_cost || 0).toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Red Alert Banner if items missing */}
          {job.has_missing_return_items && (
            <div className="bg-red-50 border-2 border-red-500 rounded-xl p-4 flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-red-900">Missing Accessories Alert!</h4>
                <p className="text-xs text-red-700 mt-0.5">
                  One or more items sent with this device were NOT checked off when returned from the technician:
                </p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {accessories.filter((a) => a.sent && !a.company_returned).map((a, i) => (
                    <span key={i} className="px-2.5 py-0.5 rounded-md bg-red-600 text-white text-xs font-bold">
                      Missing: {a.name}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Device & Issue Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Device & Fault</h3>
              <p><span className="text-slate-500">Category:</span> <strong>{job.device_type}</strong></p>
              <p><span className="text-slate-500">Logged By:</span> <strong>{job.submitted_by}</strong> on {new Date(job.created_at).toLocaleDateString()}</p>
              <div>
                <span className="text-slate-500 block text-xs">Reported Issue:</span>
                <p className="font-medium text-slate-800 bg-amber-50/70 p-2.5 rounded-lg border border-amber-100 mt-1">
                  {job.reported_issue}
                </p>
              </div>
              {job.company_notes && (
                <p className="text-xs text-slate-600"><span className="font-semibold">Company Note:</span> {job.company_notes}</p>
              )}
            </div>

            {/* Accessories Status Table */}
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Accessories Sent With Device ({accessories.length})
              </h3>
              {accessories.length === 0 ? (
                <p className="text-xs text-slate-500 italic">Only the main device was sent (no extra accessories).</p>
              ) : (
                <div className="space-y-2">
                  {accessories.map((acc, idx) => {
                    const missingReturn = job.status === 'returned_closed' && acc.sent && !acc.company_returned;
                    return (
                      <div
                        key={idx}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs border ${
                          missingReturn
                            ? 'bg-red-50 border-red-400 text-red-900 font-bold'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <span>{acc.name}</span>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded ${acc.tech_received ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-200 text-slate-600'}`}>
                            {acc.tech_received ? 'Tech Checked' : 'Tech Pending'}
                          </span>
                          {job.status === 'returned_closed' && (
                            <span className={`px-2 py-0.5 rounded ${acc.company_returned ? 'bg-emerald-100 text-emerald-800' : 'bg-red-600 text-white'}`}>
                              {acc.company_returned ? 'Returned' : 'MISSING'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* ===================================================================== */}
          {/* WORKFLOW ACTION PANELS                                                */}
          {/* ===================================================================== */}

          {/* 1. Pending -> Tech Accept */}
          {job.status === 'pending' && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-amber-900">Step 1: Waiting for Technician Acceptance</h4>
                <p className="text-xs text-amber-700">Technician should accept this job before pickup or handover.</p>
              </div>
              <button
                onClick={handleTechAccept}
                disabled={busy}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold shadow-sm shrink-0"
              >
                {busy ? 'Updating...' : 'Accept Job (Technician)'}
              </button>
            </div>
          )}

          {/* 2. Accepted -> Tech Confirms Receipt & Checks Accessories */}
          {job.status === 'accepted' && (
            <form onSubmit={handleTechReceive} className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-4">
              <div>
                <h4 className="text-sm font-bold text-blue-900">Step 2: Technician Handover & Parts Check</h4>
                <p className="text-xs text-blue-700">
                  Tick every accessory you physically received with the device and set a rough return date.
                </p>
              </div>

              {accessories.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {accessories.map((acc, idx) => (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => setTechCheckedItems((p) => ({ ...p, [idx]: !p[idx] }))}
                      className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-left text-xs font-semibold ${
                        techCheckedItems[idx]
                          ? 'bg-white border-blue-500 text-blue-900'
                          : 'bg-blue-100/50 border-blue-200 text-slate-600'
                      }`}
                    >
                      {techCheckedItems[idx] ? (
                        <CheckSquare className="w-4 h-4 text-blue-600" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                      <span>Received: {acc.name}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="max-w-xs">
                <label className="block text-xs font-bold text-blue-900 mb-1">Rough / Estimated Return Date</label>
                <input
                  type="date"
                  value={initialEstDate}
                  onChange={(e) => setInitialEstDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-blue-300 bg-white text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm"
              >
                {busy ? 'Saving...' : 'Confirm Device Received'}
              </button>
            </form>
          )}

          {/* 3. Received by Tech -> Edit Rough Date (Requires Note!) OR Mark Repair Done */}
          {job.status === 'received_by_tech' && (
            <div className="space-y-4">
              {/* Update Rough Date Box */}
              <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-indigo-600" />
                    <span className="text-sm font-bold text-indigo-950">
                      Estimated Return Date: {job.estimated_return_date || 'Not Set'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingDate(!editingDate)}
                    className="text-xs font-bold text-indigo-600 hover:underline"
                  >
                    {editingDate ? 'Cancel Edit' : 'Set / Change Date'}
                  </button>
                </div>

                {editingDate && (
                  <form onSubmit={handleUpdateEstDate} className="mt-3 pt-3 border-t border-indigo-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-indigo-900 mb-1">New Return Date *</label>
                      <input
                        type="date"
                        required
                        value={newEstDate}
                        onChange={(e) => setNewEstDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-indigo-300 bg-white text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-indigo-900 mb-1">Reason / Note (Mandatory) *</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          placeholder="e.g. Waiting for printhead spare part"
                          value={dateChangeNote}
                          onChange={(e) => setDateChangeNote(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-indigo-300 bg-white text-sm"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0"
                        >
                          Update
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>

              {/* Complete Repair Form */}
              <form onSubmit={handleTechComplete} className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-emerald-700" />
                  <h4 className="text-sm font-bold text-emerald-950">Step 3: Complete Repair & Enter Cost</h4>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-emerald-900 mb-1">Repair Cost (LKR) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      placeholder="0.00"
                      value={repairCost}
                      onChange={(e) => setRepairCost(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white text-sm font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-emerald-900 mb-1">Technician Repair Note *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Replaced power IC and calibrated sensor"
                      value={techDoneNote}
                      onChange={(e) => setTechDoneNote(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm"
                >
                  {busy ? 'Saving...' : 'Mark Repair Done'}
                </button>
              </form>
            </div>
          )}

          {/* 4. Repair Done -> Company Receives Back & Verifies Accessories */}
          {job.status === 'repair_done' && (
            <form onSubmit={handleCompanyVerifyReturn} className="bg-slate-100 border-2 border-slate-300 rounded-xl p-4 space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <PackageCheck className="w-5 h-5 text-emerald-600" />
                  Step 4: Company Return Verification
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Verify that all accessories originally sent with this device have been returned. Unchecked items will trigger a <strong>Red Alert</strong>.
                </p>
              </div>

              {accessories.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {accessories.map((acc, idx) => {
                    const isChecked = Boolean(companyReturnItems[idx]);
                    return (
                      <button
                        type="button"
                        key={idx}
                        onClick={() => setCompanyReturnItems((p) => ({ ...p, [idx]: !p[idx] }))}
                        className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-left text-xs font-bold transition ${
                          isChecked
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                            : 'bg-red-50 border-red-400 text-red-800'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                        )}
                        <span>{isChecked ? `Returned: ${acc.name}` : `MISSING: ${acc.name}`}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Checked By (Your Name) *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Neha"
                    value={actorName}
                    onChange={(e) => setActorName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Return Check Note (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Tested working fine"
                    value={companyReturnNote}
                    onChange={(e) => setCompanyReturnNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold shadow-sm"
              >
                {busy ? 'Finalizing...' : 'Confirm Device Received & Close Job'}
              </button>
            </form>
          )}

          {/* ===================================================================== */}
          {/* AUDIT TRAIL / FULL HISTORY TIMELINE (Visible to everyone)             */}
          {/* ===================================================================== */}
          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-3">
              <History className="w-4 h-4" />
              Complete Activity & Date Change History
            </h3>

            {loadingHistory ? (
              <p className="text-xs text-slate-400">Loading history...</p>
            ) : history.length === 0 ? (
              <p className="text-xs text-slate-400">No history logs recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {history.map((h) => {
                  const isAlert = h.action.includes('MISSING') || (h.note && h.note.includes('RED ALERT'));
                  return (
                    <div
                      key={h.id}
                      className={`p-3 rounded-xl border text-xs ${
                        isAlert ? 'bg-red-50 border-red-300' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className={`font-bold ${isAlert ? 'text-red-800' : 'text-slate-900'}`}>
                          {h.action}
                        </span>
                        <span className="text-slate-400 text-[11px]">
                          {new Date(h.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-0.5">By: <strong>{h.actor}</strong></p>
                      {h.note && (
                        <p className={`mt-1 italic ${isAlert ? 'text-red-700 font-semibold' : 'text-slate-600'}`}>
                          "{h.note}"
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
