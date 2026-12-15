import React, { useState } from 'react';
import { X, PlusCircle, CheckSquare, Square, Sparkles } from 'lucide-react';

const DEFAULT_DEVICE_TYPES = [
  'Label Printer',
  'Thermal POS Printer',
  'Barcode Scanner',
  'Laptop / PC',
  'Mobile / PDA',
  'Weighing Scale',
];

export default function NewJobModal({
  isOpen,
  onClose,
  accessoriesMaster,
  onSubmitJob,
  defaultStaffName,
  suggestions = { models: [], customers: [], deviceTypes: [], staffNames: [] },
}) {
  const [submittedBy, setSubmittedBy] = useState(defaultStaffName || '');
  const [customerName, setCustomerName] = useState('');
  const [deviceType, setDeviceType] = useState('Label Printer');
  const [brandModel, setBrandModel] = useState('');
  const [serialNo, setSerialNo] = useState('');
  const [reportedIssue, setReportedIssue] = useState('');
  const [companyNotes, setCompanyNotes] = useState('');
  const [selectedAccessories, setSelectedAccessories] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const allDeviceTypes = Array.from(new Set([...DEFAULT_DEVICE_TYPES, ...(suggestions.deviceTypes || [])]));

  const toggleAccessory = (name) => {
    setSelectedAccessories((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!submittedBy.trim() || !customerName.trim() || !deviceType.trim() || !brandModel.trim() || !serialNo.trim() || !reportedIssue.trim()) {
      return;
    }

    setSubmitting(true);
    localStorage.setItem('repairnote_staff_name', submittedBy.trim());

    const accessoriesPayload = selectedAccessories.map((name) => ({
      name,
      sent: true,
      tech_received: false,
      company_returned: false,
    }));

    await onSubmitJob({
      submitted_by: submittedBy.trim(),
      customer_name: customerName.trim(),
      device_type: deviceType.trim(),
      brand_model: brandModel.trim(),
      serial_no: serialNo.trim(),
      reported_issue: reportedIssue.trim(),
      company_notes: companyNotes.trim(),
      accessories: accessoriesPayload,
    });

    setSubmitting(false);
    setCustomerName('');
    setBrandModel('');
    setSerialNo('');
    setReportedIssue('');
    setCompanyNotes('');
    setSelectedAccessories([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden my-auto border border-slate-200">
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <PlusCircle className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-lg font-bold leading-tight">Send Device to Technician</h2>
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-sky-400" />
                Smart auto-suggest enabled for models, customers & categories
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Native Datalists for Zero-Latency Auto-Suggest */}
        <datalist id="rn-staff-list">
          {(suggestions.staffNames || []).map((name, i) => (
            <option key={i} value={name} />
          ))}
        </datalist>
        <datalist id="rn-customer-list">
          {(suggestions.customers || []).map((cust, i) => (
            <option key={i} value={cust} />
          ))}
        </datalist>
        <datalist id="rn-devicetype-list">
          {allDeviceTypes.map((dt, i) => (
            <option key={i} value={dt} />
          ))}
        </datalist>
        <datalist id="rn-model-list">
          {(suggestions.models || []).map((m, i) => (
            <option key={i} value={m} />
          ))}
        </datalist>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Your Name (Company Staff) *
              </label>
              <input
                type="text"
                list="rn-staff-list"
                required
                placeholder="Type or select staff name..."
                value={submittedBy}
                onChange={(e) => setSubmittedBy(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Customer Name *
              </label>
              <input
                type="text"
                list="rn-customer-list"
                required
                placeholder="Type or pick customer..."
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Device Category *
              </label>
              <input
                type="text"
                list="rn-devicetype-list"
                required
                placeholder="Select or type category..."
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-sky-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Brand & Model *
              </label>
              <input
                type="text"
                list="rn-model-list"
                required
                placeholder="e.g. TSC TE200"
                value={brandModel}
                onChange={(e) => setBrandModel(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-sky-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Serial Number *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. SN98237412"
                value={serialNo}
                onChange={(e) => setSerialNo(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-sky-500 outline-none text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              Identified Issue / Fault *
            </label>
            <textarea
              required
              rows={2}
              placeholder="Describe the problem found by our team (e.g. Printhead missing dots, power board not turning on)..."
              value={reportedIssue}
              onChange={(e) => setReportedIssue(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-sky-500 outline-none text-sm"
            />
          </div>

          {/* Master Accessories Checklist */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Items / Accessories Included With Device (Select all sent)
            </label>
            {accessoriesMaster.length === 0 ? (
              <p className="text-xs text-slate-500">No items in Master List yet. Add items in the "Master Items" tab.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {accessoriesMaster.filter((a) => a.is_active).map((acc) => {
                  const checked = selectedAccessories.includes(acc.name);
                  return (
                    <button
                      type="button"
                      key={acc.id}
                      onClick={() => toggleAccessory(acc.name)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left text-xs font-medium transition ${
                        checked
                          ? 'bg-sky-50 border-sky-500 text-sky-900 shadow-sm'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-sky-600 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className="truncate">{acc.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              Additional Company Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Urgent customer, call before replacing mainboard"
              value={companyNotes}
              onChange={(e) => setCompanyNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-sky-500 outline-none text-sm"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl text-sm font-bold bg-sky-600 hover:bg-sky-700 text-white shadow-md disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Create Repair Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
