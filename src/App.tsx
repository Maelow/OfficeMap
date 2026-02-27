/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Floor, MapElement, ObjectConfig, SystemSettings } from './types';
import { MapEditor } from './components/MapEditor';
import { MapView } from './components/MapView';
import { ObjectConfigManager } from './components/ObjectConfigManager';
import { SettingsPage } from './components/SettingsPage';
import { 
  LayoutDashboard, 
  Settings, 
  Plus, 
  Trash2, 
  ChevronRight, 
  Lock, 
  LogOut,
  Layers,
  Map as MapIcon,
  Sliders,
  AlertCircle,
  Globe,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  console.log("[App] Rendering...");
  const [mode, setMode] = useState<'view' | 'edit' | 'settings'>('view');
  const [isAdmin, setIsAdmin] = useState(false);
  const [isUser, setIsUser] = useState(false);
  const [password, setPassword] = useState('');
  const [loginMethod, setLoginMethod] = useState<'password' | 'oauth'>('password');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [activeFloorId, setActiveFloorId] = useState<number | null>(null);
  const [elements, setElements] = useState<MapElement[]>([]);
  const [objectConfigs, setObjectConfigs] = useState<ObjectConfig[]>([]);
  const [loading, setLoading] = useState(true);
  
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

  // Custom Dialog States
  const [showFloorModal, setShowFloorModal] = useState(false);
  const [editingFloor, setEditingFloor] = useState<Floor | null>(null);
  const [newFloorName, setNewFloorName] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [floorToDelete, setFloorToDelete] = useState<number | null>(null);

  const [showForceStart, setShowForceStart] = useState(false);
  const [showLogin, setShowLogin] = useState(false);

  useEffect(() => {
    fetchSettings();
    fetchFloors();
    fetchObjectConfigs();

    // Safety timeout to ensure loading screen eventually disappears
    const timer = setTimeout(() => {
      setLoading(false);
    }, 5000);

    const forceTimer = setTimeout(() => {
      setShowForceStart(true);
    }, 10000);

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        const { user } = event.data;
        setIsAdmin(user.isAdmin);
        setIsUser(user.isUser);
        setLoginMethod('oauth');
        setMode(user.isAdmin ? 'edit' : 'view');
        setShowLogin(false);
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        setLoginError(event.data.error);
        setTimeout(() => setLoginError(null), 5000);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      clearTimeout(timer);
      clearTimeout(forceTimer);
    };
  }, []);

  useEffect(() => {
    if (activeFloorId) {
      fetchElements(activeFloorId);
    }
  }, [activeFloorId]);

  useEffect(() => {
    // Apply site title
    document.title = settings.siteTitle;
    
    // Apply theme colors
    const root = document.documentElement;
    root.style.setProperty('--primary-color', settings.themeColors.primary);
    root.style.setProperty('--text-color', settings.themeColors.text);
    root.style.setProperty('--secondary-text-color', settings.themeColors.secondaryText);
    root.style.setProperty('--icon-color', settings.themeColors.icon);
    root.style.setProperty('--background-color', settings.themeColors.background);
    root.style.setProperty('--menu-item-color', settings.themeColors.menuItem);
  }, [settings]);

  const fetchSettings = async () => {
    try {
      const res = await axios.get('/api/settings/public');
      const s = res.data;
      setSettings({
        systemEnabled: s.system_enabled === 'true',
        ipWhitelistEnabled: false,
        ipWhitelist: [],
        ipBlacklist: [],
        isPrivate: s.is_private === 'true',
        logoUrl: s.logo_url,
        siteTitle: s.site_title || 'OfficeMap',
        siteSubtitle: s.site_subtitle || 'Interactive Workspace',
        themeColors: (() => {
          try {
            return s.theme_colors ? JSON.parse(s.theme_colors) : { 
              primary: '#10b981', 
              text: '#1c1917', 
              secondaryText: '#78716c',
              icon: '#78716c',
              background: '#f5f5f4',
              menuItem: '#ffffff'
            };
          } catch (e) {
            console.error('Failed to parse theme colors', e);
            return { 
              primary: '#10b981', 
              text: '#1c1917', 
              secondaryText: '#78716c',
              icon: '#78716c',
              background: '#f5f5f4',
              menuItem: '#ffffff'
            };
          }
        })(),
        googleOauthClientId: s.google_oauth_client_id
      });
    } catch (err) {
      console.error('Failed to fetch settings', err);
    }
  };

  const fetchFloors = async () => {
    try {
      const res = await axios.get('/api/floors');
      setFloors(res.data);
      if (res.data.length > 0 && !activeFloorId) {
        setActiveFloorId(res.data[0].id);
      }
    } catch (err) {
      console.error('Failed to fetch floors', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchElements = async (floorId: number) => {
    try {
      const res = await axios.get(`/api/floors/${floorId}/elements`);
      setElements(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchObjectConfigs = async () => {
    try {
      const res = await axios.get('/api/object-configs');
      setObjectConfigs(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await axios.post('/api/verify-password', { password });
      if (res.data.success) {
        setIsAdmin(true);
        setIsUser(true);
        setLoginMethod('password');
        setMode('edit');
        setShowLogin(false);
      }
    } catch (err) {
      setLoginError('INVALID PASSWORD');
      setTimeout(() => setLoginError(null), 3000);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      const res = await axios.get('/api/auth/google/url');
      const authWindow = window.open(res.data.url, 'google_oauth', 'width=600,height=700');
      if (!authWindow) {
        alert('Popup blocked! Please allow popups for this site.');
      }
    } catch (err: any) {
      setLoginError(err.response?.data?.error || 'Failed to start Google Login');
      setTimeout(() => setLoginError(null), 5000);
    }
  };

  const handleAddFloor = async () => {
    if (!newFloorName.trim()) return;
    try {
      const formData = new FormData();
      formData.append('name', newFloorName);
      formData.append('is_published', isPublished.toString());

      const headers: any = { 'Content-Type': 'multipart/form-data' };
      if (password) headers['x-admin-password'] = password;

      if (editingFloor) {
        await axios.put(`/api/floors/${editingFloor.id}`, formData, { headers });
      } else {
        await axios.post('/api/floors', formData, { headers });
      }
      
      setNewFloorName('');
      setIsPublished(true);
      setEditingFloor(null);
      setShowFloorModal(false);
      fetchFloors();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteFloor = async (id: number) => {
    try {
      const headers: any = {};
      if (password) headers['x-admin-password'] = password;
      await axios.delete(`/api/floors/${id}`, { headers });
      setFloorToDelete(null);
      fetchFloors();
      if (activeFloorId === id) setActiveFloorId(null);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveElements = async (newElements: Partial<MapElement>[], backgroundTransform?: { x: number, y: number, scale: number }) => {
    if (!activeFloorId) return;
    try {
      const headers: any = {};
      if (password) headers['x-admin-password'] = password;

      // Save elements
      await axios.post(`/api/floors/${activeFloorId}/elements`, { elements: newElements }, { headers });
      
      // Save background transform if provided
      if (backgroundTransform) {
        const floor = floors.find(f => f.id === activeFloorId);
        if (floor) {
          const formData = new FormData();
          formData.append('name', floor.name);
          formData.append('background_x', backgroundTransform.x.toString());
          formData.append('background_y', backgroundTransform.y.toString());
          formData.append('background_scale', backgroundTransform.scale.toString());
          
          await axios.put(`/api/floors/${activeFloorId}`, formData, { 
            headers: { 
              ...headers,
              'Content-Type': 'multipart/form-data'
            } 
          });
        }
      }
      
      alert('Map saved successfully!');
      fetchElements(activeFloorId);
      fetchFloors(); // Refresh floors to get updated transform
    } catch (err) {
      console.error(err);
      alert('Failed to save map');
    }
  };

  const handleAddObjectConfig = async (config: Omit<ObjectConfig, 'id'>) => {
    try {
      const headers: any = {};
      if (password) headers['x-admin-password'] = password;
      await axios.post('/api/object-configs', config, { headers });
      fetchObjectConfigs();
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateObjectConfig = async (id: number, config: Omit<ObjectConfig, 'id'>) => {
    try {
      const headers: any = {};
      if (password) headers['x-admin-password'] = password;
      await axios.put(`/api/object-configs/${id}`, config, { headers });
      fetchObjectConfigs();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteObjectConfig = async (id: number) => {
    try {
      const headers: any = {};
      if (password) headers['x-admin-password'] = password;
      await axios.delete(`/api/object-configs/${id}`, { headers });
      fetchObjectConfigs();
    } catch (err) {
      console.error(err);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-stone-200 border-t-stone-900 rounded-full animate-spin" />
          <p className="text-stone-500 font-medium animate-pulse">Initializing Office Map...</p>
          {showForceStart && (
            <button 
              onClick={() => setLoading(false)}
              className="mt-4 px-4 py-2 bg-stone-900 text-white rounded-lg text-sm font-bold hover:bg-stone-800 transition-all"
            >
              Force Start
            </button>
          )}
        </div>
      </div>
    );
  }

  // System Disabled View
  if (!settings.systemEnabled && !isAdmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-stone-50 p-8 text-center">
        <div className="w-20 h-20 bg-red-100 text-red-600 rounded-3xl flex items-center justify-center mb-6">
          <AlertCircle size={40} />
        </div>
        <h2 className="text-3xl font-bold text-stone-900 mb-2">System Disabled</h2>
        <p className="text-stone-500 max-w-md mb-8">
          The map system is currently offline. Please contact your administrator for more information.
        </p>
        <div className="w-full max-w-xs">
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
              <input
                type="password"
                placeholder="Admin Password"
                className="w-full pl-12 pr-4 py-3 bg-white border border-stone-200 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="w-full py-3 bg-stone-900 text-white rounded-2xl font-bold hover:bg-stone-800 transition-all shadow-lg">
              Admin Login
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Private Mode Login View
  if (settings.isPrivate && !isUser && !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 p-8">
        <div className="w-full max-w-md space-y-8 animate-in fade-in slide-in-from-bottom-8">
          <div className="text-center space-y-4">
            <div className="w-20 h-20 bg-stone-900 rounded-3xl flex items-center justify-center text-white mx-auto shadow-xl">
              {settings.logoUrl ? (
                <img src={settings.logoUrl} className="w-full h-full object-cover rounded-3xl" />
              ) : (
                <MapIcon size={40} />
              )}
            </div>
            <div>
              <h2 className="text-3xl font-bold text-stone-900">{settings.siteTitle}</h2>
              <p className="text-stone-500">{settings.siteSubtitle}</p>
            </div>
          </div>

          <div className="bg-white p-8 rounded-3xl border border-stone-200 shadow-xl space-y-6">
            <div className="space-y-4">
              <button 
                onClick={handleGoogleLogin}
                className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-white border border-stone-200 rounded-2xl font-bold hover:bg-stone-50 transition-all shadow-sm"
              >
                <Globe size={20} className="text-blue-600" />
                Continue with Google
              </button>
              
              <div className="relative flex items-center py-2">
                <div className="flex-grow border-t border-stone-100"></div>
                <span className="flex-shrink mx-4 text-stone-400 text-[10px] font-bold uppercase tracking-widest">OR</span>
                <div className="flex-grow border-t border-stone-100"></div>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-1">Admin Password</label>
                  <div className="relative">
                    <Lock className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${loginError ? 'text-red-500' : 'text-stone-400'}`} size={18} />
                    <input
                      type="password"
                      placeholder="••••••••"
                      className={`w-full pl-12 pr-4 py-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 transition-all ${
                        loginError ? 'ring-2 ring-red-500 bg-red-50' : 'focus:ring-stone-900'
                      }`}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                    />
                  </div>
                </div>
                <button type="submit" className="w-full py-4 bg-stone-900 text-white rounded-2xl font-bold hover:bg-stone-800 transition-all shadow-lg">
                  Login to Map
                </button>
              </form>
            </div>

            <AnimatePresence>
              {loginError && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="p-4 bg-red-50 text-red-600 text-xs font-bold rounded-xl flex items-center gap-3 border border-red-100"
                >
                  <AlertCircle size={16} />
                  {loginError}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--background-color)' }}>
      {/* Header */}
      <header className="h-16 bg-white border-b border-stone-200 px-6 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-stone-900 rounded-lg flex items-center justify-center text-white overflow-hidden">
            {settings.logoUrl ? (
              <img src={settings.logoUrl} className="w-full h-full object-cover" />
            ) : (
              <MapIcon size={24} />
            )}
          </div>
          <div>
            <h1 className="font-bold text-stone-900 tracking-tight leading-none">{settings.siteTitle}</h1>
            <p className="text-[10px] text-stone-400 uppercase tracking-widest font-bold mt-1">{settings.siteSubtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex bg-stone-100 p-1 rounded-lg">
            <button
              onClick={() => setMode('view')}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                mode === 'view' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
              }`}
            >
              <LayoutDashboard size={16} />
              <span>View Mode</span>
            </button>
            <button
              onClick={() => isAdmin ? setMode('edit') : setShowLogin(true)}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                mode === 'edit' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
              } ${!isAdmin ? 'hover:bg-stone-200/50' : ''}`}
            >
              <Settings size={16} />
              <span>Edit Mode</span>
            </button>
            {isAdmin && (
              <button
                onClick={() => setMode('settings')}
                className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                  mode === 'settings' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
                }`}
              >
                <Sliders size={16} />
                <span>Settings</span>
              </button>
            )}
          </div>

          {!isAdmin && !isUser ? (
            <AnimatePresence>
              {showLogin && (
                <motion.form 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  onSubmit={handleLogin} 
                  className="flex items-center gap-2 relative bg-white p-1 rounded-xl shadow-sm border border-stone-200"
                >
                  <div className="relative">
                    <Lock className={`absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${loginError ? 'text-red-500' : 'text-stone-400'}`} size={14} />
                    <input
                      autoFocus
                      type="password"
                      placeholder="Admin password"
                      className={`pl-9 pr-4 py-1.5 bg-stone-100 border-none rounded-lg text-sm focus:ring-2 transition-all w-40 ${
                        loginError ? 'ring-2 ring-red-500 bg-red-50' : 'focus:ring-stone-900'
                      }`}
                      value={password}
                      onChange={e => {
                        setPassword(e.target.value);
                        if (loginError) setLoginError(null);
                      }}
                    />
                  </div>
                  <button type="submit" className="p-2 bg-stone-900 text-white rounded-lg hover:bg-stone-800 transition-colors">
                    <ChevronRight size={16} />
                  </button>

                  <button 
                    type="button"
                    onClick={handleGoogleLogin}
                    className="p-2 bg-white border border-stone-200 text-stone-900 rounded-lg hover:bg-stone-50 transition-colors"
                    title="Login with Google"
                  >
                    <Globe size={16} className="text-blue-600" />
                  </button>

                  <button 
                    type="button"
                    onClick={() => setShowLogin(false)}
                    className="p-2 text-stone-400 hover:text-stone-600 hover:bg-stone-100 rounded-lg transition-colors"
                    title="Cancel"
                  >
                    <X size={16} />
                  </button>

                  {loginError && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute top-full right-0 mt-2 bg-red-600 text-white text-[10px] font-bold px-3 py-1 rounded shadow-lg whitespace-nowrap z-50"
                    >
                      {loginError}
                    </motion.div>
                  )}
                </motion.form>
              )}
            </AnimatePresence>
          ) : (
            <button
              onClick={() => { setIsAdmin(false); setIsUser(false); setMode('view'); setPassword(''); }}
              className="flex items-center gap-2 px-3 py-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors text-sm font-medium"
            >
              <LogOut size={16} />
              <span>Logout</span>
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        {mode !== 'settings' && (
          <aside className="w-80 border-r border-stone-200 flex flex-col" style={{ backgroundColor: 'var(--menu-item-color)' }}>
          <div className="p-6 flex-1 overflow-y-auto space-y-8">
            {/* Floors Section */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2 text-stone-900">
                  <Layers size={18} />
                  <h2 className="font-semibold">Floors</h2>
                </div>
                {mode === 'edit' && (
                  <button
                    onClick={() => setShowFloorModal(true)}
                    className="p-1 hover:bg-stone-100 rounded-md text-stone-500 transition-colors"
                  >
                    <Plus size={18} />
                  </button>
                )}
              </div>
              <div className="space-y-1">
                {floors
                  .filter(f => mode === 'edit' || f.is_published !== 0)
                  .map(floor => (
                  <div key={floor.id} className="group flex items-center gap-2">
                    <button
                      onClick={() => setActiveFloorId(floor.id)}
                      className={`flex-1 flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                        activeFloorId === floor.id
                          ? 'bg-stone-900 text-white'
                          : 'text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      <span>{floor.name}</span>
                      {activeFloorId === floor.id && <ChevronRight size={14} />}
                    </button>
                    {mode === 'edit' && (
                      <div className="flex items-center opacity-0 group-hover:opacity-100 transition-all">
                        <button
                          onClick={() => {
                            setEditingFloor(floor);
                            setNewFloorName(floor.name);
                            setIsPublished(floor.is_published !== 0);
                            setShowFloorModal(true);
                          }}
                          className="p-2 text-stone-400 hover:text-stone-900 transition-all"
                        >
                          <Settings size={14} />
                        </button>
                        <button
                          onClick={() => setFloorToDelete(floor.id)}
                          className="p-2 text-stone-400 hover:text-red-600 transition-all"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {floors.length === 0 && (
                  <p className="text-xs text-stone-400 italic py-2">No floors added yet.</p>
                )}
              </div>
            </div>

            {/* Object Config Section (Edit Mode Only) */}
            {mode === 'edit' && (
              <ObjectConfigManager
                configs={objectConfigs}
                onAdd={handleAddObjectConfig}
                onUpdate={handleUpdateObjectConfig}
                onDelete={handleDeleteObjectConfig}
              />
            )}
          </div>
        </aside>
        )}

        {/* Main Content */}
        <main className="flex-1 relative overflow-hidden flex flex-col">
          {mode === 'settings' ? (
            <SettingsPage 
              adminPassword={password} 
              loginMethod={loginMethod} 
              onSettingsUpdate={fetchSettings}
            />
          ) : activeFloorId ? (
            <div className="flex-1">
              {mode === 'view' ? (
                <MapView 
                  elements={elements} 
                  objectConfigs={objectConfigs} 
                  floor={floors.find(f => f.id === activeFloorId)}
                />
              ) : (
                <MapEditor
                  floor={floors.find(f => f.id === activeFloorId)!}
                  elements={elements}
                  objectConfigs={objectConfigs}
                  onSave={handleSaveElements}
                  adminPassword={password}
                />
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
              <div className="w-16 h-16 bg-stone-100 rounded-2xl flex items-center justify-center text-stone-300 mb-4">
                <MapIcon size={32} />
              </div>
              <h3 className="text-lg font-semibold text-stone-900">No Floor Selected</h3>
              <p className="text-stone-500 max-w-xs mt-2">
                {floors.length > 0 
                  ? 'Please select a floor from the sidebar to view the map.' 
                  : 'Get started by adding your first office floor in Edit Mode.'}
              </p>
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <AnimatePresence>
        {showFloorModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            >
              <div className="p-6 space-y-4">
                <h3 className="text-xl font-bold text-stone-900 mb-4">
                  {editingFloor ? 'Edit Floor' : 'Add New Floor'}
                </h3>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Floor Name</label>
                  <input
                    autoFocus
                    type="text"
                    placeholder="e.g. 1st Floor"
                    className="w-full px-4 py-3 bg-stone-100 border-none rounded-xl text-stone-900 focus:ring-2 focus:ring-stone-900 transition-all"
                    value={newFloorName}
                    onChange={e => setNewFloorName(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-3 py-2">
                  <input
                    type="checkbox"
                    id="isPublished"
                    className="w-5 h-5 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                    checked={isPublished}
                    onChange={e => setIsPublished(e.target.checked)}
                  />
                  <label htmlFor="isPublished" className="text-sm font-medium text-stone-700">
                    Publish Floor (Visible in View Mode)
                  </label>
                </div>
              </div>
              <div className="flex border-t border-stone-100">
                <button 
                  onClick={() => {
                    setShowFloorModal(false);
                    setEditingFloor(null);
                    setNewFloorName('');
                    setIsPublished(true);
                  }}
                  className="flex-1 px-6 py-4 text-stone-500 font-medium hover:bg-stone-50 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleAddFloor}
                  className="flex-1 px-6 py-4 bg-stone-900 text-white font-bold hover:bg-stone-800 transition-colors"
                >
                  {editingFloor ? 'Save Changes' : 'Create Floor'}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {floorToDelete !== null && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden"
            >
              <div className="p-6 text-center">
                <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Trash2 size={32} />
                </div>
                <h3 className="text-xl font-bold text-stone-900 mb-2">Delete Floor?</h3>
                <p className="text-stone-500 text-sm">
                  This will permanently remove the floor and all its map elements. This action cannot be undone.
                </p>
              </div>
              <div className="flex border-t border-stone-100">
                <button 
                  onClick={() => setFloorToDelete(null)}
                  className="flex-1 px-6 py-4 text-stone-500 font-medium hover:bg-stone-50 transition-colors"
                >
                  Keep it
                </button>
                <button 
                  onClick={() => handleDeleteFloor(floorToDelete)}
                  className="flex-1 px-6 py-4 bg-red-600 text-white font-bold hover:bg-red-700 transition-colors"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
