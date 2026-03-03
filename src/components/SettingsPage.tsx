import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { 
  Key, Lock, Save, CheckCircle2, XCircle, Loader2, Database, Globe, ShieldCheck, 
  Settings, Share2, UserCheck, Plus, Trash2, Edit2, AlertCircle, Palette, 
  Type, Image as ImageIcon, ShieldAlert, Monitor, UserPlus, Users, Clock,
  Check, X, Download, Upload, History, Menu, ChevronRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserAccount, SystemSettings, LogEntry } from '../types';

interface SettingsPageProps {
  adminPassword?: string;
  sessionToken?: string | null;
  loginMethod: 'password' | 'oauth';
  onSettingsUpdate?: () => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ adminPassword, sessionToken, loginMethod, onSettingsUpdate, onDirtyChange }) => {
  const [activeSection, setActiveSection] = useState<'general' | 'visual' | 'integration' | 'private' | 'backup' | 'log'>('general');
  const [pendingSection, setPendingSection] = useState<'general' | 'visual' | 'integration' | 'private' | 'backup' | 'log' | null>(null);
  const [showInternalConfirm, setShowInternalConfirm] = useState(false);
  const [initialSettings, setInitialSettings] = useState<SystemSettings | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logPage, setLogPage] = useState(1);
  const [logLimit, setLogLimit] = useState(50);
  const [logTotal, setLogTotal] = useState(0);
  const [backupOptions, setBackupOptions] = useState({
    floors: true,
    mapElements: true,
    objectConfigs: true,
    settings: true,
    users: true,
    history: true,
    logs: true
  });
  const [settings, setSettings] = useState<SystemSettings>({
    systemEnabled: true,
    ipWhitelistEnabled: false,
    ipWhitelist: [],
    ipBlacklist: [],
    isPrivate: false,
    googleAuthEnabled: true,
    localLoginEnabled: true,
    siteTitle: 'OfficeMap',
    siteSubtitle: 'Interactive Workspace',
    themeColors: {
      primary: '#10b981',
      text: '#1c1917',
      secondaryText: '#78716c',
      icon: '#78716c',
      background: '#f5f5f4',
      menuItem: '#ffffff'
    }
  });

  const isDirty = initialSettings ? JSON.stringify(settings) !== JSON.stringify(initialSettings) : false;

  // Check for unsaved changes
  useEffect(() => {
    if (onDirtyChange) onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const handleSectionChange = (section: typeof activeSection) => {
    if (activeSection === section) return;
    if (isDirty) {
      setPendingSection(section);
      setShowInternalConfirm(true);
      return;
    }
    setActiveSection(section);
  };

  const confirmSectionChange = () => {
    if (pendingSection) {
      setActiveSection(pendingSection);
      setInitialSettings(settings); // Reset dirty state by making current settings the new initial
      setPendingSection(null);
    }
    setShowInternalConfirm(false);
  };

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [testStatus, setTestStatus] = useState<{ status: 'idle' | 'loading' | 'success' | 'error', message?: string }>({ status: 'idle' });
  
  // Modals
  const [showIpModal, setShowIpModal] = useState<'whitelist' | 'blacklist' | null>(null);
  const [showUserModal, setShowUserModal] = useState<UserAccount | 'new' | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<number | null>(null);
  
  // Password change
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const headers: any = {};
      if (adminPassword) headers['x-admin-password'] = adminPassword;
      if (sessionToken) headers['x-auth-token'] = sessionToken;
      
      const [settingsRes, usersRes, logsRes] = await Promise.all([
        axios.get('/api/settings', { headers }),
        axios.get('/api/users', { headers }),
        axios.get(`/api/logs?page=${logPage}&limit=${logLimit}`, { headers })
      ]);
      
      const s = settingsRes.data;
      const loadedSettings = {
        systemEnabled: s.system_enabled === 'true',
        ipWhitelistEnabled: s.ip_whitelist_enabled === 'true',
        ipWhitelist: JSON.parse(s.ip_whitelist || '[]'),
        ipBlacklist: JSON.parse(s.ip_blacklist || '[]'),
        isPrivate: s.is_private === 'true',
        googleAuthEnabled: s.google_auth_enabled !== 'false',
        localLoginEnabled: s.local_login_enabled !== 'false',
        logoUrl: s.logo_url,
        siteTitle: s.site_title || 'OfficeMap',
        siteSubtitle: s.site_subtitle || 'Interactive Workspace',
        themeColors: s.theme_colors ? JSON.parse(s.theme_colors) : { 
          primary: '#10b981', 
          text: '#1c1917', 
          secondaryText: '#78716c',
          icon: '#78716c',
          background: '#f5f5f4',
          menuItem: '#ffffff'
        },
        googleApiKey: s.google_api_key,
        googleOauthClientId: s.google_oauth_client_id,
        googleOauthClientSecret: s.google_oauth_client_secret,
        googleAuthConnected: s.google_auth_connected,
        googleAuthEmail: s.google_auth_email,
        appUrl: s.app_url
      };
      
      setSettings(loadedSettings);
      setInitialSettings(loadedSettings);
      setUsers(usersRes.data);
      setLogs(logsRes.data.logs);
      setLogTotal(logsRes.data.total);
    } catch (err) {
      console.error('Failed to fetch settings', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'log') {
      fetchLogs();
    }
  }, [logPage, logLimit, activeSection]);

  const fetchLogs = async () => {
    try {
      const headers: any = {};
      if (adminPassword) headers['x-admin-password'] = adminPassword;
      if (sessionToken) headers['x-auth-token'] = sessionToken;
      const res = await axios.get(`/api/logs?page=${logPage}&limit=${logLimit}`, { headers });
      setLogs(res.data.logs);
      setLogTotal(res.data.total);
    } catch (err) {
      console.error('Failed to fetch logs', err);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    setSaving(true);
    try {
      const headers: any = {};
      if (adminPassword) headers['x-admin-password'] = adminPassword;
      if (sessionToken) headers['x-auth-token'] = sessionToken;

      const res = await axios.post('/api/upload', formData, { headers });
      const logoUrl = res.data.url;
      
      // Update settings with new logo URL
      await axios.post('/api/settings', { key: 'logo_url', value: logoUrl }, { headers });
      const newSettings = { ...settings, logoUrl };
      setSettings(newSettings);
      setInitialSettings(newSettings);
      
      if (onSettingsUpdate) onSettingsUpdate();
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      alert('Failed to upload logo');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const headers: any = {};
      if (adminPassword) headers['x-admin-password'] = adminPassword;
      if (sessionToken) headers['x-auth-token'] = sessionToken;

      const payload = [
        { key: 'system_enabled', value: String(settings.systemEnabled) },
        { key: 'ip_whitelist_enabled', value: String(settings.ipWhitelistEnabled) },
        { key: 'ip_whitelist', value: JSON.stringify(settings.ipWhitelist) },
        { key: 'ip_blacklist', value: JSON.stringify(settings.ipBlacklist) },
        { key: 'is_private', value: String(settings.isPrivate) },
        { key: 'google_auth_enabled', value: String(settings.googleAuthEnabled) },
        { key: 'local_login_enabled', value: String(settings.localLoginEnabled) },
        { key: 'site_title', value: settings.siteTitle },
        { key: 'site_subtitle', value: settings.siteSubtitle },
        { key: 'theme_colors', value: JSON.stringify(settings.themeColors) },
        { key: 'logo_url', value: settings.logoUrl || '' },
        { key: 'google_api_key', value: settings.googleApiKey || '' },
        { key: 'google_oauth_client_id', value: settings.googleOauthClientId || '' },
        { key: 'google_oauth_client_secret', value: settings.googleOauthClientSecret || '' },
        { key: 'app_url', value: settings.appUrl || '' }
      ];

      await Promise.all(payload.map(p => axios.post('/api/settings', p, { headers })));
      
      setInitialSettings(settings);
      if (onSettingsUpdate) onSettingsUpdate();
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      alert('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePassword = async () => {
    if (!newPassword || newPassword !== confirmPassword) return;
    setSaving(true);
    try {
      const headers: any = {};
      if (adminPassword) headers['x-admin-password'] = adminPassword;
      if (sessionToken) headers['x-auth-token'] = sessionToken;

      await axios.post('/api/settings', { key: 'admin_password', value: newPassword }, { headers });
      setNewPassword('');
      setConfirmPassword('');
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      alert('Failed to update password');
    } finally {
      setSaving(false);
    }
  };

  const handleUserAction = async (userData: any) => {
    try {
      const headers: any = {};
      if (adminPassword) headers['x-admin-password'] = adminPassword;
      if (sessionToken) headers['x-auth-token'] = sessionToken;

      if (showUserModal === 'new') {
        await axios.post('/api/users', userData, { headers });
      } else if (showUserModal) {
        await axios.put(`/api/users/${showUserModal.id}`, userData, { headers });
      }
      setShowUserModal(null);
      fetchData();
    } catch (err) {
      alert('Failed to save user');
    }
  };

  const handleDeleteUser = async (id: number) => {
    try {
      const headers: any = {};
      if (adminPassword) headers['x-admin-password'] = adminPassword;
      if (sessionToken) headers['x-auth-token'] = sessionToken;

      await axios.delete(`/api/users/${id}`, { headers });
      setShowDeleteConfirm(null);
      fetchData();
    } catch (err) {
      alert('Failed to delete user');
    }
  };

  const handleConnectGoogle = async () => {
    try {
      const origin = window.location.origin;
      const res = await axios.get(`/api/auth/google/url?origin=${encodeURIComponent(origin)}`);
      const { url } = res.data;
      
      const width = 600;
      const height = 700;
      const left = window.screen.width / 2 - width / 2;
      const top = window.screen.height / 2 - height / 2;
      
      const popup = window.open(
        url, 
        'google_oauth', 
        `width=${width},height=${height},left=${left},top=${top}`
      );

      if (!popup) {
        alert('Please allow popups to connect your Google account');
        return;
      }

      const handleMessage = (event: MessageEvent) => {
        // Verify origin for security
        if (event.origin !== window.location.origin) return;

        if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
          setSettings(prev => ({
            ...prev,
            googleAuthConnected: true,
            googleAuthEmail: event.data.user.email
          }));
          setTestStatus({ status: 'success', message: `Connected successfully as ${event.data.user.email}` });
          window.removeEventListener('message', handleMessage);
        } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
          setTestStatus({ status: 'error', message: event.data.error || 'Connection failed' });
          window.removeEventListener('message', handleMessage);
        }
      };

      window.addEventListener('message', handleMessage);
    } catch (err) {
      console.error('Failed to initiate Google connection:', err);
      alert('Failed to initiate Google connection. Please check Client ID/Secret.');
    }
  };

  const [oauthTestStatus, setOauthTestStatus] = useState<{ status: 'idle' | 'loading' | 'success' | 'error'; message?: string }>({ status: 'idle' });
  const [apiKeyTestStatus, setApiKeyTestStatus] = useState<{ status: 'idle' | 'loading' | 'success' | 'error'; message?: string }>({ status: 'idle' });

  const testIntegration = async (type: 'oauth' | 'apikey') => {
    const setStatus = type === 'oauth' ? setOauthTestStatus : setApiKeyTestStatus;
    setStatus({ status: 'loading' });
    
    try {
      const headers: any = {};
      if (adminPassword) headers['x-admin-password'] = adminPassword;
      if (sessionToken) headers['x-auth-token'] = sessionToken;
      
      const res = await axios.post('/api/test-integration', { type }, { headers });
      
      if (res.data.success) {
        setStatus({ status: 'success', message: res.data.message });
      } else {
        setStatus({ status: 'error', message: res.data.message });
      }
    } catch (err: any) {
      setStatus({ status: 'error', message: err.response?.data?.message || err.message || 'Test failed' });
    }
  };

  const handleExport = async () => {
    try {
      const headers: any = {};
      if (adminPassword) headers['x-admin-password'] = adminPassword;
      if (sessionToken) headers['x-auth-token'] = sessionToken;

      const types = Object.entries(backupOptions)
        .filter(([_, enabled]) => enabled)
        .map(([type]) => type)
        .join(',');

      const res = await axios.get(`/api/backup/export?types=${types}`, { headers });
      
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `officemap-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Failed to export backup');
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!confirm('Are you sure you want to restore from this backup? Selected data types will be overwritten.')) {
      e.target.value = '';
      return;
    }

    setSaving(true);
    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const content = JSON.parse(event.target?.result as string);
          const headers: any = {};
          if (adminPassword) headers['x-admin-password'] = adminPassword;
          if (sessionToken) headers['x-auth-token'] = sessionToken;

          const types = Object.entries(backupOptions)
            .filter(([_, enabled]) => enabled)
            .map(([type]) => type)
            .join(',');

          await axios.post(`/api/backup/import?types=${types}`, { data: content.data }, { headers });
          
          alert('System restored successfully! The page will now reload.');
          window.location.reload();
        } catch (err) {
          alert('Failed to import backup: Invalid file format');
          setSaving(false);
        }
      };
      reader.readAsText(file);
    } catch (err) {
      alert('Failed to read backup file');
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="animate-spin text-stone-400" size={32} />
      </div>
    );
  }

  return (
    <div className="flex flex-col md:flex-row h-full overflow-hidden" style={{ backgroundColor: 'var(--background-color)' }}>
      {/* Sidebar Menu */}
      <div className="w-full md:w-64 border-b md:border-b-0 md:border-r border-stone-200 flex flex-row md:flex-col overflow-x-auto md:overflow-visible" style={{ backgroundColor: 'var(--menu-item-color)' }}>
        <div className="p-4 md:p-6 border-r md:border-r-0 md:border-b border-stone-100 flex-shrink-0">
          <h2 className="text-lg md:text-xl font-bold text-stone-900 flex items-center gap-2">
            <Settings size={20} className="text-stone-400" />
            <span className="hidden md:inline">Settings</span>
          </h2>
        </div>
        <nav className="flex-1 p-2 md:p-4 flex md:flex-col gap-2 md:space-y-1 overflow-x-auto">
          <button
            onClick={() => handleSectionChange('general')}
            className={`flex-shrink-0 flex items-center gap-2 md:gap-3 px-3 md:px-4 py-2 md:py-3 rounded-xl text-xs md:text-sm font-bold transition-all cursor-pointer ${activeSection === 'general' ? 'shadow-lg shadow-stone-200' : 'hover:bg-stone-100'}`}
            style={{ 
              backgroundColor: activeSection === 'general' ? '#1c1917' : 'transparent',
              color: activeSection === 'general' ? '#ffffff' : 'var(--text-color)' 
            }}
          >
            <Monitor size={16} className="md:w-[18px] md:h-[18px]" />
            General
          </button>
          <button
            onClick={() => handleSectionChange('visual')}
            className={`flex-shrink-0 flex items-center gap-2 md:gap-3 px-3 md:px-4 py-2 md:py-3 rounded-xl text-xs md:text-sm font-bold transition-all cursor-pointer ${activeSection === 'visual' ? 'shadow-lg shadow-stone-200' : 'hover:bg-stone-100'}`}
            style={{ 
              backgroundColor: activeSection === 'visual' ? '#1c1917' : 'transparent',
              color: activeSection === 'visual' ? '#ffffff' : 'var(--text-color)' 
            }}
          >
            <Palette size={16} className="md:w-[18px] md:h-[18px]" />
            Visual
          </button>
          
          {loginMethod === 'password' && (
            <button
              onClick={() => handleSectionChange('integration')}
              className={`flex-shrink-0 flex items-center gap-2 md:gap-3 px-3 md:px-4 py-2 md:py-3 rounded-xl text-xs md:text-sm font-bold transition-all cursor-pointer ${activeSection === 'integration' ? 'shadow-lg shadow-stone-200' : 'hover:bg-stone-100'}`}
              style={{ 
                backgroundColor: activeSection === 'integration' ? '#1c1917' : 'transparent',
                color: activeSection === 'integration' ? '#ffffff' : 'var(--text-color)' 
              }}
            >
              <Share2 size={16} className="md:w-[18px] md:h-[18px]" />
              Integration
            </button>
          )}

          <button
            onClick={() => handleSectionChange('private')}
            className={`flex-shrink-0 flex items-center gap-2 md:gap-3 px-3 md:px-4 py-2 md:py-3 rounded-xl text-xs md:text-sm font-bold transition-all cursor-pointer ${activeSection === 'private' ? 'shadow-lg shadow-stone-200' : 'hover:bg-stone-100'}`}
            style={{ 
              backgroundColor: activeSection === 'private' ? '#1c1917' : 'transparent',
              color: activeSection === 'private' ? '#ffffff' : 'var(--text-color)' 
            }}
          >
            <Lock size={16} className="md:w-[18px] md:h-[18px]" />
            Private
          </button>
          <button
            onClick={() => handleSectionChange('backup')}
            className={`flex-shrink-0 flex items-center gap-2 md:gap-3 px-3 md:px-4 py-2 md:py-3 rounded-xl text-xs md:text-sm font-bold transition-all cursor-pointer ${activeSection === 'backup' ? 'shadow-lg shadow-stone-200' : 'hover:bg-stone-100'}`}
            style={{ 
              backgroundColor: activeSection === 'backup' ? '#1c1917' : 'transparent',
              color: activeSection === 'backup' ? '#ffffff' : 'var(--text-color)' 
            }}
          >
            <History size={16} className="md:w-[18px] md:h-[18px]" />
            Backup
          </button>
          <button
            onClick={() => handleSectionChange('log')}
            className={`flex-shrink-0 flex items-center gap-2 md:gap-3 px-3 md:px-4 py-2 md:py-3 rounded-xl text-xs md:text-sm font-bold transition-all cursor-pointer ${activeSection === 'log' ? 'shadow-lg shadow-stone-200' : 'hover:bg-stone-100'}`}
            style={{ 
              backgroundColor: activeSection === 'log' ? '#1c1917' : 'transparent',
              color: activeSection === 'log' ? '#ffffff' : 'var(--text-color)' 
            }}
          >
            <Database size={16} className="md:w-[18px] md:h-[18px]" />
            Log
          </button>
        </nav>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-4 md:p-8">
        <div className="max-w-4xl mx-auto space-y-8">
          
          {/* General Section */}
          {activeSection === 'general' && (
            <div className="space-y-8 animate-in fade-in slide-in-from-right-4">
              <div className="space-y-6">
                <h3 className="text-lg font-bold text-stone-900 border-b border-stone-200 pb-2">Main Settings</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* System Status */}
                  <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-stone-900">System Status</h4>
                      <p className="text-xs text-stone-500">Enable or disable the entire system.</p>
                    </div>
                    <button
                      onClick={() => setSettings({ ...settings, systemEnabled: !settings.systemEnabled })}
                      className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer`}
                      style={{ backgroundColor: settings.systemEnabled ? '#10b981' : '#d6d3d1' }}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.systemEnabled ? 'left-7' : 'left-1'}`} />
                    </button>
                  </div>

                  {/* App URL */}
                  <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex flex-col gap-4">
                    <div>
                      <h4 className="font-bold text-stone-900">Application URL</h4>
                      <p className="text-xs text-stone-500">
                        Override the automatically detected URL. Useful if running behind a proxy or tunnel.
                        Leave empty to auto-detect.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Globe size={16} className="text-stone-400" />
                      <input
                        type="text"
                        placeholder="https://your-app-url.com"
                        className="flex-1 px-4 py-2 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-stone-900 transition-all text-sm"
                        value={settings.appUrl || ''}
                        onChange={e => setSettings({ ...settings, appUrl: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Private Mode */}
                  <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-stone-900">Private Mode</h4>
                      <p className="text-xs text-stone-500">Require login to view map.</p>
                    </div>
                    <button
                      onClick={() => setSettings({ ...settings, isPrivate: !settings.isPrivate })}
                      className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer`}
                      style={{ backgroundColor: settings.isPrivate ? '#1c1917' : '#d6d3d1' }}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.isPrivate ? 'left-7' : 'left-1'}`} />
                    </button>
                  </div>

                  {/* IP Whitelist */}
                  <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-stone-900">IP Whitelist</h4>
                      <p className="text-xs text-stone-500">Limit access to specific IPs.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setSettings({ ...settings, ipWhitelistEnabled: !settings.ipWhitelistEnabled })}
                        className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer`}
                        style={{ backgroundColor: settings.ipWhitelistEnabled ? '#3b82f6' : '#d6d3d1' }}
                      >
                        <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.ipWhitelistEnabled ? 'left-7' : 'left-1'}`} />
                      </button>
                      <button onClick={() => setShowIpModal('whitelist')} className="p-2 hover:bg-stone-100 rounded-lg text-stone-400 hover:text-stone-900 transition-colors cursor-pointer">
                        <Edit2 size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Blacklist */}
                  <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-stone-900">Blacklist</h4>
                      <p className="text-xs text-stone-500">Block specific IPs or ranges.</p>
                    </div>
                    <button onClick={() => setShowIpModal('blacklist')} className="p-2 hover:bg-stone-100 rounded-lg text-stone-400 hover:text-stone-900 transition-colors cursor-pointer">
                      <ShieldAlert size={18} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={handleSaveSettings}
                  disabled={saving}
                  className={`flex items-center gap-2 px-8 py-3 rounded-2xl font-bold transition-all shadow-lg cursor-pointer`}
                  style={{ 
                    backgroundColor: saveSuccess ? '#059669' : '#1c1917',
                    color: '#ffffff'
                  }}
                >
                  {saving ? <Loader2 size={20} className="animate-spin" /> : saveSuccess ? <Check size={20} /> : <Save size={20} />}
                  <span>{saveSuccess ? 'Changes Saved' : 'Save Changes'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Visual Section */}
          {activeSection === 'visual' && (
            <div className="space-y-8 animate-in fade-in slide-in-from-right-4">
              <div className="space-y-6">
                <h3 className="text-lg font-bold text-stone-900 border-b border-stone-200 pb-2">Visual Settings</h3>
                <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-sm space-y-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* Logo */}
                    <div className="space-y-4">
                      <label className="text-xs font-bold text-stone-500 uppercase tracking-wider flex items-center gap-2">
                        <ImageIcon size={14} /> Logo
                      </label>
                      <div className="flex items-center gap-4">
                        <div className="w-20 h-20 bg-stone-100 rounded-2xl border-2 border-dashed border-stone-200 flex items-center justify-center overflow-hidden">
                          {settings.logoUrl ? (
                            <img src={settings.logoUrl} className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon className="text-stone-300" size={32} />
                          )}
                        </div>
                        <div className="space-y-2">
                          <label className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all cursor-pointer inline-block">
                            Upload Logo
                            <input type="file" className="hidden" accept="image/*" onChange={handleLogoUpload} />
                          </label>
                          <button 
                            onClick={() => {
                              setSettings({ ...settings, logoUrl: undefined });
                              // Also trigger save to remove it from DB
                              const headers: any = {};
                              if (adminPassword) headers['x-admin-password'] = adminPassword;
                              if (sessionToken) headers['x-auth-token'] = sessionToken;
                              
                              axios.post('/api/settings', { key: 'logo_url', value: '' }, { headers });
                            }}
                            className="block text-[10px] text-stone-400 hover:text-red-500 font-bold uppercase tracking-wider"
                          >
                            Reset to Default
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* Title */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-stone-500 uppercase tracking-wider flex items-center gap-2">
                        <Type size={14} /> Title
                      </label>
                      <input
                        type="text"
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-stone-900 transition-all font-bold"
                        value={settings.siteTitle}
                        onChange={e => setSettings({ ...settings, siteTitle: e.target.value })}
                      />
                    </div>

                    {/* Subtitle */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-stone-500 uppercase tracking-wider flex items-center gap-2">
                        <Type size={14} /> Subtitle
                      </label>
                      <input
                        type="text"
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-stone-900 transition-all"
                        value={settings.siteSubtitle}
                        onChange={e => setSettings({ ...settings, siteSubtitle: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={handleSaveSettings}
                  disabled={saving}
                  className={`flex items-center gap-2 px-8 py-3 rounded-2xl font-bold transition-all shadow-lg ${saveSuccess ? 'bg-emerald-600 text-white' : 'bg-stone-900 text-white hover:bg-stone-800'}`}
                >
                  {saving ? <Loader2 size={20} className="animate-spin" /> : saveSuccess ? <Check size={20} /> : <Save size={20} />}
                  <span>{saveSuccess ? 'Changes Saved' : 'Save Changes'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Integration Section */}
          {activeSection === 'integration' && (
            <div className="space-y-8 animate-in fade-in slide-in-from-right-4">
              
              {/* OAuth2 Section */}
              <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-sm space-y-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600 shrink-0">
                    <ShieldCheck size={24} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-stone-900">Google OAuth2 (Recommended)</h3>
                    <p className="text-sm text-stone-500">Securely connect to Google Sheets and authorize users. Required for private sheets.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Client ID</label>
                    <input
                      type="text"
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-blue-500 transition-all font-mono text-xs"
                      value={settings.googleOauthClientId || ''}
                      onChange={e => setSettings({ ...settings, googleOauthClientId: e.target.value })}
                      placeholder="apps.googleusercontent.com"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Client Secret</label>
                    <input
                      type="password"
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-blue-500 transition-all font-mono text-xs"
                      value={settings.googleOauthClientSecret || ''}
                      onChange={e => setSettings({ ...settings, googleOauthClientSecret: e.target.value })}
                      placeholder="••••••••••••••••••••"
                    />
                  </div>
                </div>

                <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 text-sm space-y-3">
                  <h5 className="font-bold text-blue-900 flex items-center gap-2">
                    <AlertCircle size={16} />
                    Setup Instructions
                  </h5>
                  <ol className="list-decimal list-inside space-y-1 text-blue-800 opacity-90">
                    <li>Go to <a href="https://console.cloud.google.com/apis/credentials" target="_blank" className="underline font-bold hover:text-blue-950">Google Cloud Console</a>.</li>
                    <li>Create a new project (or select existing).</li>
                    <li>Enable <strong>Google Sheets API</strong> and <strong>Google Drive API</strong>.</li>
                    <li>Go to <strong>Credentials</strong> → <strong>Create Credentials</strong> → <strong>OAuth client ID</strong>.</li>
                    <li>Select <strong>Web application</strong>.</li>
                    <li>Add the <strong>Authorized Redirect URI</strong> below.</li>
                    <li>Copy the <strong>Client ID</strong> and <strong>Client Secret</strong> into the fields above.</li>
                  </ol>
                  <div className="mt-2">
                    <p className="font-bold text-blue-900 text-xs uppercase tracking-wider mb-1">Authorized Redirect URI</p>
                    <code className="block p-3 bg-white rounded border border-blue-200 font-mono text-xs break-all text-blue-900 select-all">
                      {window.location.origin}/api/auth/google/callback
                    </code>
                  </div>
                </div>

                <div className="pt-4 border-t border-stone-100 flex flex-col md:flex-row items-center justify-between gap-4">
                  {settings.googleAuthConnected ? (
                    <div className="flex items-center gap-4 w-full md:w-auto">
                      <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-100 w-full md:w-auto">
                        <Check size={16} />
                        <span className="text-sm font-bold">
                          {settings.googleAuthEmail ? `Connected as ${settings.googleAuthEmail}` : 'Connected'}
                        </span>
                      </div>
                      <button
                        onClick={handleConnectGoogle}
                        className="px-4 py-2 text-stone-500 hover:text-stone-900 text-sm font-medium underline"
                      >
                        Reconnect
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={handleConnectGoogle}
                      disabled={!settings.googleOauthClientId || !settings.googleOauthClientSecret}
                      className="w-full md:w-auto px-6 py-3 bg-stone-900 text-white rounded-xl font-bold hover:bg-stone-800 transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <img src="https://www.google.com/favicon.ico" className="w-4 h-4" alt="Google" />
                      Connect Google Account
                    </button>
                  )}

                  <button
                    onClick={() => testIntegration('oauth')}
                    disabled={oauthTestStatus.status === 'loading'}
                    className="w-full md:w-auto px-6 py-3 bg-white border border-stone-200 text-stone-700 rounded-xl font-bold hover:bg-stone-50 transition-all flex items-center justify-center gap-2"
                  >
                    {oauthTestStatus.status === 'loading' ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                    Test OAuth
                  </button>
                </div>
                
                {/* OAuth Test Result */}
                {oauthTestStatus.status !== 'idle' && (
                  <div className={`p-4 rounded-xl text-sm flex items-start gap-3 ${oauthTestStatus.status === 'success' ? 'bg-emerald-50 text-emerald-900 border border-emerald-100' : 'bg-red-50 text-red-900 border border-red-100'}`}>
                    {oauthTestStatus.status === 'success' ? <CheckCircle2 size={18} className="mt-0.5 text-emerald-600" /> : <XCircle size={18} className="mt-0.5 text-red-600" />}
                    <div>
                      <p className="font-bold">{oauthTestStatus.status === 'success' ? 'OAuth Valid' : 'OAuth Error'}</p>
                      <p className="opacity-80">{oauthTestStatus.message}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* API Key Section */}
              <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-sm space-y-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-orange-50 rounded-2xl flex items-center justify-center text-orange-600 shrink-0">
                    <Key size={24} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-stone-900">Google API Key (Legacy)</h3>
                    <p className="text-sm text-stone-500">Alternative method for public sheets only. Less secure than OAuth2.</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">API Key</label>
                  <input
                    type="password"
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-orange-500 transition-all font-mono text-sm"
                    value={settings.googleApiKey || ''}
                    onChange={e => setSettings({ ...settings, googleApiKey: e.target.value })}
                    placeholder="AIzaSy..."
                  />
                </div>

                <div className="bg-orange-50 p-4 rounded-xl border border-orange-100 text-sm space-y-2">
                  <p className="font-bold text-orange-900">Setup Instructions</p>
                  <p className="text-orange-800 opacity-80">
                    1. Go to <a href="https://console.cloud.google.com/apis/credentials" target="_blank" className="underline font-bold">Google Cloud Console</a>.<br/>
                    2. Create an API Key.<br/>
                    3. Enable "Google Sheets API" for your project.<br/>
                    4. Paste the key above.
                  </p>
                </div>

                <div className="pt-4 border-t border-stone-100 flex justify-end">
                   <button
                    onClick={() => testIntegration('apikey')}
                    disabled={apiKeyTestStatus.status === 'loading'}
                    className="w-full md:w-auto px-6 py-3 bg-white border border-stone-200 text-stone-700 rounded-xl font-bold hover:bg-stone-50 transition-all flex items-center justify-center gap-2"
                  >
                    {apiKeyTestStatus.status === 'loading' ? <Loader2 size={16} className="animate-spin" /> : <Key size={16} />}
                    Test API Key
                  </button>
                </div>

                {/* API Key Test Result */}
                {apiKeyTestStatus.status !== 'idle' && (
                  <div className={`p-4 rounded-xl text-sm flex items-start gap-3 ${apiKeyTestStatus.status === 'success' ? 'bg-emerald-50 text-emerald-900 border border-emerald-100' : 'bg-red-50 text-red-900 border border-red-100'}`}>
                    {apiKeyTestStatus.status === 'success' ? <CheckCircle2 size={18} className="mt-0.5 text-emerald-600" /> : <XCircle size={18} className="mt-0.5 text-red-600" />}
                    <div>
                      <p className="font-bold">{apiKeyTestStatus.status === 'success' ? 'API Key Valid' : 'API Key Error'}</p>
                      <p className="opacity-80">{apiKeyTestStatus.message}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  onClick={handleSaveSettings}
                  disabled={saving}
                  className={`flex items-center gap-2 px-8 py-3 rounded-2xl font-bold transition-all shadow-lg ${saveSuccess ? 'bg-emerald-600 text-white' : 'bg-stone-900 text-white hover:bg-stone-800'}`}
                >
                  {saving ? <Loader2 size={20} className="animate-spin" /> : saveSuccess ? <Check size={20} /> : <Save size={20} />}
                  <span>{saveSuccess ? 'Changes Saved' : 'Save Changes'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Private Section */}
          {activeSection === 'private' && (
            <div className="space-y-8 animate-in fade-in slide-in-from-right-4">
              
              {/* Login Methods */}
              <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600 shrink-0">
                    <ShieldCheck size={24} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-stone-900">Login Methods</h3>
                    <p className="text-sm text-stone-500">Configure how users can access the system.</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 bg-stone-50 rounded-xl">
                    <div>
                      <h4 className="font-bold text-stone-900">Google Authentication</h4>
                      <p className="text-xs text-stone-500">Allow users to login with Google.</p>
                    </div>
                    <button
                      onClick={() => setSettings({ ...settings, googleAuthEnabled: !settings.googleAuthEnabled })}
                      className={`w-12 h-6 rounded-full transition-colors relative ${settings.googleAuthEnabled ? 'bg-blue-500' : 'bg-stone-300'}`}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.googleAuthEnabled ? 'left-7' : 'left-1'}`} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-4 bg-stone-50 rounded-xl">
                    <div>
                      <h4 className="font-bold text-stone-900">Local Login</h4>
                      <p className="text-xs text-stone-500">Allow users to login with email and password.</p>
                    </div>
                    <button
                      onClick={() => setSettings({ ...settings, localLoginEnabled: !settings.localLoginEnabled })}
                      className={`w-12 h-6 rounded-full transition-colors relative ${settings.localLoginEnabled ? 'bg-stone-900' : 'bg-stone-300'}`}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.localLoginEnabled ? 'left-7' : 'left-1'}`} />
                    </button>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className={`flex items-center gap-2 px-6 py-2 rounded-xl font-bold transition-all shadow-md ${saveSuccess ? 'bg-emerald-600 text-white' : 'bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50'}`}
                    >
                      {saving ? <Loader2 size={16} className="animate-spin" /> : saveSuccess ? <Check size={16} /> : <Save size={16} />}
                      <span>Save Changes</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Users Block */}
              <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
                <div className="p-8 border-b border-stone-100 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600">
                      <Users size={24} />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-stone-900">Users</h3>
                      <p className="text-sm text-stone-500">Manage authorized users and their permissions.</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowUserModal('new')}
                    className="flex items-center gap-2 px-6 py-3 bg-stone-900 text-white rounded-2xl font-bold hover:bg-stone-800 transition-all shadow-lg"
                  >
                    <UserPlus size={20} />
                    Add User
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-stone-50 text-[10px] font-bold text-stone-400 uppercase tracking-widest">
                      <tr>
                        <th className="px-8 py-4">Email Address</th>
                        <th className="px-8 py-4">Status</th>
                        <th className="px-8 py-4">Last Login</th>
                        <th className="px-8 py-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {users.map(user => (
                        <tr key={user.id} className="hover:bg-stone-50 transition-colors group">
                          <td className="px-8 py-5">
                            <span className="text-sm font-bold text-stone-900">{user.email}</span>
                          </td>
                          <td className="px-8 py-5">
                            <div className="flex items-center gap-3">
                              <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${user.isAdmin ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-100 text-stone-400'}`}>
                                {user.isAdmin ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                                Admin
                              </div>
                              <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${user.isEditor ? 'bg-amber-100 text-amber-700' : 'bg-stone-100 text-stone-400'}`}>
                                {user.isEditor ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                                Editor
                              </div>
                              <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${user.isUser ? 'bg-blue-100 text-blue-700' : 'bg-stone-100 text-stone-400'}`}>
                                {user.isUser ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                                User
                              </div>
                            </div>
                          </td>
                          <td className="px-8 py-5">
                            <div className="flex items-center gap-2 text-stone-400 text-xs">
                              <Clock size={14} />
                              {user.lastLogin ? new Date(user.lastLogin).toLocaleString() : 'Never'}
                            </div>
                          </td>
                          <td className="px-8 py-5 text-right">
                            <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button 
                                onClick={() => setShowUserModal(user)}
                                className="p-2 hover:bg-white rounded-xl text-stone-400 hover:text-stone-900 transition-colors shadow-sm"
                              >
                                <Edit2 size={16} />
                              </button>
                              <button 
                                onClick={() => setShowDeleteConfirm(user.id)}
                                className="p-2 hover:bg-white rounded-xl text-stone-400 hover:text-red-600 transition-colors shadow-sm"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {users.length === 0 && (
                    <div className="p-12 text-center text-stone-400 italic">
                      No users configured.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          {/* Log Section */}
          {activeSection === 'log' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
              <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
                <div className="p-8 border-b border-stone-100 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-stone-50 rounded-2xl flex items-center justify-center text-stone-600">
                      <Database size={24} />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-stone-900">System Logs</h3>
                      <p className="text-sm text-stone-500">Track all user actions and system events for the last month.</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select 
                      value={logLimit} 
                      onChange={e => {
                        setLogLimit(Number(e.target.value));
                        setLogPage(1);
                      }}
                      className="px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold"
                    >
                      <option value={50}>50 per page</option>
                      <option value={100}>100 per page</option>
                      <option value={200}>200 per page</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-stone-50 text-[10px] font-bold text-stone-400 uppercase tracking-widest">
                      <tr>
                        <th className="px-8 py-4">Timestamp</th>
                        <th className="px-8 py-4">User</th>
                        <th className="px-8 py-4">Action</th>
                        <th className="px-8 py-4">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {logs.map(log => (
                        <tr key={log.id} className="hover:bg-stone-50 transition-colors">
                          <td className="px-8 py-4 text-xs text-stone-500 whitespace-nowrap">
                            {new Date(log.timestamp).toLocaleString()}
                          </td>
                          <td className="px-8 py-4 text-xs font-bold text-stone-900">
                            {log.user_email || 'System'}
                          </td>
                          <td className="px-8 py-4">
                            <span className="px-2 py-1 bg-stone-100 text-stone-600 rounded text-[10px] font-bold uppercase tracking-wider">
                              {log.action}
                            </span>
                          </td>
                          <td className="px-8 py-4 text-xs text-stone-600">
                            {log.details}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {logs.length === 0 && (
                    <div className="p-12 text-center text-stone-400 italic">
                      No logs found.
                    </div>
                  )}
                </div>

                {logTotal > logLimit && (
                  <div className="p-4 border-t border-stone-100 bg-stone-50 flex items-center justify-between">
                    <span className="text-xs text-stone-500">
                      Showing {(logPage - 1) * logLimit + 1} to {Math.min(logPage * logLimit, logTotal)} of {logTotal} entries
                    </span>
                    <div className="flex items-center gap-2">
                      <button 
                        disabled={logPage === 1}
                        onClick={() => setLogPage(p => p - 1)}
                        className="p-2 hover:bg-white rounded-lg text-stone-400 hover:text-stone-900 disabled:opacity-30 transition-all"
                      >
                        <ChevronRight size={16} className="rotate-180" />
                      </button>
                      <span className="text-xs font-bold text-stone-900">{logPage}</span>
                      <button 
                        disabled={logPage * logLimit >= logTotal}
                        onClick={() => setLogPage(p => p + 1)}
                        className="p-2 hover:bg-white rounded-lg text-stone-400 hover:text-stone-900 disabled:opacity-30 transition-all"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          {activeSection === 'backup' && (
            <div className="space-y-8 animate-in fade-in slide-in-from-right-4">
              <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-sm space-y-8">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-600">
                    <History size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-stone-900">Backup & Restore</h3>
                    <p className="text-sm text-stone-500">Export your entire system configuration or restore from a previous backup.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Export */}
                  <div className="p-6 bg-stone-50 rounded-2xl border border-stone-100 space-y-4">
                    <div className="flex items-center gap-3 text-stone-900">
                      <Download size={20} className="text-stone-400" />
                      <h4 className="font-bold">Export Backup</h4>
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs text-stone-500 font-bold uppercase tracking-wider">Select Data to Export</p>
                      <div className="grid grid-cols-2 gap-2">
                        {Object.entries(backupOptions).map(([key, enabled]) => (
                          <label key={key} className="flex items-center gap-2 p-2 bg-white rounded-lg border border-stone-200 cursor-pointer hover:bg-stone-50">
                            <input 
                              type="checkbox" 
                              checked={enabled} 
                              onChange={() => setBackupOptions(prev => ({ ...prev, [key as keyof typeof backupOptions]: !prev[key as keyof typeof backupOptions] }))}
                              className="w-4 h-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                            />
                            <span className="text-[10px] font-bold text-stone-600 capitalize">{key.replace(/([A-Z])/g, ' $1')}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    <button
                      onClick={handleExport}
                      className="w-full py-3 bg-stone-900 text-white rounded-xl font-bold hover:bg-stone-800 transition-all flex items-center justify-center gap-2"
                    >
                      <Download size={18} />
                      Download Backup
                    </button>
                  </div>

                  {/* Import */}
                  <div className="p-6 bg-stone-50 rounded-2xl border border-stone-100 space-y-4">
                    <div className="flex items-center gap-3 text-stone-900">
                      <Upload size={20} className="text-stone-400" />
                      <h4 className="font-bold">Restore System</h4>
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs text-stone-500 font-bold uppercase tracking-wider">Select Data to Restore</p>
                      <div className="grid grid-cols-2 gap-2">
                        {Object.entries(backupOptions).map(([key, enabled]) => (
                          <label key={key} className="flex items-center gap-2 p-2 bg-white rounded-lg border border-stone-200 cursor-pointer hover:bg-stone-50">
                            <input 
                              type="checkbox" 
                              checked={enabled} 
                              onChange={() => setBackupOptions(prev => ({ ...prev, [key as keyof typeof backupOptions]: !prev[key as keyof typeof backupOptions] }))}
                              className="w-4 h-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                            />
                            <span className="text-[10px] font-bold text-stone-600 capitalize">{key.replace(/([A-Z])/g, ' $1')}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    <label className="block">
                      <div className="w-full py-3 bg-white border-2 border-dashed border-stone-200 text-stone-600 rounded-xl font-bold hover:border-stone-900 hover:text-stone-900 transition-all flex items-center justify-center gap-2 cursor-pointer">
                        {saving ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}
                        {saving ? 'Restoring...' : 'Upload & Restore'}
                      </div>
                      <input
                        type="file"
                        accept=".json"
                        className="hidden"
                        onChange={handleImport}
                        disabled={saving}
                      />
                    </label>
                  </div>
                </div>

                <div className="p-4 bg-amber-50 rounded-xl border border-amber-100 flex items-start gap-3">
                  <AlertCircle size={18} className="text-amber-600 mt-0.5" />
                  <div className="text-xs text-amber-800 leading-relaxed">
                    <p className="font-bold mb-1">Important Note</p>
                    <p className="opacity-80">
                      The backup file contains sensitive information including system settings and user emails. Keep it in a secure location. 
                      Uploaded images (floor backgrounds) are not included in the JSON backup and must be re-uploaded if the server storage is cleared.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* IP Modal */}
      <AnimatePresence>
        {showIpModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            >
              <div className="p-6 border-b border-stone-100 flex items-center justify-between bg-stone-50">
                <h3 className="font-bold text-stone-900 flex items-center gap-2">
                  <ShieldCheck size={20} className={showIpModal === 'whitelist' ? 'text-blue-600' : 'text-red-600'} />
                  {showIpModal === 'whitelist' ? 'IP Whitelist' : 'IP Blacklist'}
                </h3>
                <button onClick={() => setShowIpModal(null)} className="p-2 hover:bg-stone-200 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Add IP or Range (e.g. 192.168.1.*)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      id="newIp"
                      className="flex-1 px-4 py-2 bg-stone-100 border-none rounded-lg text-sm font-mono"
                      placeholder="0.0.0.0"
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          const input = e.currentTarget;
                          const val = input.value.trim();
                          if (val) {
                            const key = showIpModal === 'whitelist' ? 'ipWhitelist' : 'ipBlacklist';
                            setSettings({ ...settings, [key]: [...settings[key], val] });
                            input.value = '';
                          }
                        }
                      }}
                    />
                    <button 
                      onClick={() => {
                        const input = document.getElementById('newIp') as HTMLInputElement;
                        const val = input.value.trim();
                        if (val) {
                          const key = showIpModal === 'whitelist' ? 'ipWhitelist' : 'ipBlacklist';
                          setSettings({ ...settings, [key]: [...settings[key], val] });
                          input.value = '';
                        }
                      }}
                      className="px-4 py-2 bg-stone-900 text-white rounded-lg text-xs font-bold"
                    >
                      Add
                    </button>
                  </div>
                </div>
                <div className="max-h-64 overflow-y-auto space-y-2">
                  {(showIpModal === 'whitelist' ? settings.ipWhitelist : settings.ipBlacklist).map((ip, i) => (
                    <div key={i} className="flex items-center justify-between p-3 bg-stone-50 rounded-lg border border-stone-100">
                      <span className="text-sm font-mono text-stone-700">{ip}</span>
                      <button 
                        onClick={() => {
                          const key = showIpModal === 'whitelist' ? 'ipWhitelist' : 'ipBlacklist';
                          setSettings({ ...settings, [key]: settings[key].filter((_, idx) => idx !== i) });
                        }}
                        className="p-1 hover:bg-white rounded text-stone-400 hover:text-red-500 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="p-4 border-t border-stone-100 bg-stone-50 flex justify-end">
                <button onClick={() => setShowIpModal(null)} className="px-6 py-2 bg-stone-900 text-white rounded-xl font-bold text-xs">Done</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* User Modal */}
      <AnimatePresence>
        {showUserModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            >
              <div className="p-6 border-b border-stone-100 flex items-center justify-between bg-stone-50">
                <h3 className="font-bold text-stone-900 flex items-center gap-2">
                  <UserPlus size={20} className="text-emerald-600" />
                  {showUserModal === 'new' ? 'Add New User' : 'Edit User'}
                </h3>
                <button onClick={() => setShowUserModal(null)} className="p-2 hover:bg-stone-200 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>
              <form 
                onSubmit={e => {
                  e.preventDefault();
                  const formData = new FormData(e.currentTarget);
                  const email = formData.get('email') as string;
                  const isAdmin = formData.get('isAdmin') === 'on';
                  const isEditor = formData.get('isEditor') === 'on';
                  const isUser = formData.get('isUser') === 'on';
                  const password = formData.get('password') as string;
                  handleUserAction({ email, isAdmin, isEditor, isUser, password });
                }}
                className="p-6 space-y-6"
              >
                <div className="space-y-2">
                  <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Email Address</label>
                  <input
                    name="email"
                    type="email"
                    required
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-stone-900 transition-all"
                    defaultValue={showUserModal !== 'new' ? showUserModal.email : ''}
                    placeholder="user@example.com"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Password (Optional)</label>
                  <input
                    name="password"
                    type="password"
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-stone-900 transition-all"
                    placeholder="Leave empty to keep unchanged"
                  />
                </div>
                <div className="space-y-4">
                  <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Permissions</label>
                  <div className="flex flex-col gap-3">
                    <label className="flex items-center gap-3 p-4 bg-stone-50 rounded-2xl border border-stone-100 cursor-pointer hover:bg-stone-100 transition-colors">
                      <input 
                        type="checkbox" 
                        name="isUser" 
                        className="w-5 h-5 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                        defaultChecked={showUserModal !== 'new' ? showUserModal.isUser : true}
                      />
                      <div>
                        <p className="text-sm font-bold text-stone-900">User Access</p>
                        <p className="text-[10px] text-stone-500">Can view the interactive map.</p>
                      </div>
                    </label>
                    <label className="flex items-center gap-3 p-4 bg-stone-50 rounded-2xl border border-stone-100 cursor-pointer hover:bg-stone-100 transition-colors">
                      <input 
                        type="checkbox" 
                        name="isEditor" 
                        className="w-5 h-5 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                        defaultChecked={showUserModal !== 'new' ? showUserModal.isEditor : false}
                        onChange={e => {
                          if (e.target.checked) {
                            const userCheckbox = document.querySelector('input[name="isUser"]') as HTMLInputElement;
                            if (userCheckbox) userCheckbox.checked = true;
                          }
                        }}
                      />
                      <div>
                        <p className="text-sm font-bold text-stone-900">Editor Access</p>
                        <p className="text-[10px] text-stone-500">Can manage maps and floors, but no object creation or settings.</p>
                      </div>
                    </label>
                    <label className="flex items-center gap-3 p-4 bg-stone-50 rounded-2xl border border-stone-100 cursor-pointer hover:bg-stone-100 transition-colors">
                      <input 
                        type="checkbox" 
                        name="isAdmin" 
                        className="w-5 h-5 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                        defaultChecked={showUserModal !== 'new' ? showUserModal.isAdmin : false}
                        onChange={e => {
                          if (e.target.checked) {
                            const userCheckbox = document.querySelector('input[name="isUser"]') as HTMLInputElement;
                            const editorCheckbox = document.querySelector('input[name="isEditor"]') as HTMLInputElement;
                            if (userCheckbox) userCheckbox.checked = true;
                            if (editorCheckbox) editorCheckbox.checked = true;
                          }
                        }}
                      />
                      <div>
                        <p className="text-sm font-bold text-stone-900">Admin Access</p>
                        <p className="text-[10px] text-stone-500">Full access to Edit Mode and Settings.</p>
                      </div>
                    </label>
                  </div>
                </div>
                <div className="flex gap-3 pt-4">
                  <button type="button" onClick={() => setShowUserModal(null)} className="flex-1 px-6 py-3 border border-stone-200 text-stone-600 rounded-xl font-bold hover:bg-stone-50 transition-all">Cancel</button>
                  <button type="submit" className="flex-1 px-6 py-3 bg-stone-900 text-white rounded-xl font-bold hover:bg-stone-800 transition-all shadow-lg">Save User</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirm */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden p-8 text-center"
            >
              <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <AlertCircle size={32} />
              </div>
              <h3 className="text-xl font-bold text-stone-900 mb-2">Remove User?</h3>
              <p className="text-stone-500 text-sm mb-8">This user will lose all access to the system. This action cannot be undone.</p>
              <div className="flex gap-3">
                <button onClick={() => setShowDeleteConfirm(null)} className="flex-1 px-6 py-3 border border-stone-200 text-stone-600 rounded-xl font-bold hover:bg-stone-50 transition-all">Cancel</button>
                <button onClick={() => handleDeleteUser(showDeleteConfirm)} className="flex-1 px-6 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-all shadow-lg">Remove</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Internal Navigation Confirmation */}
      <AnimatePresence>
        {showInternalConfirm && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden p-6 text-center"
            >
              <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle size={24} />
              </div>
              <h3 className="text-lg font-bold text-stone-900 mb-2">Unsaved Settings</h3>
              <p className="text-stone-500 text-sm mb-6">
                You have unsaved settings in this section. Are you sure you want to switch sections? Your changes will be lost.
              </p>
              <div className="flex flex-col gap-2">
                <button 
                  onClick={() => setShowInternalConfirm(false)} 
                  className="w-full px-4 py-2 bg-stone-900 text-white rounded-lg font-bold hover:bg-stone-800 transition-colors"
                >
                  Stay to save
                </button>
                <button 
                  onClick={confirmSectionChange} 
                  className="w-full px-4 py-2 border border-stone-200 text-red-600 rounded-lg font-bold hover:bg-red-50 transition-colors"
                >
                  Discard changes
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
