import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Wrench, Plus, Search, Filter, ChevronLeft, ChevronRight,
  FileText, Package, Lock, FileDown, PlusCircle, Power,
  RefreshCw, Database, Pencil, Trash2, Check, X, RotateCcw, Bell
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import StatusBadge from './components/StatusBadge';
import NewJobModal from './components/NewJobModal';
import JobDetailModal from './components/JobDetailModal';
import PasswordConfirmModal from './components/PasswordConfirmModal';
import { generateJobInvoicePDF, generateSummaryReportPDF } from './utils/pdfGenerator';

const PAGE_SIZE = 12;
const POLL_INTERVAL_MS = 5000;
const WORKSPACE_PIN = import.meta.env.VITE_WORKSPACE_PIN || '2026';

const SEED_MODELS = [
  'TSC TE200',
  'TSC TTP-244 Pro',
  'Gprinter GP-1924T',
  'Gprinter GP-1324D',
  'Gainscha GS-2406T',
  'Zebra ZD220',
  'Xprinter XP-420B',
];

function loadSavedMemory() {
  try {
    const raw = localStorage.getItem('repairnote_memory_v1');
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return {
    models: SEED_MODELS,
    customers: [],
    deviceTypes: [],
    staffNames: [],
  };
}

export default function App() {
  const [unlocked, setUnlocked] = useState(() => localStorage.getItem('repairnote_pin') === WORKSPACE_PIN);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  const [activeTab, setActiveTab] = useState('jobs'); // 'jobs' | 'notifications' | 'reports' | 'master'
  const [roleMode, setRoleMode] = useState(() => localStorage.getItem('repairnote_role') || 'company');
  const isTech = roleMode === 'technician';
  const [staffName] = useState(() => localStorage.getItem('repairnote_staff_name') || '');

  const [savedMemory, setSavedMemory] = useState(loadSavedMemory);

  // Jobs List & Pagination
  const [jobs, setJobs] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loadingJobs, setLoadingJobs] = useState(false);

  // Technician Notification Queue ('pending' newly added by company + 'repair_done' marked done by tech until 'returned_closed')
  const [notifJobs, setNotifJobs] = useState([]);
  const [notifTotalCount, setNotifTotalCount] = useState(0);
  const [notifPage, setNotifPage] = useState(1);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState(null);
  const [jobHistory, setJobHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [passwordModal, setPasswordModal] = useState({
    isOpen: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm Delete',
    onConfirm: null,
  });

  // Master Accessories State (Company only)
  const [accessoriesMaster, setAccessoriesMaster] = useState([]);
  const [newAccessoryName, setNewAccessoryName] = useState('');
  const [editingAccId, setEditingAccId] = useState(null);
  const [editingAccName, setEditingAccName] = useState('');

  // Reports Tab State (Company only)
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [reportCustomer, setReportCustomer] = useState('');
  const [reportJobs, setReportJobs] = useState([]);
  const [loadingReport, setLoadingReport] = useState(false);

  // Demo fallback storage
  const [demoJobs, setDemoJobs] = useState([]);
  const [demoHistory, setDemoHistory] = useState({});

  const absorbIntoMemory = useCallback((records) => {
    if (!Array.isArray(records) || records.length === 0) return;
    setSavedMemory((prev) => {
      const models = new Set(prev.models || SEED_MODELS);
      const customers = new Set(prev.customers || []);
      const deviceTypes = new Set(prev.deviceTypes || []);
      const staffNames = new Set(prev.staffNames || []);

      records.forEach((r) => {
        if (r.brand_model) models.add(r.brand_model.trim());
        if (r.customer_name) customers.add(r.customer_name.trim());
        if (r.device_type) deviceTypes.add(r.device_type.trim());
        if (r.submitted_by) staffNames.add(r.submitted_by.trim());
      });

      const next = {
        models: Array.from(models).slice(-100),
        customers: Array.from(customers).slice(-100),
        deviceTypes: Array.from(deviceTypes).slice(-50),
        staffNames: Array.from(staffNames).slice(-30),
      };
      localStorage.setItem('repairnote_memory_v1', JSON.stringify(next));
      return next;
    });
  }, []);

  const suggestions = useMemo(() => savedMemory, [savedMemory]);

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (pinInput.trim() === WORKSPACE_PIN) {
      localStorage.setItem('repairnote_pin', WORKSPACE_PIN);
      setUnlocked(true);
      setPinError(false);
    } else {
      setPinError(true);
    }
  };

  const switchRole = (mode) => {
    setRoleMode(mode);
    localStorage.setItem('repairnote_role', mode);
    if (mode === 'technician') {
      if (activeTab === 'reports' || activeTab === 'master') {
        setActiveTab('jobs');
      }
      if (statusFilter === 'all') {
        setStatusFilter('active_tech');
      }
    } else if (mode === 'company' && statusFilter === 'active_tech') {
      setStatusFilter('all');
    }
    setPage(1);
    setNotifPage(1);
  };

  const fetchAccessories = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setAccessoriesMaster([
        { id: '1', name: 'Power Adapter', is_active: true },
        { id: '2', name: 'USB Cable', is_active: true },
        { id: '3', name: 'Label Spindle', is_active: true },
        { id: '4', name: 'Power Cord', is_active: true },
      ]);
      return;
    }
    const { data } = await supabase
      .from('repairnote_accessories')
      .select('id, name, is_active')
      .order('name', { ascending: true });
    if (data) setAccessoriesMaster(data);
  }, []);

  // Fetch Technician Notifications: newly added ('pending') + repair done ('repair_done'), disappearing once 'returned_closed' or status changed from 'pending'
  const fetchNotifications = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingNotifs(true);

    if (!isSupabaseConfigured) {
      const items = demoJobs.filter((j) => j.status === 'pending' || j.status === 'repair_done');
      setNotifTotalCount(items.length);
      const start = (notifPage - 1) * PAGE_SIZE;
      setNotifJobs(items.slice(start, start + PAGE_SIZE));
      if (!silent) setLoadingNotifs(false);
      return;
    }

    const from = (notifPage - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    const { data, count, error } = await supabase
      .from('repairnote_jobs')
      .select(
        'id, job_code, device_type, brand_model, serial_no, customer_name, reported_issue, company_notes, submitted_by, status, accessories, estimated_return_date, repair_cost, tech_notes, has_missing_return_items, created_at',
        { count: 'exact' }
      )
      .in('status', ['pending', 'repair_done'])
      .order('created_at', { ascending: false })
      .range(from, to);

    if (!error && data) {
      setNotifJobs(data);
      setNotifTotalCount(count || 0);
    }
    if (!silent) setLoadingNotifs(false);
  }, [notifPage, demoJobs]);

  const fetchJobs = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingJobs(true);

    if (!isSupabaseConfigured) {
      let filtered = [...demoJobs];
      if (statusFilter === 'missing') {
        filtered = filtered.filter((j) => j.has_missing_return_items);
      } else if (statusFilter === 'active_tech') {
        filtered = filtered.filter((j) => ['pending', 'accepted', 'received_by_tech'].includes(j.status));
      } else if (statusFilter !== 'all') {
        filtered = filtered.filter((j) => j.status === statusFilter);
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        filtered = filtered.filter(
          (j) =>
            String(j.job_code).includes(q) ||
            j.customer_name.toLowerCase().includes(q) ||
            j.brand_model.toLowerCase().includes(q) ||
            j.serial_no.toLowerCase().includes(q)
        );
      }
      setTotalCount(filtered.length);
      const start = (page - 1) * PAGE_SIZE;
      setJobs(filtered.slice(start, start + PAGE_SIZE));
      absorbIntoMemory(demoJobs);
      if (!silent) setLoadingJobs(false);
      return;
    }

    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    let query = supabase
      .from('repairnote_jobs')
      .select(
        'id, job_code, device_type, brand_model, serial_no, customer_name, reported_issue, company_notes, submitted_by, status, accessories, estimated_return_date, repair_cost, tech_notes, has_missing_return_items, created_at',
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .range(from, to);

    if (statusFilter === 'missing') {
      query = query.eq('has_missing_return_items', true);
    } else if (statusFilter === 'active_tech') {
      query = query.in('status', ['pending', 'accepted', 'received_by_tech']);
    } else if (statusFilter !== 'all') {
      query = query.eq('status', statusFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim();
      const isNum = /^\d+$/.test(q);
      if (isNum) {
        query = query.or(`job_code.eq.${q},serial_no.ilike.%${q}%,customer_name.ilike.%${q}%`);
      } else {
        query = query.or(`customer_name.ilike.%${q}%,brand_model.ilike.%${q}%,serial_no.ilike.%${q}%`);
      }
    }

    const { data, count, error } = await query;
    if (!error && data) {
      setJobs(data);
      setTotalCount(count || 0);
      absorbIntoMemory(data);
    }
    if (!silent) setLoadingJobs(false);
  }, [page, statusFilter, searchQuery, demoJobs, absorbIntoMemory]);

  useEffect(() => {
    if (unlocked) {
      fetchAccessories();
      fetchNotifications({ silent: true });
    }
  }, [unlocked, fetchAccessories, fetchNotifications]);

  useEffect(() => {
    if (unlocked && activeTab === 'jobs') {
      fetchJobs();
    }
  }, [unlocked, activeTab, fetchJobs]);

  useEffect(() => {
    if (unlocked && activeTab === 'notifications') {
      fetchNotifications();
    }
  }, [unlocked, activeTab, fetchNotifications]);

  // Every 5 seconds refresh (no realtime subscriptions)
  useEffect(() => {
    if (!unlocked) return;
    const timer = setInterval(() => {
      fetchNotifications({ silent: true });
      if (activeTab === 'jobs') {
        fetchJobs({ silent: true });
      } else if (activeTab === 'notifications') {
        fetchNotifications({ silent: true });
      }
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [unlocked, activeTab, fetchJobs, fetchNotifications]);

  const openJobDetail = async (job) => {
    setSelectedJob(job);
    setLoadingHistory(true);

    if (!isSupabaseConfigured) {
      setJobHistory(demoHistory[job.id] || []);
      setLoadingHistory(false);
      return;
    }

    const { data } = await supabase
      .from('repairnote_history')
      .select('id, actor, action, note, created_at')
      .eq('job_id', job.id)
      .order('created_at', { ascending: true });

    setJobHistory(data || []);
    setLoadingHistory(false);
  };

  const handleCreateJob = async (payload) => {
    absorbIntoMemory([payload]);

    if (!isSupabaseConfigured) {
      const newId = crypto.randomUUID();
      const newJob = {
        ...payload,
        id: newId,
        job_code: 100 + demoJobs.length + 1,
        status: 'pending',
        estimated_return_date: null,
        repair_cost: 0,
        tech_notes: '',
        has_missing_return_items: false,
        created_at: new Date().toISOString(),
      };
      setDemoJobs((prev) => [newJob, ...prev]);
      setDemoHistory((prev) => ({
        ...prev,
        [newId]: [
          {
            id: crypto.randomUUID(),
            actor: `${payload.submitted_by} (Company)`,
            action: 'Created Repair Record',
            note: `Sent ${payload.brand_model} (SN: ${payload.serial_no}) with ${payload.accessories.length} accessories.`,
            created_at: new Date().toISOString(),
          },
        ],
      }));
      return;
    }

    const { data: insertedJob, error } = await supabase
      .from('repairnote_jobs')
      .insert([payload])
      .select()
      .single();

    if (!error && insertedJob) {
      await supabase.from('repairnote_history').insert([
        {
          job_id: insertedJob.id,
          actor: `${payload.submitted_by} (Company)`,
          action: 'Created Repair Record',
          note: `Sent ${payload.brand_model} (SN: ${payload.serial_no}) with ${payload.accessories.length} accessories.`,
        },
      ]);
      fetchJobs({ silent: true });
      fetchNotifications({ silent: true });
    }
  };

  const handleUpdateJob = async (jobId, updates, historyLog) => {
    if (!isSupabaseConfigured) {
      setDemoJobs((prev) =>
        prev.map((j) => (j.id === jobId ? { ...j, ...updates } : j))
      );
      const newEntry = {
        id: crypto.randomUUID(),
        ...historyLog,
        created_at: new Date().toISOString(),
      };
      setDemoHistory((prev) => ({
        ...prev,
        [jobId]: [...(prev[jobId] || []), newEntry],
      }));
      setSelectedJob((prev) => (prev && prev.id === jobId ? { ...prev, ...updates } : prev));
      setJobHistory((prev) => [...prev, newEntry]);
      return;
    }

    const { data: updated, error } = await supabase
      .from('repairnote_jobs')
      .update(updates)
      .eq('id', jobId)
      .select()
      .single();

    if (!error && updated) {
      const { data: newHist } = await supabase
        .from('repairnote_history')
        .insert([{ job_id: jobId, ...historyLog }])
        .select()
        .single();

      setSelectedJob(updated);
      if (newHist) setJobHistory((prev) => [...prev, newHist]);
      fetchJobs({ silent: true });
      fetchNotifications({ silent: true });
    }
  };

  const requestDeleteSingleJob = (job) => {
    setPasswordModal({
      isOpen: true,
      title: `Delete Job #${job.job_code}?`,
      description: `This will permanently delete Job #${job.job_code} (${job.brand_model} — ${job.customer_name}) and its history log. Enter the password to proceed.`,
      confirmLabel: 'Delete Job',
      danger: true,
      onConfirm: async () => {
        if (!isSupabaseConfigured) {
          setDemoJobs((prev) => prev.filter((j) => j.id !== job.id));
          setDemoHistory((prev) => {
            const copy = { ...prev };
            delete copy[job.id];
            return copy;
          });
          setJobs((prev) => prev.filter((j) => j.id !== job.id));
          setNotifJobs((prev) => prev.filter((j) => j.id !== job.id));
          setTotalCount((prev) => Math.max(0, prev - 1));
          setNotifTotalCount((prev) => Math.max(0, prev - 1));
          setReportJobs((prev) => prev.filter((j) => j.id !== job.id));
          setSelectedJob(null);
          return;
        }

        const { error, count } = await supabase
          .from('repairnote_jobs')
          .delete({ count: 'exact' })
          .eq('id', job.id);
        if (error) {
          throw new Error('Failed to delete job. Make sure DELETE policy is enabled on repairnote_jobs.');
        }
        if (count === 0) {
          throw new Error('Job could not be deleted. Make sure DELETE policy is enabled on repairnote_jobs.');
        }
        setSelectedJob(null);
        fetchJobs({ silent: true });
        fetchNotifications({ silent: true });
      },
    });
  };

  const requestCleanFullSystem = () => {
    setPasswordModal({
      isOpen: true,
      title: 'Clean Entire RepairNote System?',
      description:
        'WARNING: This will permanently wipe ALL repair jobs and ALL activity history logs from the system. Master accessories will remain intact. Enter the password to confirm.',
      confirmLabel: 'Clean Full System',
      danger: true,
      onConfirm: async () => {
        if (!isSupabaseConfigured) {
          setDemoJobs([]);
          setDemoHistory({});
          setJobs([]);
          setTotalCount(0);
          setNotifJobs([]);
          setNotifTotalCount(0);
          setNotifPage(1);
          setReportJobs([]);
          return;
        }

        const { error: histErr } = await supabase
          .from('repairnote_history')
          .delete({ count: 'exact' })
          .not('id', 'is', null);

        const { error: jobErr } = await supabase
          .from('repairnote_jobs')
          .delete({ count: 'exact' })
          .not('id', 'is', null);

        if (histErr || jobErr) {
          throw new Error('Could not clean full system. Check DELETE RLS policies on repairnote_jobs and repairnote_history.');
        }

        setJobs([]);
        setTotalCount(0);
        setNotifJobs([]);
        setNotifTotalCount(0);
        setReportJobs([]);
        fetchJobs({ silent: true });
        fetchNotifications({ silent: true });
      },
    });
  };

  const handleAddAccessory = async (e) => {
    e.preventDefault();
    const trimmed = newAccessoryName.trim();
    if (!trimmed) return;

    if (!isSupabaseConfigured) {
      setAccessoriesMaster((prev) => [
        ...prev,
        { id: crypto.randomUUID(), name: trimmed, is_active: true },
      ]);
      setNewAccessoryName('');
      return;
    }

    const { data, error } = await supabase
      .from('repairnote_accessories')
      .insert([{ name: trimmed, is_active: true }])
      .select()
      .single();

    if (!error && data) {
      setAccessoriesMaster((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
      setNewAccessoryName('');
    }
  };

  const startEditAccessory = (acc) => {
    setEditingAccId(acc.id);
    setEditingAccName(acc.name);
  };

  const saveEditAccessory = async (id) => {
    const trimmed = editingAccName.trim();
    if (!trimmed) return;

    if (!isSupabaseConfigured) {
      setAccessoriesMaster((prev) =>
        prev.map((a) => (a.id === id ? { ...a, name: trimmed } : a))
      );
      setEditingAccId(null);
      return;
    }

    const { error } = await supabase
      .from('repairnote_accessories')
      .update({ name: trimmed })
      .eq('id', id);

    if (!error) {
      setAccessoriesMaster((prev) =>
        prev.map((a) => (a.id === id ? { ...a, name: trimmed } : a))
      );
      setEditingAccId(null);
    }
  };

  const toggleAccessoryActive = async (acc) => {
    if (!isSupabaseConfigured) {
      setAccessoriesMaster((prev) =>
        prev.map((a) => (a.id === acc.id ? { ...a, is_active: !a.is_active } : a))
      );
      return;
    }

    const { error } = await supabase
      .from('repairnote_accessories')
      .update({ is_active: !acc.is_active })
      .eq('id', acc.id);

    if (!error) {
      setAccessoriesMaster((prev) =>
        prev.map((a) => (a.id === acc.id ? { ...a, is_active: !a.is_active } : a))
      );
    }
  };

  const deleteAccessory = async (acc) => {
    if (!window.confirm(`Delete "${acc.name}" from Master Items?`)) return;

    if (!isSupabaseConfigured) {
      setAccessoriesMaster((prev) => prev.filter((a) => a.id !== acc.id));
      return;
    }

    const { error, count } = await supabase
      .from('repairnote_accessories')
      .delete({ count: 'exact' })
      .eq('id', acc.id);

    if (!error && count !== 0) {
      setAccessoriesMaster((prev) => prev.filter((a) => a.id !== acc.id));
    } else {
      alert('Could not delete item. Please make sure the DELETE policy is enabled on repairnote_accessories in Supabase.');
    }
  };

  const fetchReports = useCallback(async () => {
    setLoadingReport(true);
    if (!isSupabaseConfigured) {
      setReportJobs(demoJobs);
      setLoadingReport(false);
      return;
    }

    let query = supabase
      .from('repairnote_jobs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (reportFrom) query = query.gte('created_at', `${reportFrom}T00:00:00`);
    if (reportTo) query = query.lte('created_at', `${reportTo}T23:59:59`);
    if (reportCustomer.trim()) query = query.ilike('customer_name', `%${reportCustomer.trim()}%`);

    const { data } = await query;
    setReportJobs(data || []);
    setLoadingReport(false);
  }, [reportFrom, reportTo, reportCustomer, demoJobs]);

  useEffect(() => {
    if (unlocked && !isTech && activeTab === 'reports') {
      fetchReports();
    }
  }, [unlocked, isTech, activeTab, fetchReports]);

  if (!unlocked) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <form onSubmit={handlePinSubmit} className="bg-white rounded-2xl p-8 max-w-sm w-full shadow-2xl space-y-5 text-center">
          <div className="w-14 h-14 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900">RepairNote Access</h1>
            <p className="text-xs text-slate-500 mt-1">Enter workspace PIN to open repair records</p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            placeholder="Enter PIN (Default: 2026)"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            className="w-full text-center tracking-widest text-lg font-bold px-4 py-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-sky-500 outline-none"
          />
          {pinError && <p className="text-xs font-bold text-red-600">Incorrect PIN. Try again.</p>}
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
          >
            Unlock System
          </button>
        </form>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const notifTotalPages = Math.max(1, Math.ceil(notifTotalCount / PAGE_SIZE));

  const techFilterPills = [
    { id: 'active_tech', label: 'Active Queue' },
    { id: 'pending', label: 'New Pending' },
    { id: 'accepted', label: 'Accepted' },
    { id: 'received_by_tech', label: 'Repairing' },
    { id: 'repair_done', label: 'Repair Done' },
  ];

  const companyFilterPills = [
    { id: 'all', label: 'All Jobs' },
    { id: 'active_tech', label: 'Active With Tech' },
    { id: 'pending', label: 'Pending Accept' },
    { id: 'accepted', label: 'Accepted' },
    { id: 'received_by_tech', label: 'Repairing' },
    { id: 'repair_done', label: 'Repair Done' },
    { id: 'returned_closed', label: 'Returned & Closed' },
    { id: 'missing', label: 'Missing Items Alert' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-slate-900 text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="bg-sky-500 p-2 rounded-xl text-slate-950">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight leading-none">RepairNote</h1>
              <span className="text-[11px] text-slate-400">
                {isTech ? 'Technician Workspace • 5s Auto-Sync' : 'Outsourced Repair Tracker • 5s Auto-Sync'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Notification Button (Shows newly added from company until tech changes status + repair_done until returned_closed) */}
            <button
              onClick={() => setActiveTab(activeTab === 'notifications' ? 'jobs' : 'notifications')}
              className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                activeTab === 'notifications'
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700'
              }`}
              title="Notifications (New jobs & Repair Done until returned)"
            >
              <Bell className="w-4 h-4" />
              <span className="hidden sm:inline">Notifications</span>
              {notifTotalCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-red-600 text-white">
                  {notifTotalCount}
                </span>
              )}
            </button>

            <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700">
              <button
                onClick={() => switchRole('company')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  roleMode === 'company' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Company View
              </button>
              <button
                onClick={() => switchRole('technician')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  roleMode === 'technician' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Technician View
              </button>
            </div>

            {!isTech && (
              <button
                onClick={requestCleanFullSystem}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white border border-red-500/40 text-xs font-bold transition"
                title="Clean full system (requires password)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clean System</span>
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs: Technician only sees Repair Jobs & Notifications */}
        <div className="bg-slate-800/80 border-t border-slate-700/70">
          <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 overflow-x-auto">
            <button
              onClick={() => setActiveTab('jobs')}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap ${
                activeTab === 'jobs'
                  ? 'border-sky-400 text-sky-400'
                  : 'border-transparent text-slate-300 hover:text-white'
              }`}
            >
              Repair Jobs ({totalCount})
            </button>

            <button
              onClick={() => setActiveTab('notifications')}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'notifications'
                  ? 'border-amber-400 text-amber-300'
                  : 'border-transparent text-slate-300 hover:text-white'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              Notifications ({notifTotalCount})
            </button>

            {!isTech && (
              <>
                <button
                  onClick={() => setActiveTab('reports')}
                  className={`px-4 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap flex items-center gap-1.5 ${
                    activeTab === 'reports'
                      ? 'border-sky-400 text-sky-400'
                      : 'border-transparent text-slate-300 hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Reports & Customer Invoices
                </button>
                <button
                  onClick={() => setActiveTab('master')}
                  className={`px-4 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap flex items-center gap-1.5 ${
                    activeTab === 'master'
                      ? 'border-sky-400 text-sky-400'
                      : 'border-transparent text-slate-300 hover:text-white'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  Master Items ({accessoriesMaster.length})
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {!isSupabaseConfigured && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-center gap-2">
          <Database className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Local Demo Mode:</strong> Add <code>VITE_SUPABASE_URL</code> & <code>VITE_SUPABASE_ANON_KEY</code> in GitHub Secrets / <code>.env</code> to sync live across devices.
          </span>
        </div>
      )}

      <main className="max-w-7xl w-full mx-auto px-4 py-6 flex-1">
        {/* TAB 1: REPAIR JOBS BOARD */}
        {activeTab === 'jobs' && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-1 items-center gap-2">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder={isTech ? 'Search Job #, Serial No, Model...' : 'Search Job #, Serial No, Customer, Model...'}
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-sky-500 outline-none"
                  />
                </div>
                <button
                  onClick={() => fetchJobs()}
                  className="p-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-600"
                  title="Refresh now (also refreshes every 5s)"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingJobs ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {!isTech && (
                <button
                  onClick={() => setIsNewModalOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  Send Device to Repair
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <Filter className="w-4 h-4 text-slate-400 shrink-0" />
              {(isTech ? techFilterPills : companyFilterPills).map((pill) => (
                <button
                  key={pill.id}
                  onClick={() => {
                    setStatusFilter(pill.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                    statusFilter === pill.id
                      ? pill.id === 'missing'
                        ? 'bg-red-600 text-white'
                        : 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {loadingJobs ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
                Loading repair records...
              </div>
            ) : jobs.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
                <p className="text-base font-bold text-slate-800">No repair records found</p>
                <p className="text-xs text-slate-500">Adjust your search/filters or wait for new dispatches.</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4">Job #</th>
                        <th className="py-3.5 px-4">Device & Serial</th>
                        {!isTech && <th className="py-3.5 px-4">Customer</th>}
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">Est. Return</th>
                        <th className="py-3.5 px-4 text-right">Cost (LKR)</th>
                        <th className="py-3.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {jobs.map((job) => (
                        <tr
                          key={job.id}
                          onClick={() => openJobDetail(job)}
                          className={`cursor-pointer transition ${
                            !isTech && job.has_missing_return_items
                              ? 'bg-red-50/80 hover:bg-red-100/80'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3.5 px-4 font-black text-sky-700">#{job.job_code}</td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900">{job.brand_model}</div>
                            <div className="text-xs text-slate-500 font-mono">SN: {job.serial_no}</div>
                          </td>
                          {!isTech && (
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-800">{job.customer_name}</div>
                              <div className="text-xs text-slate-400">By {job.submitted_by}</div>
                            </td>
                          )}
                          <td className="py-3.5 px-4">
                            <StatusBadge status={job.status} hasMissing={!isTech && job.has_missing_return_items} />
                          </td>
                          <td className="py-3.5 px-4 text-xs font-semibold text-slate-700">
                            {job.estimated_return_date || '-'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-slate-900">
                            {Number(job.repair_cost || 0).toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openJobDetail(job);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-600 hover:text-white text-slate-700 text-xs font-bold transition"
                              >
                                Open
                              </button>
                              {!isTech && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    requestDeleteSingleJob(job);
                                  }}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-600 text-slate-600 hover:text-white transition"
                                  title="Delete job (requires password)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Showing <strong>{jobs.length}</strong> of <strong>{totalCount}</strong> records (Page {page} of {totalPages})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-100"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="p-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-100"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: NOTIFICATIONS (Newly added by company until tech changes status + repair_done until returned_closed) */}
        {activeTab === 'notifications' && (
          <div className="space-y-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-500" />
                  Live Repair Notifications ({notifTotalCount})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Shows newly added devices (disappears once technician updates status) and completed repairs (disappears once returned to company). Auto-refreshes every 5s.
                </p>
              </div>
              <button
                onClick={() => fetchNotifications()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingNotifs ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {loadingNotifs ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
                Loading notifications...
              </div>
            ) : notifJobs.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-1">
                <p className="text-base font-bold text-slate-800">No pending notifications right now</p>
                <p className="text-xs text-slate-500">
                  New company dispatches and completed repairs awaiting return will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="divide-y divide-slate-100">
                  {notifJobs.map((job) => {
                    const isNewPending = job.status === 'pending';
                    return (
                      <div
                        key={job.id}
                        onClick={() => openJobDetail(job)}
                        className="p-4 hover:bg-slate-50 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-black uppercase ${
                                isNewPending
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              }`}
                            >
                              {isNewPending ? 'New From Company' : 'Repair Done • Awaiting Return'}
                            </span>
                            <span className="font-black text-sky-700 text-sm">#{job.job_code}</span>
                            <span className="font-bold text-slate-900 text-sm">{job.brand_model}</span>
                            <span className="text-xs text-slate-500 font-mono">SN: {job.serial_no}</span>
                          </div>
                          <p className="text-xs text-slate-600">{job.reported_issue}</p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs text-slate-400">
                            {new Date(job.created_at).toLocaleDateString()}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openJobDetail(job);
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                          >
                            {isNewPending ? 'Review / Accept' : 'View Details'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination for Notifications */}
                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Showing <strong>{notifJobs.length}</strong> of <strong>{notifTotalCount}</strong> notifications (Page {notifPage} of {notifTotalPages})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={notifPage <= 1}
                      onClick={() => setNotifPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-100"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      disabled={notifPage >= notifTotalPages}
                      onClick={() => setNotifPage((p) => Math.min(notifTotalPages, p + 1))}
                      className="p-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-100"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: REPORTS & CUSTOMER PDF INVOICES (Company Only) */}
        {!isTech && activeTab === 'reports' && (
          <div className="space-y-5">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Customer Invoices & Repair Reports</h2>
                  <p className="text-xs text-slate-500">Filter records by date or customer and export customer-ready PDF invoices.</p>
                </div>
                <button
                  onClick={() => generateSummaryReportPDF(reportJobs, reportFrom, reportTo)}
                  disabled={reportJobs.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-40"
                >
                  <FileDown className="w-4 h-4" />
                  Export Summary Report PDF
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">From Date</label>
                  <input
                    type="date"
                    value={reportFrom}
                    onChange={(e) => setReportFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">To Date</label>
                  <input
                    type="date"
                    value={reportTo}
                    onChange={(e) => setReportTo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Customer Filter</label>
                  <input
                    type="text"
                    list="rn-report-customers"
                    placeholder="Type customer name..."
                    value={reportCustomer}
                    onChange={(e) => setReportCustomer(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <datalist id="rn-report-customers">
                    {(suggestions.customers || []).map((c, idx) => (
                      <option key={idx} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {loadingReport ? (
                <p className="p-8 text-center text-sm text-slate-500">Loading report records...</p>
              ) : reportJobs.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">No jobs match the selected report filters.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                        <th className="py-3 px-4">Job #</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Device / SN</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Repair Cost</th>
                        <th className="py-3 px-4 text-right">Customer Invoice</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportJobs.map((job) => (
                        <tr key={job.id} className={job.has_missing_return_items ? 'bg-red-50' : 'hover:bg-slate-50'}>
                          <td className="py-3 px-4 font-bold text-sky-700">#{job.job_code}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">{new Date(job.created_at).toLocaleDateString()}</td>
                          <td className="py-3 px-4 font-semibold">{job.customer_name}</td>
                          <td className="py-3 px-4">
                            <div>{job.brand_model}</div>
                            <div className="text-xs text-slate-400 font-mono">{job.serial_no}</div>
                          </td>
                          <td className="py-3 px-4">
                            <StatusBadge status={job.status} hasMissing={job.has_missing_return_items} />
                          </td>
                          <td className="py-3 px-4 text-right font-bold">
                            LKR {Number(job.repair_cost || 0).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => generateJobInvoicePDF(job)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              Customer PDF
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: MASTER ITEMS (Company Only) */}
        {!isTech && activeTab === 'master' && (
          <div className="max-w-2xl mx-auto space-y-5">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Master Accessories & Parts List</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add, edit, disable, or delete standard accessories sent with devices.
                </p>
              </div>

              <form onSubmit={handleAddAccessory} className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Enter new accessory name (e.g. Ethernet Cable)..."
                  value={newAccessoryName}
                  onChange={(e) => setNewAccessoryName(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-sky-500 outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold shrink-0"
                >
                  <PlusCircle className="w-4 h-4" />
                  Add Item
                </button>
              </form>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {accessoriesMaster.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">No master items added yet.</p>
                ) : (
                  accessoriesMaster.map((acc) => {
                    const isEditing = editingAccId === acc.id;
                    return (
                      <div key={acc.id} className="flex items-center justify-between gap-2 px-4 py-3 bg-white hover:bg-slate-50">
                        {isEditing ? (
                          <div className="flex-1 flex items-center gap-2">
                            <input
                              type="text"
                              value={editingAccName}
                              onChange={(e) => setEditingAccName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveEditAccessory(acc.id);
                                if (e.key === 'Escape') setEditingAccId(null);
                              }}
                              autoFocus
                              className="flex-1 px-3 py-1.5 rounded-lg border border-sky-400 text-sm focus:outline-none"
                            />
                            <button
                              onClick={() => saveEditAccessory(acc.id)}
                              className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                              title="Save"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setEditingAccId(null)}
                              className="p-1.5 rounded-lg bg-slate-200 text-slate-700 hover:bg-slate-300"
                              title="Cancel"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className={`text-sm font-medium truncate ${acc.is_active ? 'text-slate-900' : 'text-slate-400 line-through'}`}>
                              {acc.name}
                            </span>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() => toggleAccessoryActive(acc)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                                  acc.is_active
                                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                    : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                                }`}
                                title={acc.is_active ? 'Disable item' : 'Enable item'}
                              >
                                <Power className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">{acc.is_active ? 'Active' : 'Disabled'}</span>
                              </button>

                              <button
                                onClick={() => startEditAccessory(acc)}
                                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-sky-100 hover:text-sky-700"
                                title="Edit item name"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>

                              <button
                                onClick={() => deleteAccessory(acc)}
                                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-red-100 hover:text-red-700"
                                title="Delete item"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {!isTech && (
        <NewJobModal
          isOpen={isNewModalOpen}
          onClose={() => setIsNewModalOpen(false)}
          accessoriesMaster={accessoriesMaster}
          onSubmitJob={handleCreateJob}
          defaultStaffName={staffName}
          suggestions={suggestions}
        />
      )}

      <JobDetailModal
        job={selectedJob}
        history={jobHistory}
        loadingHistory={loadingHistory}
        onClose={() => setSelectedJob(null)}
        onUpdateJob={handleUpdateJob}
        onRequestDeleteJob={isTech ? null : requestDeleteSingleJob}
        roleMode={roleMode}
        defaultStaffName={staffName}
      />

      <PasswordConfirmModal
        isOpen={passwordModal.isOpen}
        onClose={() => setPasswordModal((p) => ({ ...p, isOpen: false }))}
        onConfirm={passwordModal.onConfirm}
        title={passwordModal.title}
        description={passwordModal.description}
        confirmLabel={passwordModal.confirmLabel}
        danger={passwordModal.danger}
      />
    </div>
  );
}
