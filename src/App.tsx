/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { Floor, MapElement, ObjectConfig, SystemSettings } from './types';
import { MapEditor } from './components/MapEditor';
import { MapView } from './components/MapView';
import { ObjectConfigManager } from './components/ObjectConfigManagerV2';
import { SettingsPage } from './components/SettingsPage';
import { SetupWizard } from './components/SetupWizard';
import { MapSearch, SearchResult } from './components/MapSearch';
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
  X,
  Key,
  Pencil,
  User,
  Clock,
  GripVertical
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

function SortableFloorItem({ 
  floor, 
  mode, 
  activeFloorId, 
  handleFloorChange, 
  setEditingFloor, 
  setNewFloorName, 
  setIsPublished, 
  setShowFloorModal, 
  setFloorToDelete,
  matchCount = 0
}: any) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: floor.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : 'auto',
    position: 'relative' as const,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="group flex flex-col gap-1">
      <div className="flex items-center gap-2">
        {mode === 'edit' && (
          <div 
            {...attributes} 
            {...listeners} 
            className="cursor-grab active:cursor-grabbing p-1 text-stone-400 hover:text-stone-600"
          >
            <GripVertical size={16} />
          </div>
        )}
        <button
          onClick={() => handleFloorChange(floor.id)}
          className={`flex-1 flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-all ${
            activeFloorId === floor.id
              ? 'bg-stone-900 text-white shadow-lg border-none'
              : 'text-stone-600 hover:bg-stone-50 border-none'
          } ${matchCount > 0 ? 'ring-2 ring-amber-400' : ''}`}
        >
          <div className="flex flex-col items-start">
            <span>{floor.name}</span>
            {floor.last_updated && (
              <span className={`text-[9px] flex items-center gap-1 ${activeFloorId === floor.id ? 'text-stone-300' : 'text-stone-400'}`}>
                <Clock size={8} />
                {new Date(floor.last_updated).toLocaleString()}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {matchCount > 0 && (
              <span className="min-w-5 h-5 px-1.5 rounded-full bg-amber-400 text-stone-900 text-[10px] font-bold flex items-center justify-center">
                {matchCount}
              </span>
            )}
            {activeFloorId === floor.id && <ChevronRight size={14} />}
          </div>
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
    </div>
  );
}

