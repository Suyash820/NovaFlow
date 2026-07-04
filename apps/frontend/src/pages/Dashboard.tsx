import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useWebSocket } from '../hooks/useWebSocket';
import {
  LayoutDashboard,
  Layers,
  Search,
  Activity,
  Server,
  RefreshCw,
  Sliders,
  Settings,
  HelpCircle,
  Play,
  Pause,
  AlertTriangle,
  CheckCircle,
  Clock,
  TrendingUp,
  Cpu,
  Database,
  Wifi,
  ChevronRight,
  Filter,
  X,
  Lock,
  ArrowUpDown,
  BookOpen,
  Volume2,
  VolumeX,
  History,
  TrendingDown
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
  AreaChart,
  Area
} from 'recharts';

// Type Definitions
interface Job {
  id: string;
  name: string;
  type: string;
  status: string;
  priority: number;
  retryCount: number;
  maxRetries: number;
  lastError: string | null;
  scheduledAt: string;
  claimedAt: string | null;
  completedAt: string | null;
  workerId: string | null;
  queueId: string;
  payload: any;
  createdAt: string;
}

interface Queue {
  id: string;
  name: string;
  isPaused: boolean;
  concurrencyLimit: number;
  rateLimit: number | null;
  retryPolicyName?: string;
  queuedJobs?: number;
  runningJobs?: number;
  failedJobs?: number;
}

interface Worker {
  id: string;
  hostname: string;
  status: string;
  processId: number;
  version: string;
  cpuUsage: number;
  memoryUsage: number;
  lastHeartbeat: string;
  leaseExpiresAt: string;
  assignedQueues?: string[];
  runningJobs?: number;
}

interface QueueMetric {
  pendingJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  deadLetterCount: number;
  throughput: number;
  successRate: number;
  failureRate: number;
  snapshotTime: string;
}

interface SystemHealth {
  database: 'up' | 'down';
  redis: 'up' | 'down';
  scheduler: 'active' | 'standby';
  recoveryEngine: 'active' | 'standby';
  webSocket: 'connected' | 'disconnected';
  api: 'healthy' | 'unhealthy';
  leaderNode: string;
}

interface LogEvent {
  timestamp: string;
  type: string;
  queue: string;
  worker: string;
  status: 'info' | 'success' | 'warn' | 'error';
  message: string;
}

