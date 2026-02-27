import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { 
  Key, Lock, Save, CheckCircle2, XCircle, Loader2, Database, Globe, ShieldCheck, 
  Settings, Share2, UserCheck, Plus, Trash2, Edit2, AlertCircle, Palette, 
  Type, Image as ImageIcon, ShieldAlert, Monitor, UserPlus, Users, Clock,
  Check, X, Download, Upload, History
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserAccount, SystemSettings } from '../types';

interface SettingsPageProps {
  adminPassword?: string;
  loginMethod: 'password' | 'oauth';
  onSettingsUpdate?: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ adminPassword, loginMethod, onSettingsUpdate }) => {
  const [activeSection, setActiveSection] = useState<'general' | 'visual' | 'integration' | 'private' | 'backup'>('general');
  const [settings, setSettings] = useState<SystemSettings>({
    systemEnabled: true,
    ipWhitelistEnabled: false,
    ipWhitelist: [],
    ipBlacklist: [],
    isPrivate: false,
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
      const headers = adminPassword ? { 'x-admin-password': adminPassword } : {};
      const [settingsRes, usersRes] = await Promise.all([
        axios.get('/api/settings', { headers }),
        axios.get('/api/users', { headers })
      ]);
      
      const s = settingsRes.data;
      setSettings({
        systemEnabled: s.system_enabled === 'true',
        ipWhitelistEnabled: s.ip_whitelist_enabled === 'true',
        ipWhitelist: JSON.parse(s.ip_whitelist || '[]'),
        ipBlacklist: JSON.parse(s.ip_blacklist || '[]'),
        isPrivate: s.is_private === 'true',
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
        googleOauthClientSecret: s.google_oauth_client_secret
      });
      
      setUsers(usersRes.data);
    } catch (err) {
      console.error('Failed to fetch settings', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const headers = adminPassword ? { 'x-admin-password': adminPassword } : {};
      const payload = [
        { key: 'system_enabled', value: String(settings.systemEnabled) },
        { key: 'ip_whitelist_enabled', value: String(settings.ipWhitelistEnabled) },
        { key: 'ip_whitelist', value: JSON.stringify(settings.ipWhitelist) },
        { key: 'ip_blacklist', value: JSON.stringify(settings.ipBlacklist) },
        { key: 'is_private', value: String(settings.isPrivate) },
        { key: 'site_title', value: settings.siteTitle },
        { key: 'site_subtitle', value: settings.siteSubtitle },
        { key: 'theme_colors', value: JSON.stringify(settings.themeColors) },
        { key: 'logo_url', value: settings.logoUrl || '' },
        { key: 'google_api_key', value: settings.googleApiKey || '' },
        { key: 'google_oauth_client_id', value: settings.googleOauthClientId || '' },
        { key: 'google_oauth_client_secret', value: settings.googleOauthClientSecret || '' }
      ];

      await Promise.all(payload.map(p => axios.post('/api/settings', p, { headers })));
      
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
      const headers = adminPassword ? { 'x-admin-password': adminPassword } : {};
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
      const headers = adminPassword ? { 'x-admin-password': adminPassword } : {};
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
      const headers = adminPassword ? { 'x-admin-password': adminPassword } : {};
      await axios.delete(`/api/users/${id}`, { headers });
      setShowDeleteConfirm(null);
      fetchData();
    } catch (err) {
      alert('Failed to delete user');
    }
  };

  const testIntegration = async () => {
    setTestStatus({ status: 'loading' });
    try {
      const headers = adminPassword ? { 'x-admin-password': adminPassword } : {};
      
      if (!settings.googleApiKey && !settings.googleOauthClientId) {
        throw new Error('No integration configured. Please provide an API Key or OAuth credentials.');
      }

      // Test 1: API Key if exists
      if (settings.googleApiKey) {
        try {
          // Use a real spreadsheet ID or a known public one for testing
          // This is a common public test sheet
          const testSpreadsheetId = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
          const res = await axios.get('/api/sheets-data', { 
            params: { spreadsheetId: testSpreadsheetId, range: 'Class Data!A1:B2' },
            headers
          });
          
          if (res.data.error) {
            throw new Error(`API Key Error: ${res.data.error.message || 'Invalid Key'}`);
          }
        } catch (e: any) {
          throw new Error(e.response?.data?.error || e.message || 'API Key test failed');
        }
      }

      // Test 2: OAuth if exists
      if (settings.googleOauthClientId) {
        const res = await axios.get('/api/settings', { headers });
        if (!res.data.google_oauth_tokens) {
          throw new Error('OAuth tokens missing. Please connect Google Account first.');
        }
      }

      setTestStatus({ status: 'success', message: 'All integrations verified successfully!' });
    } catch (err: any) {
      setTestStatus({ status: 'error', message: err.message || 'Integration test failed' });
    }
  };

  const handleExport = async () => {
    try {
      const headers = adminPassword ? { 'x-admin-password': adminPassword } : {};
      const res = await axios.get('/api/backup/export', { headers });
      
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

    if (!confirm('Are you sure you want to restore from this backup? All current data will be overwritten.')) {
      e.target.value = '';
      return;
    }

    setSaving(true);
    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const content = JSON.parse(event.target?.result as string);
          const headers = adminPassword ? { 'x-admin-password': adminPassword } : {};
          await axios.post('/api/backup/import', { data: content.data }, { headers });
          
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
    <div className="flex h-full overflow-hidden" style={{ backgroundColor: 'var(--background-color)' }}>
      {/* Sidebar Menu */}
      <div className="w-64 border-r border-stone-200 flex flex-col" style={{ backgroundColor: 'var(--menu-item-color)' }}>
        <div className="p-6 border-b border-stone-100">
          <h2 className="text-xl font-bold text-stone-900 flex items-center gap-2">
            <Settings size={20} className="text-stone-400" />
            Settings
          </h2>
        </div>
        <nav className="flex-1 p-4 space-y-1">
          <button
            onClick={() => setActiveSection('general')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${activeSection === 'general' ? 'bg-stone-900 text-white shadow-lg shadow-stone-200' : 'hover:bg-stone-100'}`}
            style={{ color: activeSection === 'general' ? '#fff' : 'var(--text-color)' }}
          >
            <Monitor size={18} />
            General
          </button>
          <button
            onClick={() => setActiveSection('visual')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${activeSection === 'visual' ? 'bg-stone-900 text-white shadow-lg shadow-stone-200' : 'hover:bg-stone-100'}`}
            style={{ color: activeSection === 'visual' ? '#fff' : 'var(--text-color)' }}
          >
            <Palette size={18} />
            Visual
          </button>
          <button
            onClick={() => setActiveSection('integration')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${activeSection === 'integration' ? 'bg-stone-900 text-white shadow-lg shadow-stone-200' : 'hover:bg-stone-100'}`}
            style={{ color: activeSection === 'integration' ? '#fff' : 'var(--text-color)' }}
          >
            <Share2 size={18} />
            Integration
          </button>
          <button
            onClick={() => setActiveSection('private')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${activeSection === 'private' ? 'bg-stone-900 text-white shadow-lg shadow-stone-200' : 'hover:bg-stone-100'}`}
            style={{ color: activeSection === 'private' ? '#fff' : 'var(--text-color)' }}
          >
            <Lock size={18} />
            Private
          </button>
          <button
            onClick={() => setActiveSection('backup')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${activeSection === 'backup' ? 'bg-stone-900 text-white shadow-lg shadow-stone-200' : 'hover:bg-stone-100'}`}
            style={{ color: activeSection === 'backup' ? '#fff' : 'var(--text-color)' }}
          >
            <History size={18} />
            Backup & Restore
          </button>
        </nav>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-8">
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
                      className={`w-12 h-6 rounded-full transition-colors relative ${settings.systemEnabled ? 'bg-emerald-500' : 'bg-stone-300'}`}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.systemEnabled ? 'left-7' : 'left-1'}`} />
                    </button>
                  </div>

                  {/* Private Mode */}
                  <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-stone-900">Private Mode</h4>
                      <p className="text-xs text-stone-500">Require login to view map.</p>
                    </div>
                    <button
                      onClick={() => setSettings({ ...settings, isPrivate: !settings.isPrivate })}
                      className={`w-12 h-6 rounded-full transition-colors relative ${settings.isPrivate ? 'bg-stone-900' : 'bg-stone-300'}`}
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
                        className={`w-12 h-6 rounded-full transition-colors relative ${settings.ipWhitelistEnabled ? 'bg-blue-500' : 'bg-stone-300'}`}
                      >
                        <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.ipWhitelistEnabled ? 'left-7' : 'left-1'}`} />
                      </button>
                      <button onClick={() => setShowIpModal('whitelist')} className="p-2 hover:bg-stone-100 rounded-lg text-stone-400 hover:text-stone-900 transition-colors">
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
                    <button onClick={() => setShowIpModal('blacklist')} className="p-2 hover:bg-stone-100 rounded-lg text-stone-400 hover:text-stone-900 transition-colors">
                      <ShieldAlert size={18} />
                    </button>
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
                          <button className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all">
                            Upload Logo
                          </button>
                          <button 
                            onClick={() => setSettings({ ...settings, logoUrl: undefined })}
                            className="block text-[10px] text-stone-400 hover:text-red-500 font-bold uppercase tracking-wider"
                          >
                            Reset to Default
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Palette */}
                    <div className="space-y-4">
                      <label className="text-xs font-bold text-stone-500 uppercase tracking-wider flex items-center gap-2">
                        <Palette size={14} /> Color Palette
                      </label>
                      <div className="grid grid-cols-3 gap-4">
                        <div className="space-y-1">
                          <span className="text-[10px] text-stone-400 font-bold uppercase">Primary</span>
                          <input 
                            type="color" 
                            className="w-full h-10 rounded-lg cursor-pointer border-none"
                            value={settings.themeColors.primary}
                            onChange={e => setSettings({ ...settings, themeColors: { ...settings.themeColors, primary: e.target.value } })}
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-[10px] text-stone-400 font-bold uppercase">Text</span>
                          <input 
                            type="color" 
                            className="w-full h-10 rounded-lg cursor-pointer border-none"
                            value={settings.themeColors.text}
                            onChange={e => setSettings({ ...settings, themeColors: { ...settings.themeColors, text: e.target.value } })}
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-[10px] text-stone-400 font-bold uppercase">Secondary</span>
                          <input 
                            type="color" 
                            className="w-full h-10 rounded-lg cursor-pointer border-none"
                            value={settings.themeColors.secondaryText}
                            onChange={e => setSettings({ ...settings, themeColors: { ...settings.themeColors, secondaryText: e.target.value } })}
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-[10px] text-stone-400 font-bold uppercase">Icons</span>
                          <input 
                            type="color" 
                            className="w-full h-10 rounded-lg cursor-pointer border-none"
                            value={settings.themeColors.icon}
                            onChange={e => setSettings({ ...settings, themeColors: { ...settings.themeColors, icon: e.target.value } })}
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-[10px] text-stone-400 font-bold uppercase">Background</span>
                          <input 
                            type="color" 
                            className="w-full h-10 rounded-lg cursor-pointer border-none"
                            value={settings.themeColors.background}
                            onChange={e => setSettings({ ...settings, themeColors: { ...settings.themeColors, background: e.target.value } })}
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-[10px] text-stone-400 font-bold uppercase">Menu Item</span>
                          <input 
                            type="color" 
                            className="w-full h-10 rounded-lg cursor-pointer border-none"
                            value={settings.themeColors.menuItem}
                            onChange={e => setSettings({ ...settings, themeColors: { ...settings.themeColors, menuItem: e.target.value } })}
                          />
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
              <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-sm space-y-8">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600">
                    <ShieldCheck size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-stone-900">Google OAuth2</h3>
                    <p className="text-sm text-stone-500">Securely connect to Google Sheets and authorize users.</p>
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
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Client Secret</label>
                    <input
                      type="password"
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-blue-500 transition-all font-mono text-xs"
                      value={settings.googleOauthClientSecret || ''}
                      onChange={e => setSettings({ ...settings, googleOauthClientSecret: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Google API Key (Legacy)</label>
                  <input
                    type="password"
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-stone-900 transition-all font-mono text-sm"
                    value={settings.googleApiKey || ''}
                    onChange={e => setSettings({ ...settings, googleApiKey: e.target.value })}
                  />
                </div>

                <div className="mt-8 p-6 bg-blue-50 rounded-2xl border border-blue-100 space-y-4">
                  <h4 className="font-bold text-blue-900 flex items-center gap-2">
                    <AlertCircle size={18} />
                    Setup Instructions
                  </h4>
                  <div className="space-y-4 text-sm text-blue-800">
                    <div>
                      <p className="font-bold mb-1">1. Google Cloud Console</p>
                      <p className="opacity-80">Go to <a href="https://console.cloud.google.com/" target="_blank" className="underline font-bold">Google Cloud Console</a> and create a new project.</p>
                    </div>
                    <div>
                      <p className="font-bold mb-1">2. Enable APIs</p>
                      <p className="opacity-80">Enable the <span className="font-bold">Google Sheets API</span> and <span className="font-bold">Google Drive API</span> for your project.</p>
                    </div>
                    <div>
                      <p className="font-bold mb-1">3. Create Credentials</p>
                      <ul className="list-disc list-inside opacity-80 space-y-1">
                        <li>For <span className="font-bold">API Key</span>: Go to Credentials &gt; Create Credentials &gt; API Key.</li>
                        <li>For <span className="font-bold">OAuth2</span>: Go to Credentials &gt; Create Credentials &gt; OAuth client ID. Select "Web application".</li>
                      </ul>
                    </div>
                    <div>
                      <p className="font-bold mb-1">4. Authorized Redirect URIs</p>
                      <p className="opacity-80 mb-2">Add the following URL to your OAuth2 client configuration:</p>
                      <code className="block p-2 bg-white/50 rounded border border-blue-200 font-mono text-xs break-all">
                        {window.location.origin}/api/auth/google/callback
                      </code>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-stone-900 p-8 rounded-2xl shadow-xl space-y-6">
                <div className="flex items-center justify-between">
                  <div className="text-white">
                    <h3 className="text-lg font-bold">Integration Testing</h3>
                    <p className="text-sm text-stone-400">Verify all configured integration options.</p>
                  </div>
                  <button
                    onClick={testIntegration}
                    disabled={testStatus.status === 'loading'}
                    className="px-8 py-3 bg-white text-stone-900 rounded-2xl font-bold hover:bg-stone-100 transition-all disabled:opacity-50 flex items-center gap-2"
                  >
                    {testStatus.status === 'loading' ? <Loader2 size={20} className="animate-spin" /> : <Database size={20} />}
                    Run Full Test
                  </button>
                </div>

                {testStatus.status !== 'idle' && (
                  <div className={`p-6 rounded-2xl text-sm flex items-start gap-4 ${testStatus.status === 'success' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
                    {testStatus.status === 'success' ? <CheckCircle2 size={24} className="mt-0.5" /> : <XCircle size={24} className="mt-0.5" />}
                    <div>
                      <p className="text-lg font-bold">{testStatus.status === 'success' ? 'All Systems Operational' : 'Integration Issues Detected'}</p>
                      <p className="opacity-80">{testStatus.message}</p>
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
              
              {/* Admin Password Change - Only if logged in with password */}
              {loginMethod === 'password' && (
                <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-sm space-y-6">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-stone-100 rounded-2xl flex items-center justify-center text-stone-600">
                      <Lock size={24} />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-stone-900">Admin Password</h3>
                      <p className="text-sm text-stone-500">Update the master password for system access.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">New Password</label>
                      <input
                        type="password"
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-stone-900 transition-all"
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Confirm Password</label>
                      <input
                        type="password"
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 focus:ring-2 focus:ring-stone-900 transition-all"
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      onClick={handleSavePassword}
                      disabled={saving || !newPassword || newPassword !== confirmPassword}
                      className={`flex items-center gap-2 px-8 py-3 rounded-2xl font-bold transition-all shadow-lg ${saveSuccess ? 'bg-emerald-600 text-white' : 'bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50'}`}
                    >
                      {saving ? <Loader2 size={20} className="animate-spin" /> : saveSuccess ? <Check size={20} /> : <Save size={20} />}
                      <span>Update Password</span>
                    </button>
                  </div>
                </div>
              )}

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
          {/* Backup Section */}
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
                    <p className="text-xs text-stone-500 leading-relaxed">
                      Download a JSON file containing all floors, map elements, object configurations, system settings, and user accounts.
                    </p>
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
                    <p className="text-xs text-stone-500 leading-relaxed">
                      Upload a previously exported backup file to restore the entire system state. <span className="text-red-500 font-bold">Warning: This will overwrite all current data.</span>
                    </p>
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
                  const isUser = formData.get('isUser') === 'on';
                  handleUserAction({ email, isAdmin, isUser });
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
                        name="isAdmin" 
                        className="w-5 h-5 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                        defaultChecked={showUserModal !== 'new' ? showUserModal.isAdmin : false}
                        onChange={e => {
                          if (e.target.checked) {
                            const userCheckbox = document.querySelector('input[name="isUser"]') as HTMLInputElement;
                            if (userCheckbox) userCheckbox.checked = true;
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
    </div>
  );
};