export default function App() {
  console.log("[App] Rendering...");
  const [mode, setMode] = useState<'view' | 'edit' | 'settings'>('view');
  const [isAdmin, setIsAdmin] = useState(() => localStorage.getItem('isAdmin') === 'true');
  const [isUser, setIsUser] = useState(() => localStorage.getItem('isUser') === 'true');
  const [isEditor, setIsEditor] = useState(() => localStorage.getItem('isEditor') === 'true');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState(() => localStorage.getItem('password') || '');
  const [sessionToken, setSessionToken] = useState<string | null>(() => localStorage.getItem('sessionToken'));
  const [loginMethod, setLoginMethod] = useState<'password' | 'oauth'>(() => (localStorage.getItem('loginMethod') as any) || 'password');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [activeFloorId, setActiveFloorId] = useState<number | null>(null);
  const [elements, setElements] = useState<MapElement[]>([]);
  const [searchMatches, setSearchMatches] = useState<Record<number, number>>({});
  const [highlight, setHighlight] = useState<{ elementId: string; nonce: number } | null>(null);
  const [objectConfigs, setObjectConfigs] = useState<ObjectConfig[]>([]);
  const [loading, setLoading] = useState(true);
  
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

  // Custom Dialog States
  const [showFloorModal, setShowFloorModal] = useState(false);
  const [editingFloor, setEditingFloor] = useState<Floor | null>(null);
  const [newFloorName, setNewFloorName] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [floorToDelete, setFloorToDelete] = useState<number | null>(null);

  const [showForceStart, setShowForceStart] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = floors.findIndex((f) => f.id === active.id);
      const newIndex = floors.findIndex((f) => f.id === over.id);

      const newFloors = arrayMove(floors, oldIndex, newIndex);
      setFloors(newFloors);

      try {
        const headers: any = {};
        if (password) headers['x-admin-password'] = password;
        if (sessionToken) headers['x-auth-token'] = sessionToken;
        await axios.put('/api/floors/reorder', { floorIds: newFloors.map(f => f.id) }, { headers });
      } catch (err) {
        console.error('Failed to save floor order', err);
      }
    }
  };

  // UI State
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showNavigationConfirm, setShowNavigationConfirm] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<{ type: 'mode' | 'floor' | 'logout', value?: any } | null>(null);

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
        const { user, token } = event.data;
        setIsAdmin(user.isAdmin);
        setIsUser(user.isUser);
        setIsEditor(user.isEditor || user.isAdmin);
        setSessionToken(token);
        setLoginMethod('oauth');
        setMode((user.isAdmin || user.isEditor) ? 'edit' : 'view');
        setShowLogin(false);

        // Persist session
        localStorage.setItem('sessionToken', token);
        localStorage.setItem('isAdmin', String(user.isAdmin));
        localStorage.setItem('isUser', String(user.isUser));
        localStorage.setItem('isEditor', String(user.isEditor || user.isAdmin));
        localStorage.setItem('loginMethod', 'oauth');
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
    // Handle window resize for sidebar
    const handleResize = () => {
      if (window.innerWidth < 768) {
        setIsSidebarOpen(false);
      } else {
        setIsSidebarOpen(true);
      }
    };
    
    // Initial check
    handleResize();
    
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Warn on browser close/refresh if unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleModeChange = (newMode: 'view' | 'edit' | 'settings') => {
    if (mode === newMode) return;
    if (hasUnsavedChanges) {
      setPendingNavigation({ type: 'mode', value: newMode });
      setShowNavigationConfirm(true);
      return;
    }
    setMode(newMode);
    // Close sidebar on mobile when switching modes
    if (window.innerWidth < 768) setIsSidebarOpen(false);
  };

  const handleFloorChange = (floorId: number) => {
    if (activeFloorId === floorId) return;
    if (hasUnsavedChanges) {
      setPendingNavigation({ type: 'floor', value: floorId });
      setShowNavigationConfirm(true);
      return;
    }
    setActiveFloorId(floorId);
    // Close sidebar on mobile after selection
    if (window.innerWidth < 768) setIsSidebarOpen(false);
  };

  const handleSearchSelect = (result: SearchResult) => {
    setHighlight({ elementId: result.object.id, nonce: Date.now() });
    if (activeFloorId !== result.floor.id) {
      setActiveFloorId(result.floor.id);
    }
    if (window.innerWidth < 768) setIsSidebarOpen(false);
  };

  const handleLogout = () => {
    setIsAdmin(false); 
    setIsUser(false); 
    setIsEditor(false);
    setMode('view'); 
    setPassword(''); 
    setLogin(''); 
    setSessionToken(null);
    localStorage.removeItem('sessionToken');
    localStorage.removeItem('isAdmin');
    localStorage.removeItem('isUser');
    localStorage.removeItem('isEditor');
    localStorage.removeItem('password');
    localStorage.removeItem('loginMethod');
  };

  const confirmNavigation = () => {
    if (!pendingNavigation) return;

    if (pendingNavigation.type === 'mode') {
      setMode(pendingNavigation.value);
      if (window.innerWidth < 768) setIsSidebarOpen(false);
    } else if (pendingNavigation.type === 'floor') {
      setActiveFloorId(pendingNavigation.value);
      if (window.innerWidth < 768) setIsSidebarOpen(false);
    } else if (pendingNavigation.type === 'logout') {
      handleLogout();
    }

    setHasUnsavedChanges(false);
    setShowNavigationConfirm(false);
    setPendingNavigation(null);
  };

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
        isInitialized: s.is_initialized !== 'false',
        googleAuthEnabled: s.google_auth_enabled !== 'false',
        localLoginEnabled: s.local_login_enabled !== 'false',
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
      const res = await axios.post('/api/verify-password', { login, password });
      if (res.data.success) {
        setIsAdmin(res.data.isAdmin);
        setIsUser(res.data.isUser);
        setIsEditor(res.data.isEditor || res.data.isAdmin);
        setSessionToken(res.data.token);
        setPassword(password);
        setLoginMethod('password');
        setMode((res.data.isAdmin || res.data.isEditor) ? 'edit' : 'view');
        setShowLogin(false);

        // Persist session
        localStorage.setItem('sessionToken', res.data.token);
        localStorage.setItem('isAdmin', String(res.data.isAdmin));
        localStorage.setItem('isUser', String(res.data.isUser));
        localStorage.setItem('isEditor', String(res.data.isEditor || res.data.isAdmin));
        localStorage.setItem('password', password);
        localStorage.setItem('loginMethod', 'password');
      }
    } catch (err: any) {
      setLoginError(err.response?.data?.error || 'INVALID CREDENTIALS');
      setTimeout(() => setLoginError(null), 3000);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      const origin = window.location.origin;
      const res = await axios.get(`/api/auth/google/url?origin=${encodeURIComponent(origin)}`);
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
      if (sessionToken) headers['x-auth-token'] = sessionToken;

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
      if (sessionToken) headers['x-auth-token'] = sessionToken;
      await axios.delete(`/api/floors/${id}`, { headers });
      setFloorToDelete(null);
      fetchFloors();
      if (activeFloorId === id) setActiveFloorId(null);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveElements = async (
    newElements: Partial<MapElement>[], 
    backgroundTransform?: { x: number, y: number, scale: number }, 
    versionName?: string,
    centerPos?: { x: number, y: number }
  ) => {
    if (!activeFloorId) return;
    try {
      const headers: any = {};
      if (password) headers['x-admin-password'] = password;
      if (sessionToken) headers['x-auth-token'] = sessionToken;

      // Save elements
      await axios.post(`/api/floors/${activeFloorId}/elements`, { elements: newElements, versionName }, { headers });
      
      // Save background transform or center pos if provided
      if (backgroundTransform || centerPos) {
        const floor = floors.find(f => f.id === activeFloorId);
        if (floor) {
          const formData = new FormData();
          formData.append('name', floor.name);
          
          if (backgroundTransform) {
            formData.append('background_x', backgroundTransform.x.toString());
            formData.append('background_y', backgroundTransform.y.toString());
            formData.append('background_scale', backgroundTransform.scale.toString());
          } else {
            formData.append('background_x', (floor.background_x || 0).toString());
            formData.append('background_y', (floor.background_y || 0).toString());
            formData.append('background_scale', (floor.background_scale || 1).toString());
          }

          if (centerPos) {
            formData.append('center_x', centerPos.x.toString());
            formData.append('center_y', centerPos.y.toString());
          } else {
            formData.append('center_x', (floor.center_x || 0).toString());
            formData.append('center_y', (floor.center_y || 0).toString());
          }
          
          await axios.put(`/api/floors/${activeFloorId}`, formData, { 
            headers: { 
              ...headers,
              'Content-Type': 'multipart/form-data'
            } 
          });
        }
      }
      
      // alert('Map saved successfully!');
      fetchElements(activeFloorId);
      fetchFloors(); // Refresh floors to get updated transform
    } catch (err) {
      console.error(err);
      // alert('Failed to save map');
    }
  };

  const handleAddObjectConfig = async (config: Omit<ObjectConfig, 'id'>) => {
    try {
      const headers: any = {};
      if (password) headers['x-admin-password'] = password;
      if (sessionToken) headers['x-auth-token'] = sessionToken;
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
      if (sessionToken) headers['x-auth-token'] = sessionToken;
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
      if (sessionToken) headers['x-auth-token'] = sessionToken;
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
            <input
              type="text"
              placeholder="Login"
              className="w-full px-4 py-3 bg-white border border-stone-200 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
              value={login}
              onChange={e => setLogin(e.target.value)}
            />
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
              <input
                type="password"
                placeholder="Password"
                className="w-full pl-12 pr-4 py-3 bg-white border border-stone-200 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="w-full py-3 bg-stone-900 text-white rounded-2xl font-bold hover:bg-stone-800 transition-all shadow-lg">
              Login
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
              {settings.googleAuthEnabled && (
                <>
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
                </>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-1">Login</label>
                  <input
                    type="text"
                    placeholder="Login"
                    className="w-full px-4 py-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
                    value={login}
                    onChange={e => setLogin(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-1">Password</label>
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
    <div className="h-screen flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--background-color)' }}>
      {!settings.isInitialized && (
        <SetupWizard onComplete={(newPassword, newToken) => {
          setPassword(newPassword);
          setSessionToken(newToken);
          setIsAdmin(true);
          setIsEditor(true);
          setLoginMethod('password');
          fetchSettings();
          setMode('settings');
        }} />
      )}
      {/* Header */}
      <header className="h-16 bg-white border-b border-stone-200 px-4 md:px-6 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-3">
          {/* Mobile Sidebar Toggle */}
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="md:hidden p-2 text-stone-500 hover:bg-stone-100 rounded-lg"
          >
            <Layers size={20} />
          </button>

          <div className="w-10 h-10 bg-stone-900 rounded-lg flex items-center justify-center text-white overflow-hidden hidden md:flex">
            {settings.logoUrl ? (
              <img src={settings.logoUrl} className="w-full h-full object-cover" />
            ) : (
              <MapIcon size={24} />
            )}
          </div>
          <div>
            <h1 className="font-bold text-stone-900 tracking-tight leading-none text-sm md:text-base truncate max-w-[120px] md:max-w-xs">{settings.siteTitle}</h1>
            <p className="text-[10px] text-stone-400 uppercase tracking-widest font-bold mt-1 hidden md:block truncate max-w-xs">{settings.siteSubtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-4">
          <div className="flex bg-stone-100 p-1 rounded-lg">
            <button
              onClick={() => handleModeChange('view')}
              className={`flex items-center gap-2 px-3 md:px-4 py-1.5 rounded-md text-xs md:text-sm font-medium transition-all border-none ${
                mode === 'view' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
              }`}
            >
              <LayoutDashboard size={14} className="md:w-4 md:h-4" />
              <span className="hidden md:inline">View Mode</span>
              <span className="md:hidden">View</span>
            </button>
            
            {/* Show Edit Mode button only if admin, editor or not logged in */}
            {(!isUser || isAdmin || isEditor) && (
              <button
                onClick={() => (isAdmin || isEditor) ? handleModeChange('edit') : setShowLogin(true)}
                className={`flex items-center gap-2 px-3 md:px-4 py-1.5 rounded-md text-xs md:text-sm font-medium transition-all border-none ${
                  mode === 'edit' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
                } ${!(isAdmin || isEditor) ? 'hover:bg-stone-200/50' : ''}`}
              >
                <Settings size={14} className="md:w-4 md:h-4" />
                <span className="hidden md:inline">Edit Mode</span>
                <span className="md:hidden">Edit</span>
              </button>
            )}
            
            {isAdmin && (
              <button
                onClick={() => handleModeChange('settings')}
                className={`flex items-center gap-2 px-3 md:px-4 py-1.5 rounded-md text-xs md:text-sm font-medium transition-all border-none ${
                  mode === 'settings' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
                }`}
              >
                <Sliders size={14} className="md:w-4 md:h-4" />
                <span className="hidden md:inline">Settings</span>
                <span className="md:hidden">Set</span>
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
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={14} />
                    <input
                      autoFocus
                      type="text"
                      placeholder="Login"
                      className="pl-9 pr-4 py-1.5 bg-stone-100 border-none rounded-lg text-sm focus:ring-2 focus:ring-stone-900 transition-all w-32"
                      value={login}
                      onChange={e => setLogin(e.target.value)}
                    />
                  </div>
                  <div className="relative">
                    <Lock className={`absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${loginError ? 'text-red-500' : 'text-stone-400'}`} size={14} />
                    <input
                      type="password"
                      placeholder="Password"
                      className={`pl-9 pr-4 py-1.5 bg-stone-100 border-none rounded-lg text-sm focus:ring-2 transition-all w-32 ${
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

                  {settings.googleAuthEnabled && (
                    <button 
                      type="button"
                      onClick={handleGoogleLogin}
                      className="p-2 bg-white border border-stone-200 text-stone-900 rounded-lg hover:bg-stone-50 transition-colors"
                      title="Login with Google"
                    >
                      <Globe size={16} className="text-blue-600" />
                    </button>
                  )}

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
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowChangePassword(true)}
                className="flex items-center justify-center w-9 h-9 bg-white border border-stone-200 text-stone-500 hover:text-stone-900 hover:bg-stone-50 rounded-lg transition-colors shadow-sm"
                title="Change Password"
              >
                <Key size={16} />
              </button>
              <button
                onClick={() => { 
                  if (hasUnsavedChanges) {
                    setPendingNavigation({ type: 'logout' });
                    setShowNavigationConfirm(true);
                    return;
                  }
                  handleLogout();
                }}
                className="flex items-center gap-2 px-3 py-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors text-sm font-medium"
              >
                <LogOut size={16} />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden relative">
        {/* Sidebar */}
        {mode !== 'settings' && (
          <aside 
            className={`absolute md:relative z-30 h-full w-80 border-r border-stone-200 flex flex-col transition-transform duration-300 ${
              isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
            } md:translate-x-0 md:w-80`}
            style={{ backgroundColor: 'var(--menu-item-color)' }}
          >
          <div className="p-6 flex-1 overflow-y-auto space-y-8">
            {/* PC Search (View Mode Only) */}
            {mode === 'view' && (
              <MapSearch
                floors={floors.filter(f => f.is_published !== 0)}
                objectConfigs={objectConfigs}
                selectedId={highlight?.elementId ?? null}
                onSelect={handleSearchSelect}
                onClear={() => setHighlight(null)}
                onMatchesChange={setSearchMatches}
              />
            )}

            {/* Floors Section */}
            <div className="md:p-6 md:bg-white md:rounded-xl md:border md:border-stone-200 md:shadow-sm">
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
                <DndContext 
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext 
                    items={floors.filter(f => mode === 'edit' || f.is_published !== 0).map(f => f.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {floors
                      .filter(f => mode === 'edit' || f.is_published !== 0)
                      .map(floor => (
                        <SortableFloorItem 
                          key={floor.id}
                          floor={floor}
                          mode={mode}
                          activeFloorId={activeFloorId}
                          handleFloorChange={handleFloorChange}
                          setEditingFloor={setEditingFloor}
                          setNewFloorName={setNewFloorName}
                          setIsPublished={setIsPublished}
                          setShowFloorModal={setShowFloorModal}
                          setFloorToDelete={setFloorToDelete}
                          matchCount={mode === 'view' ? searchMatches[floor.id] || 0 : 0}
                        />
                      ))}
                  </SortableContext>
                </DndContext>
                {floors.length === 0 && (
                  <p className="text-xs text-stone-400 italic py-2">No floors added yet.</p>
                )}
              </div>
            </div>

            {/* Object Config Section (Edit Mode Only) */}
            {mode === 'edit' && isAdmin && (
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
        <main className="flex-1 relative overflow-hidden flex flex-col w-full">
          {mode === 'settings' ? (
            <SettingsPage 
              adminPassword={password} 
              sessionToken={sessionToken}
              loginMethod={loginMethod} 
              onSettingsUpdate={fetchSettings}
              onDirtyChange={setHasUnsavedChanges}
            />
          ) : activeFloorId ? (
            <div className="flex-1 overflow-hidden">
              {mode === 'view' ? (
                <MapView 
                  elements={elements} 
                  objectConfigs={objectConfigs} 
                  floor={floors.find(f => f.id === activeFloorId)}
                  highlight={highlight}
                  onClearHighlight={() => setHighlight(null)}
                />
              ) : (
                <MapEditor
                  floor={floors.find(f => f.id === activeFloorId)!}
                  elements={elements}
                  objectConfigs={objectConfigs}
                  onSave={handleSaveElements}
                  adminPassword={password}
                  sessionToken={sessionToken}
                  onDirtyChange={setHasUnsavedChanges}
                  onRollback={() => fetchElements(activeFloorId)}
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

        {showChangePassword && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
            >
              <div className="p-6 border-b border-stone-100 flex items-center justify-between">
                <h3 className="text-lg font-bold text-stone-900">Change Password</h3>
                <button onClick={() => setShowChangePassword(false)} className="p-2 hover:bg-stone-100 rounded-full transition-colors">
                  <X size={20} className="text-stone-400" />
                </button>
              </div>
              
              <div className="p-6 space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Old Password</label>
                  <input
                    type="password"
                    className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:ring-2 focus:ring-stone-900 transition-all"
                    id="oldPassword"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">New Password</label>
                  <input
                    type="password"
                    className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:ring-2 focus:ring-stone-900 transition-all"
                    id="newPassword"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Confirm New Password</label>
                  <input
                    type="password"
                    className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-xl focus:ring-2 focus:ring-stone-900 transition-all"
                    id="confirmNewPassword"
                  />
                </div>
              </div>

              <div className="p-6 bg-stone-50 border-t border-stone-100 flex justify-end gap-3">
                <button
                  onClick={() => setShowChangePassword(false)}
                  className="px-4 py-2 text-stone-500 font-bold hover:text-stone-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    const oldPassword = (document.getElementById('oldPassword') as HTMLInputElement).value;
                    const newPassword = (document.getElementById('newPassword') as HTMLInputElement).value;
                    const confirmNewPassword = (document.getElementById('confirmNewPassword') as HTMLInputElement).value;

                    if (newPassword.length < 6) {
                      // alert('Password must be at least 6 characters long');
                      return;
                    }
                    if (newPassword !== confirmNewPassword) {
                      // alert('New passwords do not match');
                      return;
                    }

                    try {
                      const headers: any = {};
                      if (sessionToken) headers['x-auth-token'] = sessionToken;
                      
                      const res = await axios.post('/api/change-password', { oldPassword, newPassword }, { headers });
                      if (res.data.success) {
                        // alert('Password changed successfully');
                        setShowChangePassword(false);
                      }
                    } catch (err: any) {
                      // alert(err.response?.data?.error || 'Failed to change password');
                    }
                  }}
                  className="px-6 py-2 bg-stone-900 text-white rounded-xl font-bold hover:bg-stone-800 transition-all shadow-lg"
                >
                  Change Password
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Navigation Confirmation Modal */}
      {createPortal(
        <AnimatePresence>
          {showNavigationConfirm && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden p-6 text-center"
              >
                <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <AlertCircle size={24} />
                </div>
                <h3 className="text-lg font-bold text-stone-900 mb-2">Unsaved Changes</h3>
                <p className="text-stone-500 text-sm mb-6">
                  You have unsaved changes. Are you sure you want to leave? Your changes will be lost.
                </p>
                <div className="flex flex-col gap-2">
                  <button 
                    onClick={() => setShowNavigationConfirm(false)} 
                    className="w-full px-4 py-2 bg-stone-900 text-white rounded-lg font-bold hover:bg-stone-800 transition-colors"
                  >
                    Stay on page to save
                  </button>
                  <button 
                    onClick={confirmNavigation} 
                    className="w-full px-4 py-2 border border-stone-200 text-red-600 rounded-lg font-bold hover:bg-red-50 transition-colors"
                  >
                    Discard unsaved data
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