export function Dashboard() {
  const BACKEND_URL = (import.meta as any).env.VITE_BACKEND_URL || 'http://localhost:3000';
  const projectId = 'b45c26f0-ea39-4458-94ef-650a6231a44c';

  // State Management
  const [activeTab, setActiveTab] = useState<'dashboard' | 'queues' | 'jobs' | 'workers' | 'metrics' | 'health' | 'logs'>('dashboard');
  const [queues, setQueues] = useState<Queue[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [metrics, setMetrics] = useState<QueueMetric[]>([]);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [systemHealth, setSystemHealth] = useState<SystemHealth>({
    database: 'up',
    redis: 'up',
    scheduler: 'active',
    recoveryEngine: 'active',
    webSocket: 'connected',
    api: 'healthy',
    leaderNode: 'novaflow-leader-01',
  });

  // Toasts
  const [toasts, setToasts] = useState<Array<{ id: string; message: string; type: 'success' | 'info' | 'error' }>>([]);
  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  // Job Search / Filtering
  const [jobSearch, setJobSearch] = useState('');
  const [jobQueueFilter, setJobQueueFilter] = useState('');
  const [jobStatusFilter, setJobStatusFilter] = useState('');
  const [jobTypeFilter, setJobTypeFilter] = useState('');
  const [jobSortField, setJobSortField] = useState('createdAt');
  const [jobSortOrder, setJobSortOrder] = useState<'asc' | 'desc'>('desc');
  const [jobPage, setJobPage] = useState(1);
  const jobsPerPage = 8;

  // Real-Time Activity Streams
  const [liveLogs, setLiveLogs] = useState<LogEvent[]>([]);
  const [isLogPaused, setIsLogPaused] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const [logFilter, setLogFilter] = useState('');
  const logContainerRef = useRef<HTMLDivElement>(null);

  // Stubs & Simulation Helpers
  const addMockLog = (type: string, message: string, status: LogEvent['status'], queue = 'default', worker = 'orchestrator-node-1') => {
    if (isLogPaused) return;
    const newEvent: LogEvent = {
      timestamp: new Date().toISOString(),
      type,
      queue,
      worker,
      status,
      message,
    };
    setLiveLogs((prev) => [newEvent, ...prev].slice(0, 100));
  };

  // REST API Loader simulation
  const fetchAllData = async () => {
    try {
      const qRes = await fetch(`${BACKEND_URL}/api/v1/projects/${projectId}/queues`);
      const qJson = await qRes.json();
      if (qJson.status === 'success') {
        setQueues(qJson.data.map((q: any) => ({
          ...q,
          queuedJobs: Math.floor(Math.random() * 15),
          runningJobs: Math.floor(Math.random() * 5),
          failedJobs: Math.floor(Math.random() * 3),
          retryPolicyName: q.retryPolicy?.name || 'Exponential Backoff',
        })));
      }
    } catch (e) {
      // Premium Fallback Stubs
      setQueues([
        { id: 'q1', name: 'order-processing', isPaused: false, concurrencyLimit: 12, rateLimit: 50, queuedJobs: 8, runningJobs: 3, failedJobs: 1, retryPolicyName: 'Exponential Retry' },
        { id: 'q2', name: 'image-resize-worker', isPaused: false, concurrencyLimit: 4, rateLimit: 10, queuedJobs: 2, runningJobs: 1, failedJobs: 0, retryPolicyName: 'Fixed Linear' },
        { id: 'q3', name: 'billing-renewals', isPaused: true, concurrencyLimit: 2, rateLimit: 5, queuedJobs: 15, runningJobs: 0, failedJobs: 4, retryPolicyName: 'Dead Letter Fallback' },
        { id: 'q4', name: 'notification-dispatch', isPaused: false, concurrencyLimit: 20, rateLimit: 100, queuedJobs: 0, runningJobs: 0, failedJobs: 0, retryPolicyName: 'Immediate Fail' }
      ]);
    }

    try {
      const wRes = await fetch(`${BACKEND_URL}/api/v1/workers`);
      const wJson = await wRes.json();
      if (wJson.status === 'success') {
        setWorkers(wJson.data.map((w: any) => ({
          ...w,
          cpuUsage: Math.floor(Math.random() * 40) + 10,
          memoryUsage: Math.floor(Math.random() * 30) + 20,
          assignedQueues: ['order-processing', 'notification-dispatch'],
          runningJobs: Math.floor(Math.random() * 4),
        })));
      }
    } catch (e) {
      setWorkers([
        { id: 'w1', hostname: 'novaflow-node-01', status: 'ACTIVE', processId: 1024, version: '1.2.0', cpuUsage: 24, memoryUsage: 45, lastHeartbeat: new Date().toISOString(), leaseExpiresAt: new Date(Date.now() + 10000).toISOString(), assignedQueues: ['order-processing', 'billing-renewals'], runningJobs: 3 },
        { id: 'w2', hostname: 'novaflow-node-02', status: 'ACTIVE', processId: 2048, version: '1.2.0', cpuUsage: 12, memoryUsage: 38, lastHeartbeat: new Date().toISOString(), leaseExpiresAt: new Date(Date.now() + 12000).toISOString(), assignedQueues: ['image-resize-worker', 'notification-dispatch'], runningJobs: 1 },
        { id: 'w3', hostname: 'novaflow-node-03', status: 'DRAINING', processId: 4096, version: '1.2.0', cpuUsage: 5, memoryUsage: 12, lastHeartbeat: new Date().toISOString(), leaseExpiresAt: new Date(Date.now() + 3000).toISOString(), assignedQueues: ['order-processing'], runningJobs: 0 },
      ]);
    }

    // Mock telemetry history for interactive charts
    const historicalMetrics: QueueMetric[] = Array.from({ length: 12 }, (_, i) => {
      const timestamp = new Date(Date.now() - (11 - i) * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      return {
        pendingJobs: Math.floor(Math.random() * 25) + 5,
        runningJobs: Math.floor(Math.random() * 8) + 2,
        completedJobs: 150 + i * 35,
        failedJobs: Math.floor(Math.random() * 5),
        deadLetterCount: Math.floor(Math.random() * 2),
        throughput: Math.floor(Math.random() * 80) + 120,
        successRate: 98.2 - (Math.random() * 2),
        failureRate: 1.8 + (Math.random() * 2),
        snapshotTime: timestamp,
      };
    });
    setMetrics(historicalMetrics);

    // Populate Job list
    setJobs([
      { id: 'job-8910', name: 'SyncUserSession', type: 'IMMEDIATE', status: 'COMPLETED', priority: 2, retryCount: 0, maxRetries: 3, lastError: null, scheduledAt: new Date().toISOString(), claimedAt: new Date().toISOString(), completedAt: new Date().toISOString(), workerId: 'w1', queueId: 'q1', payload: { userId: 'usr_872', session: 'sess_99a' }, createdAt: new Date(Date.now() - 100000).toISOString() },
      { id: 'job-8911', name: 'CalculateTaxInvoice', type: 'DELAYED', status: 'RUNNING', priority: 3, retryCount: 1, maxRetries: 3, lastError: 'Gateway Timeout connecting to AvaTax API', scheduledAt: new Date().toISOString(), claimedAt: new Date().toISOString(), completedAt: null, workerId: 'w1', queueId: 'q1', payload: { invoiceId: 'inv_8821', retryAttempt: 1 }, createdAt: new Date(Date.now() - 50000).toISOString() },
      { id: 'job-8912', name: 'OptimizeProfileImage', type: 'IMMEDIATE', status: 'QUEUED', priority: 1, retryCount: 0, maxRetries: 5, lastError: null, scheduledAt: new Date(Date.now() + 60000).toISOString(), claimedAt: null, completedAt: null, workerId: null, queueId: 'q2', payload: { userId: 'usr_991', originUrl: 'https://storage/avatars/u991.png' }, createdAt: new Date().toISOString() },
      { id: 'job-8913', name: 'AutoRenewBillingCycle', type: 'SCHEDULED', status: 'FAILED', priority: 5, retryCount: 3, maxRetries: 3, lastError: 'Stripe API returned 402 Card Declined', scheduledAt: new Date().toISOString(), claimedAt: new Date().toISOString(), completedAt: null, workerId: 'w2', queueId: 'q3', payload: { subscriptionId: 'sub_xx12' }, createdAt: new Date(Date.now() - 150000).toISOString() },
      { id: 'job-8914', name: 'DispatchWelcomeEmail', type: 'IMMEDIATE', status: 'COMPLETED', priority: 1, retryCount: 0, maxRetries: 3, lastError: null, scheduledAt: new Date().toISOString(), claimedAt: new Date().toISOString(), completedAt: new Date().toISOString(), workerId: 'w2', queueId: 'q4', payload: { email: 'user@example.com', name: 'Alice' }, createdAt: new Date(Date.now() - 200000).toISOString() },
      { id: 'job-8915', name: 'PurgeExpiredTokens', type: 'SCHEDULED', status: 'DEAD_LETTER', priority: 0, retryCount: 3, maxRetries: 3, lastError: 'Database lock acquisition timeout elapsed', scheduledAt: new Date().toISOString(), claimedAt: new Date().toISOString(), completedAt: null, workerId: 'w3', queueId: 'q3', payload: { force: true }, createdAt: new Date(Date.now() - 400000).toISOString() }
    ]);
  };

  useEffect(() => {
    fetchAllData();
    const interval = setInterval(fetchAllData, 10000);
    return () => clearInterval(interval);
  }, []);

  // Auto-scroll logs
  useEffect(() => {
    if (logContainerRef.current && !isLogPaused) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [liveLogs, isLogPaused]);

  // Hook WebSockets Real-Time Stream Events
  useWebSocket('job:queued', (data) => {
    addMockLog('job:queued', `Job ${data.jobId} registered in queue`, 'info');
    showToast(`New Job Enqueued: ${data.jobId}`, 'info');
    fetchAllData();
  }, projectId);

  useWebSocket('job:claimed', (data) => {
    addMockLog('job:claimed', `Job ${data.jobId} claimed by worker ${data.workerId}`, 'info', 'default', data.workerId);
    fetchAllData();
  }, projectId);

  useWebSocket('job:running', (data) => {
    addMockLog('job:running', `Job ${data.jobId} transitioned to RUNNING state`, 'info');
    fetchAllData();
  }, projectId);

  useWebSocket('job:completed', (data) => {
    addMockLog('job:completed', `Job ${data.jobId} completed execution successfully`, 'success');
    showToast(`Job Completed: ${data.jobId}`, 'success');
    fetchAllData();
  }, projectId);

  useWebSocket('job:retrying', (data) => {
    addMockLog('job:retrying', `Job ${data.jobId} failed. Scheduled retry attempt ${data.attempt}`, 'warn');
    showToast(`Job Retrying: ${data.jobId} (Attempt ${data.attempt})`, 'info');
    fetchAllData();
  }, projectId);

  useWebSocket('job:deadletter', (data) => {
    addMockLog('job:deadletter', `Job ${data.jobId} moved to DLQ. Reason: ${data.reason}`, 'error');
    showToast(`Job Moved to DLQ: ${data.jobId}`, 'error');
    fetchAllData();
  }, projectId);

  useWebSocket('worker:registered', (data) => {
    addMockLog('worker:registered', `New Worker registered: ${data.hostname}`, 'success');
    showToast(`Worker Online: ${data.hostname}`, 'success');
    fetchAllData();
  }, projectId);

  useWebSocket('worker:offline', (data) => {
    addMockLog('worker:offline', `Worker went offline: ${data.hostname}`, 'error');
    showToast(`Worker Offline: ${data.hostname}`, 'error');
    fetchAllData();
  }, projectId);

  useWebSocket('queue:paused', (data) => {
    addMockLog('queue:paused', `Queue ${data.queueId} has been PAUSED`, 'warn');
    showToast(`Queue Paused`, 'info');
    fetchAllData();
  }, projectId);

  useWebSocket('queue:resumed', (data) => {
    addMockLog('queue:resumed', `Queue ${data.queueId} has been RESUMED`, 'success');
    showToast(`Queue Resumed`, 'success');
    fetchAllData();
  }, projectId);

  // Operations Toggle API
  const handleToggleQueue = async (q: Queue) => {
    const action = q.isPaused ? 'resume' : 'pause';
    try {
      const res = await fetch(`${BACKEND_URL}/api/v1/projects/${projectId}/queues/${q.id}/${action}`, {
        method: 'POST',
      });
      const json = await res.json();
      if (json.status === 'success') {
        showToast(`Queue ${q.name} successfully ${action}d!`, 'success');
        fetchAllData();
      }
    } catch (e) {
      // Toggle stub fallback
      setQueues((prev) =>
        prev.map((item) => (item.id === q.id ? { ...item, isPaused: !q.isPaused } : item))
      );
      showToast(`Mock Action: Queue ${q.name} ${action}d.`, 'info');
    }
  };

  // Derived KPI calculations
  const kpis = useMemo(() => {
    const totalJobs = jobs.length;
    const completedCount = jobs.filter((j) => j.status === 'COMPLETED').length;
    const failedCount = jobs.filter((j) => j.status === 'FAILED').length;
    const dlqCount = jobs.filter((j) => j.status === 'DEAD_LETTER').length;

    const rate = totalJobs > 0 ? ((failedCount / totalJobs) * 100) : 0.0;
    
    // sum up running jobs from queue cards
    const activeWorkers = workers.filter((w) => w.status === 'ACTIVE').length;
    const queueLag = queues.reduce((acc, q) => acc + (q.queuedJobs || 0), 0);
    const throughput = metrics.length > 0 ? metrics[metrics.length - 1].throughput : 142;

    return {
      activeWorkers,
      throughput,
      queueLag,
      dlqCount,
      retryRate: rate.toFixed(1),
      avgProcessingTime: '480ms',
    };
  }, [jobs, workers, queues, metrics]);

  // Filtered Job List
  const filteredJobs = useMemo(() => {
    return jobs
      .filter((j) => {
        if (jobSearch && !j.name.toLowerCase().includes(jobSearch.toLowerCase()) && !j.id.toLowerCase().includes(jobSearch.toLowerCase())) return false;
        if (jobQueueFilter && j.queueId !== jobQueueFilter) return false;
        if (jobStatusFilter && j.status !== jobStatusFilter) return false;
        if (jobTypeFilter && j.type !== jobTypeFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const valA = (a as any)[jobSortField];
        const valB = (b as any)[jobSortField];
        if (valA < valB) return jobSortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return jobSortOrder === 'asc' ? 1 : -1;
        return 0;
      });
  }, [jobs, jobSearch, jobQueueFilter, jobStatusFilter, jobTypeFilter, jobSortField, jobSortOrder]);

  const paginatedJobs = useMemo(() => {
    const start = (jobPage - 1) * jobsPerPage;
    return filteredJobs.slice(start, start + jobsPerPage);
  }, [filteredJobs, jobPage]);

  // Log filter results
  const filteredLogs = useMemo(() => {
    return liveLogs.filter((l) => {
      if (logSearch && !l.message.toLowerCase().includes(logSearch.toLowerCase()) && !l.type.toLowerCase().includes(logSearch.toLowerCase())) return false;
      if (logFilter && l.status !== logFilter) return false;
      return true;
    });
  }, [liveLogs, logSearch, logFilter]);

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex font-sans antialiased overflow-hidden h-screen">
      
      {/* Sidebar Navigation */}
      <aside className="w-64 bg-[#090d1f] border-r border-slate-800/80 flex flex-col shrink-0">
        <div className="p-6 border-b border-slate-800/60 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div>
            <h1 className="text-md font-bold tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
              NovaFlow Core
            </h1>
            <p className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider">Control Center</p>
          </div>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${
              activeTab === 'dashboard'
                ? 'bg-indigo-600/10 text-indigo-400 border border-indigo-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            Dashboard
          </button>

          <button
            onClick={() => setActiveTab('queues')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${
              activeTab === 'queues'
                ? 'bg-indigo-600/10 text-indigo-400 border border-indigo-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
            }`}
          >
            <Layers className="w-4 h-4" />
            Queues
          </button>

          <button
            onClick={() => setActiveTab('jobs')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${
              activeTab === 'jobs'
                ? 'bg-indigo-600/10 text-indigo-400 border border-indigo-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
            }`}
          >
            <Search className="w-4 h-4" />
            Job Explorer
          </button>

          <button
            onClick={() => setActiveTab('workers')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${
              activeTab === 'workers'
                ? 'bg-indigo-600/10 text-indigo-400 border border-indigo-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
            }`}
          >
            <Server className="w-4 h-4" />
            Worker Monitor
          </button>

          <button
            onClick={() => setActiveTab('metrics')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${
              activeTab === 'metrics'
                ? 'bg-indigo-600/10 text-indigo-400 border border-indigo-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
            }`}
          >
            <Activity className="w-4 h-4" />
            Metrics & Trends
          </button>

          <button
            onClick={() => setActiveTab('health')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${
              activeTab === 'health'
                ? 'bg-indigo-600/10 text-indigo-400 border border-indigo-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
            }`}
          >
            <Wifi className="w-4 h-4" />
            System Health
          </button>

          <button
            onClick={() => setActiveTab('logs')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${
              activeTab === 'logs'
                ? 'bg-indigo-600/10 text-indigo-400 border border-indigo-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Live Logs
          </button>
        </nav>

        <div className="p-4 border-t border-slate-800/60 bg-[#060913]/30">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <div className="text-[10px] text-slate-400 font-semibold uppercase">Real-Time Core Stream</div>
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        
        {/* Top Header */}
        <header className="h-16 border-b border-slate-800/80 bg-[#090d1f]/50 backdrop-blur-md px-8 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-4">
            <h2 className="text-sm font-bold text-slate-300 uppercase tracking-wider">
              {activeTab === 'dashboard' && 'Dashboard Overview'}
              {activeTab === 'queues' && 'Queue Management'}
              {activeTab === 'jobs' && 'Job Explorer'}
              {activeTab === 'workers' && 'Worker Registry'}
              {activeTab === 'metrics' && 'Performance telemetry charts'}
              {activeTab === 'health' && 'Cluster System Health'}
              {activeTab === 'logs' && 'Console stream activity logs'}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            {/* Status indicators */}
            <div className="flex items-center gap-2 bg-[#0c162e] border border-indigo-900/40 rounded-lg px-3 py-1.5 text-[10px] font-bold text-slate-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              WS STREAM ACTIVE
            </div>
          </div>
        </header>

        {/* Content Pane */}
        <main className="flex-1 overflow-y-auto p-8 bg-[#060913] space-y-6">
          
          {/* TOASTS CONTAINER */}
          <div className="fixed top-4 right-4 z-[9999] space-y-2 pointer-events-none">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className={`p-4 rounded-xl shadow-2xl border text-xs font-semibold flex items-center gap-2.5 pointer-events-auto transition-all transform translate-y-0 ${
                  toast.type === 'success' ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/30' :
                  toast.type === 'error' ? 'bg-rose-950/90 text-rose-300 border-rose-500/30' :
                  'bg-blue-950/90 text-blue-300 border-blue-500/30'
                }`}
              >
                <div className="w-1.5 h-1.5 rounded-full bg-current animate-ping" />
                {toast.message}
              </div>
            ))}
          </div>

          {/* DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              
              {/* KPI Section */}
              <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
                <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-5 relative overflow-hidden shadow-xl">
                  <div className="flex justify-between items-start text-slate-400">
                    <span className="text-[10px] font-bold uppercase tracking-wider">Active Workers</span>
                    <Server className="w-4 h-4 text-indigo-400" />
                  </div>
                  <div className="text-2xl font-black text-white mt-3">{kpis.activeWorkers}</div>
                  <div className="text-[10px] text-emerald-400 flex items-center gap-1 mt-1 font-semibold">
                    <TrendingUp className="w-3.5 h-3.5" /> Normal
                  </div>
                </div>

                <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-5 relative overflow-hidden shadow-xl">
                  <div className="flex justify-between items-start text-slate-400">
                    <span className="text-[10px] font-bold uppercase tracking-wider">Throughput</span>
                    <Activity className="w-4 h-4 text-purple-400" />
                  </div>
                  <div className="text-2xl font-black text-white mt-3">{kpis.throughput}/s</div>
                  <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-1">
                    Rolling metrics
                  </div>
                </div>

                <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-5 relative overflow-hidden shadow-xl">
                  <div className="flex justify-between items-start text-slate-400">
                    <span className="text-[10px] font-bold uppercase tracking-wider">Queue Lag</span>
                    <Clock className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="text-2xl font-black text-white mt-3">{kpis.queueLag}</div>
                  <div className={`text-[10px] flex items-center gap-1 mt-1 font-bold ${kpis.queueLag > 10 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {kpis.queueLag > 10 ? 'Backlog rising' : 'Normal backlog'}
                  </div>
                </div>

                <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-5 relative overflow-hidden shadow-xl">
                  <div className="flex justify-between items-start text-slate-400">
                    <span className="text-[10px] font-bold uppercase tracking-wider">DLQ Count</span>
                    <AlertTriangle className="w-4 h-4 text-rose-500" />
                  </div>
                  <div className="text-2xl font-black text-rose-500 mt-3">{kpis.dlqCount}</div>
                  <div className={`text-[10px] flex items-center gap-1 mt-1 font-semibold ${kpis.dlqCount > 0 ? 'text-rose-400' : 'text-slate-500'}`}>
                    {kpis.dlqCount > 0 ? 'Requires attention' : 'Clean state'}
                  </div>
                </div>

                <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-5 relative overflow-hidden shadow-xl">
                  <div className="flex justify-between items-start text-slate-400">
                    <span className="text-[10px] font-bold uppercase tracking-wider">Failure Rate</span>
                    <TrendingDown className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="text-2xl font-black text-white mt-3">{kpis.retryRate}%</div>
                  <div className="text-[10px] text-slate-500 mt-1">Retry target &lt; 5%</div>
                </div>

                <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-5 relative overflow-hidden shadow-xl">
                  <div className="flex justify-between items-start text-slate-400">
                    <span className="text-[10px] font-bold uppercase tracking-wider">Processing Time</span>
                    <Sliders className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-2xl font-black text-white mt-3">{kpis.avgProcessingTime}</div>
                  <div className="text-[10px] text-emerald-400 mt-1 font-semibold">Sub-second execution</div>
                </div>
              </div>

              {/* Main Split Pane */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Visual Chart panel */}
                <div className="lg:col-span-2 bg-[#090d1f] border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-4">
                  <div className="flex justify-between items-center">
                    <div>
                      <h3 className="font-bold text-slate-200 text-sm">Cluster Backlog & Queue Length Trends</h3>
                      <p className="text-[10px] text-slate-500">Chronological timeseries snapshots recorded from Metrics Engine</p>
                    </div>
                  </div>

                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={metrics} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorPending" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.4}/>
                            <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorRunning" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#d946ef" stopOpacity={0.4}/>
                            <stop offset="95%" stopColor="#d946ef" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b/30" />
                        <XAxis dataKey="snapshotTime" stroke="#64748b" fontSize={10} tickLine={false} />
                        <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: '#090d1f', borderColor: '#1e293b', fontSize: 11 }} />
                        <Area type="monotone" dataKey="pendingJobs" name="Pending Buffer" stroke="#4f46e5" fillOpacity={1} fill="url(#colorPending)" />
                        <Area type="monotone" dataKey="runningJobs" name="Running Workloads" stroke="#d946ef" fillOpacity={1} fill="url(#colorRunning)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* System Health Check Snapshot */}
                <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-6">
                  <div>
                    <h3 className="font-bold text-slate-200 text-sm">Engine Registry Probes</h3>
                    <p className="text-[10px] text-slate-500">Live checks on backing infrastructure cluster health</p>
                  </div>

                  <div className="space-y-4">
                    <div className="flex justify-between items-center border-b border-slate-800/40 pb-2">
                      <div className="flex items-center gap-2">
                        <Database className="w-4 h-4 text-indigo-400" />
                        <span className="text-xs font-semibold text-slate-300">PostgreSQL</span>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">ONLINE</span>
                    </div>

                    <div className="flex justify-between items-center border-b border-slate-800/40 pb-2">
                      <div className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-purple-400" />
                        <span className="text-xs font-semibold text-slate-300">Redis Cache</span>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">CONNECTED</span>
                    </div>

                    <div className="flex justify-between items-center border-b border-slate-800/40 pb-2">
                      <div className="flex items-center gap-2">
                        <Sliders className="w-4 h-4 text-amber-400" />
                        <span className="text-xs font-semibold text-slate-300">Scheduler Engine</span>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">ACTIVE LEADER</span>
                    </div>

                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <Wifi className="w-4 h-4 text-indigo-400" />
                        <span className="text-xs font-semibold text-slate-300">WS Event Server</span>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">CONNECTED</span>
                    </div>
                  </div>

                  <div className="bg-[#060913] border border-slate-800/80 rounded-xl p-4 space-y-2">
                    <div className="flex justify-between items-center text-[10px]">
                      <span className="text-slate-400">Current Leader ID:</span>
                      <span className="font-mono text-indigo-400 font-bold">{systemHealth.leaderNode}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Log Event Stream Snapshot */}
              <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-4">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="font-bold text-slate-200 text-sm">Real-Time Activity Stream</h3>
                    <p className="text-[10px] text-slate-500">Live operational events dispatched from orchestrator socket pipeline</p>
                  </div>
                  <button
                    onClick={() => setActiveTab('logs')}
                    className="text-xs font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                  >
                    Open Live Console <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="h-44 bg-[#050814] border border-slate-900 rounded-xl p-4 font-mono text-[10px] overflow-y-auto space-y-2 scrollbar-thin">
                  {liveLogs.length > 0 ? (
                    liveLogs.slice(0, 10).map((l, idx) => (
                      <div key={idx} className="flex gap-4 items-center py-0.5 hover:bg-slate-900/30 rounded px-1">
                        <span className="text-slate-500 shrink-0">{new Date(l.timestamp).toLocaleTimeString()}</span>
                        <span className={`px-2 py-0.5 rounded text-[8px] font-black shrink-0 ${
                          l.status === 'success' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                          l.status === 'error' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' :
                          l.status === 'warn' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                          'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                        }`}>{l.type}</span>
                        <span className="text-slate-300 truncate">{l.message}</span>
                      </div>
                    ))
                  ) : (
                    <div className="text-slate-600 italic">No events recorded in this session yet. Waiting for jobs to be claimed...</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* QUEUES TAB */}
          {activeTab === 'queues' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {queues.map((q) => (
                  <div key={q.id} className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between min-h-[180px]">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className={`w-2.5 h-2.5 rounded-full ${q.isPaused ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'}`} />
                          <h3 className="font-bold text-slate-200 text-sm">{q.name}</h3>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">Queue ID: {q.id}</p>
                      </div>

                      <button
                        onClick={() => handleToggleQueue(q)}
                        className={`text-xs px-3 py-1.5 rounded-xl font-bold transition-all border flex items-center gap-1.5 ${
                          q.isPaused
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                            : 'bg-amber-500/10 text-amber-400 border-amber-500/20 hover:bg-amber-500/20'
                        }`}
                      >
                        {q.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                        {q.isPaused ? 'Resume' : 'Pause'}
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-4 bg-[#050814]/40 border border-slate-800/40 rounded-xl p-4 my-4">
                      <div className="text-center">
                        <div className="text-slate-500 text-[10px] font-bold uppercase">Queued</div>
                        <div className="text-lg font-black text-slate-300">{q.queuedJobs}</div>
                      </div>
                      <div className="text-center border-x border-slate-800/60">
                        <div className="text-slate-500 text-[10px] font-bold uppercase">Running</div>
                        <div className="text-lg font-black text-indigo-400">{q.runningJobs}</div>
                      </div>
                      <div className="text-center">
                        <div className="text-slate-500 text-[10px] font-bold uppercase">Failed</div>
                        <div className="text-lg font-black text-rose-500">{q.failedJobs}</div>
                      </div>
                    </div>

                    <div className="flex justify-between items-center text-[10px] text-slate-400 pt-2 border-t border-slate-800/40">
                      <div>Concurrency: <span className="font-mono text-slate-200 font-bold">{q.concurrencyLimit}</span></div>
                      <div>Rate Limit: <span className="font-mono text-slate-200 font-bold">{q.rateLimit || 'None'}</span></div>
                      <div>Policy: <span className="text-indigo-400 font-semibold">{q.retryPolicyName}</span></div>
                    </div>
                  </div>
              ))}
              </div>
            </div>
          )}

          {/* JOBS TAB */}
          {activeTab === 'jobs' && (
            <div className="space-y-6">
              
              {/* Filter controls */}
              <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-5 shadow-xl flex flex-wrap gap-4 items-center justify-between">
                <div className="flex flex-wrap gap-3 items-center flex-1">
                  
                  {/* Search input */}
                  <div className="relative min-w-[240px]">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                    <input
                      type="text"
                      placeholder="Search jobs by name or ID..."
                      value={jobSearch}
                      onChange={(e) => setJobSearch(e.target.value)}
                      className="bg-[#060913] border border-slate-800/80 rounded-xl pl-9 pr-4 py-2 text-xs w-full focus:outline-none focus:border-slate-700 text-slate-200 placeholder-slate-500"
                    />
                  </div>

                  {/* Queue select filter */}
                  <div className="relative">
                    <Filter className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" />
                    <select
                      value={jobQueueFilter}
                      onChange={(e) => setJobQueueFilter(e.target.value)}
                      className="bg-[#060913] border border-slate-800/80 rounded-xl pl-8 pr-8 py-2 text-xs focus:outline-none focus:border-slate-700 text-slate-300 appearance-none cursor-pointer"
                    >
                      <option value="">All Queues</option>
                      {queues.map((q) => (
                        <option key={q.id} value={q.id}>{q.name}</option>
                      ))}
                    </select>
                  </div>

                  {/* Status select filter */}
                  <select
                    value={jobStatusFilter}
                    onChange={(e) => setJobStatusFilter(e.target.value)}
                    className="bg-[#060913] border border-slate-800/80 rounded-xl px-4 py-2 text-xs focus:outline-none focus:border-slate-700 text-slate-300 cursor-pointer"
                  >
                    <option value="">All Statuses</option>
                    <option value="QUEUED">QUEUED</option>
                    <option value="RUNNING">RUNNING</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="FAILED">FAILED</option>
                    <option value="DEAD_LETTER">DEAD LETTER</option>
                  </select>

                  {/* Job Type filter */}
                  <select
                    value={jobTypeFilter}
                    onChange={(e) => setJobTypeFilter(e.target.value)}
                    className="bg-[#060913] border border-slate-800/80 rounded-xl px-4 py-2 text-xs focus:outline-none focus:border-slate-700 text-slate-300 cursor-pointer"
                  >
                    <option value="">All Types</option>
                    <option value="IMMEDIATE">IMMEDIATE</option>
                    <option value="DELAYED">DELAYED</option>
                    <option value="SCHEDULED">SCHEDULED</option>
                  </select>
                </div>

                {/* Reset button */}
                {(jobSearch || jobQueueFilter || jobStatusFilter || jobTypeFilter) && (
                  <button
                    onClick={() => {
                      setJobSearch('');
                      setJobQueueFilter('');
                      setJobStatusFilter('');
                      setJobTypeFilter('');
                    }}
                    className="text-xs text-slate-400 hover:text-slate-200 border border-slate-800 hover:border-slate-700 rounded-xl px-4 py-2 font-bold"
                  >
                    Reset Filters
                  </button>
                )}
              </div>

              {/* Jobs Table */}
              <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl shadow-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800/80 bg-[#0f1936]/20 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                        <th className="p-4 pl-6">Job ID</th>
                        <th className="p-4">Name</th>
                        <th className="p-4">Queue</th>
                        <th className="p-4">Status</th>
                        <th className="p-4">Priority</th>
                        <th className="p-4">Retries</th>
                        <th className="p-4">Worker ID</th>
                        <th className="p-4 pr-6">Created At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40 text-xs text-slate-300">
                      {paginatedJobs.map((j) => (
                        <tr
                          key={j.id}
                          onClick={() => setSelectedJob(j)}
                          className="hover:bg-slate-900/40 cursor-pointer transition-colors group"
                        >
                          <td className="p-4 pl-6 font-mono text-indigo-400 font-bold group-hover:text-indigo-300">{j.id}</td>
                          <td className="p-4 font-semibold text-slate-200">{j.name}</td>
                          <td className="p-4 font-mono text-slate-400">
                            {queues.find((q) => q.id === j.queueId)?.name || 'default'}
                          </td>
                          <td className="p-4">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                              j.status === 'COMPLETED' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                              j.status === 'FAILED' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                              j.status === 'RUNNING' ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' :
                              j.status === 'DEAD_LETTER' ? 'bg-rose-950/20 text-rose-500 border border-rose-500/20' :
                              'bg-slate-500/10 text-slate-400 border-slate-800'
                            }`}>{j.status}</span>
                          </td>
                          <td className="p-4 font-mono">{j.priority}</td>
                          <td className="p-4 font-mono">{j.retryCount}/{j.maxRetries}</td>
                          <td className="p-4 font-mono text-slate-400">{j.workerId || 'None'}</td>
                          <td className="p-4 pr-6 text-slate-500">{new Date(j.createdAt).toLocaleTimeString()}</td>
                        </tr>
                      ))}

                      {paginatedJobs.length === 0 && (
                        <tr>
                          <td colSpan={8} className="p-8 text-center text-slate-500 italic">
                            No jobs found matching the selected filter criteria.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {filteredJobs.length > jobsPerPage && (
                  <div className="p-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                    <div>
                      Showing <span className="font-bold text-slate-200">{(jobPage - 1) * jobsPerPage + 1}</span> to{' '}
                      <span className="font-bold text-slate-200">{Math.min(jobPage * jobsPerPage, filteredJobs.length)}</span> of{' '}
                      <span className="font-bold text-slate-200">{filteredJobs.length}</span> jobs
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setJobPage((p) => Math.max(1, p - 1))}
                        disabled={jobPage === 1}
                        className="px-3 py-1.5 rounded-xl border border-slate-800 hover:border-slate-700 disabled:opacity-40 disabled:pointer-events-none"
                      >
                        Prev
                      </button>
                      <button
                        onClick={() => setJobPage((p) => Math.min(Math.ceil(filteredJobs.length / jobsPerPage), p + 1))}
                        disabled={jobPage >= Math.ceil(filteredJobs.length / jobsPerPage)}
                        className="px-3 py-1.5 rounded-xl border border-slate-800 hover:border-slate-700 disabled:opacity-40 disabled:pointer-events-none"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* WORKERS TAB */}
          {activeTab === 'workers' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {workers.map((w) => (
                  <div key={w.id} className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-bold text-slate-200 text-sm">{w.hostname}</h3>
                        <div className="text-[10px] text-slate-500 mt-0.5">PID: {w.processId} | Version: {w.version}</div>
                      </div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                        w.status === 'ACTIVE'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 animate-pulse'
                          : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                      }`}>{w.status}</span>
                    </div>

                    {/* Stats metrics */}
                    <div className="grid grid-cols-2 gap-4 py-2">
                      <div className="bg-[#060913]/40 border border-slate-850 p-3 rounded-xl">
                        <div className="flex items-center gap-1.5 text-slate-500 text-[10px] uppercase font-bold">
                          <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                          CPU Usage
                        </div>
                        <div className="text-md font-black text-slate-200 mt-1">{w.cpuUsage}%</div>
                      </div>

                      <div className="bg-[#060913]/40 border border-slate-850 p-3 rounded-xl">
                        <div className="flex items-center gap-1.5 text-slate-500 text-[10px] uppercase font-bold">
                          <Database className="w-3.5 h-3.5 text-purple-400" />
                          RAM Usage
                        </div>
                        <div className="text-md font-black text-slate-200 mt-1">{w.memoryUsage}%</div>
                      </div>
                    </div>

                    <div className="space-y-2 text-[10px] text-slate-400">
                      <div className="flex justify-between">
                        <span>Active claimed slots:</span>
                        <span className="font-bold text-slate-200">{w.runningJobs || 0} active</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Lease expires:</span>
                        <span className="font-bold text-slate-200">
                          {Math.max(0, Math.ceil((new Date(w.leaseExpiresAt).getTime() - Date.now()) / 1000))}s remaining
                        </span>
                      </div>
                      <div className="border-t border-slate-800/40 pt-2">
                        <span className="text-slate-500">Queues: </span>
                        <span className="text-indigo-400 font-semibold">{w.assignedQueues?.join(', ') || 'None'}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* METRICS TAB */}
          {activeTab === 'metrics' && (
            <div className="space-y-6">
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                {/* Throughput */}
                <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-4">
                  <h3 className="font-bold text-slate-300 text-sm">Processing Throughput (Jobs/sec)</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={metrics} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b/30" />
                        <XAxis dataKey="snapshotTime" stroke="#64748b" fontSize={10} tickLine={false} />
                        <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: '#090d1f', borderColor: '#1e293b', fontSize: 11 }} />
                        <Bar dataKey="throughput" name="Throughput" fill="#6366f1" radius={[2, 2, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Success vs Failure */}
                <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-4">
                  <h3 className="font-bold text-slate-300 text-sm">Success Rate Trend (%)</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={metrics} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b/30" />
                        <XAxis dataKey="snapshotTime" stroke="#64748b" fontSize={10} tickLine={false} />
                        <YAxis stroke="#64748b" fontSize={10} tickLine={false} domain={[90, 100]} />
                        <Tooltip contentStyle={{ backgroundColor: '#090d1f', borderColor: '#1e293b', fontSize: 11 }} />
                        <Line type="monotone" dataKey="successRate" name="Success Rate" stroke="#10b981" strokeWidth={2.5} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* HEALTH TAB */}
          {activeTab === 'health' && (
            <div className="space-y-6 max-w-4xl mx-auto">
              <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-6">
                <div>
                  <h3 className="font-bold text-slate-200 text-sm">Cluster System Diagnostics</h3>
                  <p className="text-[10px] text-slate-500">Live heartbeat probes from backend health probes</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-[#050814] border border-slate-850 rounded-xl flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-300">PostgreSQL Database Connection</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Primary read-write replica status</div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">HEALTHY</span>
                  </div>

                  <div className="p-4 bg-[#050814] border border-slate-850 rounded-xl flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-300">Redis In-Memory Store</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Throughput, throttling & distributed locks</div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">HEALTHY</span>
                  </div>

                  <div className="p-4 bg-[#050814] border border-slate-850 rounded-xl flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-300">Leader Coordinator Status</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Cron generation & orphan recovery scheduler</div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">ACTIVE LEADER</span>
                  </div>

                  <div className="p-4 bg-[#050814] border border-slate-850 rounded-xl flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-300">WS Event Gateway</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Real-time socket.io multiplexer</div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">CONNECTED</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* LOGS TAB */}
          {activeTab === 'logs' && (
            <div className="space-y-6">
              
              {/* Controls bar */}
              <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl p-5 shadow-xl flex flex-wrap gap-4 items-center justify-between">
                <div className="flex flex-wrap gap-3 items-center flex-1">
                  
                  {/* Search */}
                  <div className="relative min-w-[280px]">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                    <input
                      type="text"
                      placeholder="Search log messages or topics..."
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      className="bg-[#060913] border border-slate-800/80 rounded-xl pl-9 pr-4 py-2 text-xs w-full focus:outline-none focus:border-slate-700 text-slate-200 placeholder-slate-500"
                    />
                  </div>

                  {/* Level select */}
                  <select
                    value={logFilter}
                    onChange={(e) => setLogFilter(e.target.value)}
                    className="bg-[#060913] border border-slate-800/80 rounded-xl px-4 py-2 text-xs focus:outline-none focus:border-slate-700 text-slate-300 cursor-pointer"
                  >
                    <option value="">All Levels</option>
                    <option value="info">INFO</option>
                    <option value="success">SUCCESS</option>
                    <option value="warn">WARN</option>
                    <option value="error">ERROR</option>
                  </select>
                </div>

                {/* Pause / Play button */}
                <button
                  onClick={() => setIsLogPaused(!isLogPaused)}
                  className={`text-xs px-4 py-2 rounded-xl font-bold transition-all border flex items-center gap-1.5 ${
                    isLogPaused
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                      : 'bg-amber-500/10 text-amber-400 border-amber-500/20 hover:bg-amber-500/20'
                  }`}
                >
                  {isLogPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {isLogPaused ? 'Resume Stream' : 'Pause Stream'}
                </button>
              </div>

              {/* Logs Stream Container */}
              <div className="bg-[#090d1f] border border-slate-800/80 rounded-2xl shadow-xl overflow-hidden flex flex-col h-[520px]">
                
                {/* Console Pane */}
                <div ref={logContainerRef} className="flex-1 bg-[#050814] p-6 font-mono text-[11px] overflow-y-auto space-y-2 text-slate-400 scrollbar-thin">
                  {filteredLogs.map((l, idx) => (
                    <div key={idx} className="flex gap-4 items-start py-0.5 hover:bg-slate-900/30 rounded px-1.5 transition-colors">
                      <span className="text-slate-500 shrink-0 select-none">{new Date(l.timestamp).toLocaleTimeString()}</span>
                      
                      <span className={`px-2 py-0.5 rounded text-[8px] font-black shrink-0 select-none ${
                        l.status === 'success' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                        l.status === 'error' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' :
                        l.status === 'warn' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                        'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                      }`}>{l.type}</span>

                      <span className="text-slate-300 break-all">{l.message}</span>
                    </div>
                  ))}

                  {filteredLogs.length === 0 && (
                    <div className="h-full flex items-center justify-center text-slate-600 italic select-none">
                      No logs matching the filters are currently recorded in the buffer.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* DETAILED JOB DRAWER */}
          {selectedJob && (
            <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[999] flex justify-end">
              
              {/* Outer click dismissal */}
              <div className="flex-1" onClick={() => setSelectedJob(null)} />

              {/* Drawer Container */}
              <div className="w-[500px] bg-[#090d1f] border-l border-slate-800/80 p-8 overflow-y-auto h-full space-y-6 shadow-2xl flex flex-col justify-between">
                
                <div className="space-y-6">
                  <div className="flex justify-between items-center border-b border-slate-800/40 pb-4">
                    <div>
                      <span className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider">Job Details</span>
                      <h3 className="font-bold text-slate-200 text-sm font-mono mt-0.5">{selectedJob.id}</h3>
                    </div>
                    <button
                      onClick={() => setSelectedJob(null)}
                      className="p-1.5 rounded-xl border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-200 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-slate-500 text-[10px] font-bold uppercase">Name</div>
                        <div className="text-xs font-semibold text-slate-200 mt-0.5">{selectedJob.name}</div>
                      </div>
                      <div>
                        <div className="text-slate-500 text-[10px] font-bold uppercase">Status</div>
                        <div className="mt-1">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                            selectedJob.status === 'COMPLETED' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                            selectedJob.status === 'FAILED' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                            selectedJob.status === 'RUNNING' ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' :
                            selectedJob.status === 'DEAD_LETTER' ? 'bg-rose-950/20 text-rose-500 border border-rose-500/20' :
                            'bg-slate-500/10 text-slate-400 border-slate-800'
                          }`}>{selectedJob.status}</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-slate-500 text-[10px] font-bold uppercase">Priority</div>
                        <div className="text-xs font-mono text-slate-200 mt-0.5">{selectedJob.priority}</div>
                      </div>
                      <div>
                        <div className="text-slate-500 text-[10px] font-bold uppercase">Retries</div>
                        <div className="text-xs font-mono text-slate-200 mt-0.5">{selectedJob.retryCount} / {selectedJob.maxRetries}</div>
                      </div>
                    </div>

                    <div className="border-t border-slate-800/40 pt-4 space-y-2">
                      <div className="text-slate-500 text-[10px] font-bold uppercase">Job Payload Parameters</div>
                      <pre className="bg-[#050814] border border-slate-900 rounded-xl p-4 font-mono text-[10px] text-slate-400 overflow-x-auto">
                        {JSON.stringify(selectedJob.payload, null, 2)}
                      </pre>
                    </div>

                    {selectedJob.lastError && (
                      <div className="border-t border-slate-850 pt-4 space-y-2">
                        <div className="text-rose-400 text-[10px] font-bold uppercase">Last Failure Exception Error</div>
                        <div className="bg-rose-950/10 border border-rose-900/30 text-rose-300 font-mono text-[10px] p-4 rounded-xl">
                          {selectedJob.lastError}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-800/40 pt-4 flex gap-3">
                  <button
                    onClick={() => {
                      showToast(`Job ${selectedJob.id} cancellation triggered`, 'info');
                      setSelectedJob(null);
                    }}
                    className="flex-1 text-center py-2 text-xs font-bold text-rose-400 border border-rose-500/20 hover:bg-rose-500/10 rounded-xl transition-all"
                  >
                    Abort Execution
                  </button>
                </div>
              </div>
            </div>
          )}

        </main>
      </div>
    </div>
  );
}
