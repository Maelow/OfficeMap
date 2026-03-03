import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Map as MapIcon, 
  Settings, 
  Shield, 
  Check, 
  ChevronRight, 
  ChevronLeft,
  Image as ImageIcon,
  Type,
  Lock,
  Globe
} from 'lucide-react';
import axios from 'axios';

interface SetupWizardProps {
  onComplete: (password: string, token: string) => void;
}

export function SetupWizard({ onComplete }: SetupWizardProps) {
  const [step, setStep] = useState(1);
  const [config, setConfig] = useState({
    siteTitle: 'OfficeMap',
    siteSubtitle: 'Interactive Workspace',
    logoUrl: '',
    adminPassword: '',
    confirmPassword: '',
    systemEnabled: true,
    googleAuthEnabled: false,
    googleApiKey: '',
    googleOauthClientId: '',
    googleOauthClientSecret: '',
    appUrl: window.location.origin
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleNext = () => {
    if (step === 2) {
      if (!config.adminPassword) {
        setError('Master Admin password is required');
        return;
      }
      if (config.adminPassword.length < 6) {
        setError('Password must be at least 6 characters');
        return;
      }
      if (config.adminPassword !== config.confirmPassword) {
        setError('Passwords do not match');
        return;
      }
    }
    setError(null);
    setStep(step + 1);
  };

  const handleBack = () => {
    setError(null);
    setStep(step - 1);
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      // 1. Set Master Admin Password
      await axios.post('/api/settings', { key: 'admin_password', value: config.adminPassword }, {
        headers: { 'x-admin-password': 'adminadmin' } // Use default to set first time
      });

      // 2. Set Site Settings
      const settingsToUpdate = [
        { key: 'site_title', value: config.siteTitle },
        { key: 'site_subtitle', value: config.siteSubtitle },
        { key: 'logo_url', value: config.logoUrl },
        { key: 'system_enabled', value: config.systemEnabled.toString() },
        { key: 'google_auth_enabled', value: config.googleAuthEnabled.toString() },
        { key: 'google_api_key', value: config.googleApiKey },
        { key: 'google_oauth_client_id', value: config.googleOauthClientId },
        { key: 'google_oauth_client_secret', value: config.googleOauthClientSecret },
        { key: 'app_url', value: config.appUrl },
        { key: 'is_initialized', value: 'true' }
      ];

      for (const s of settingsToUpdate) {
        await axios.post('/api/settings', s, {
          headers: { 'x-admin-password': config.adminPassword }
        });
      }

      // 3. Login to get token
      const loginRes = await axios.post('/api/verify-password', { 
        login: 'masteradmin', 
        password: config.adminPassword 
      });

      onComplete(config.adminPassword, loginRes.data.token);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save configuration');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-stone-50 flex items-center justify-center p-4 overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-2xl bg-white rounded-[2rem] shadow-2xl border border-stone-200 overflow-hidden"
      >
        {/* Progress Bar */}
        <div className="h-1.5 bg-stone-100 flex">
          {[1, 2, 3, 4].map((i) => (
            <div 
              key={i}
              className={`flex-1 transition-all duration-500 ${i <= step ? 'bg-emerald-500' : ''}`}
            />
          ))}
        </div>

        <div className="p-8 md:p-12">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div 
                key="step1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mb-6">
                  <MapIcon size={32} />
                </div>
                <h2 className="text-3xl font-bold text-stone-900">Welcome to OfficeMap</h2>
                <p className="text-stone-500">Let's set up your interactive workspace map. This will only take a minute.</p>
                
                <div className="space-y-4 pt-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-1">Site Title</label>
                    <div className="relative">
                      <Type className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
                      <input 
                        type="text"
                        className="w-full pl-12 pr-4 py-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
                        value={config.siteTitle}
                        onChange={e => setConfig({...config, siteTitle: e.target.value})}
                        placeholder="e.g. My Company Map"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-1">Site Subtitle</label>
                    <input 
                      type="text"
                      className="w-full px-4 py-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
                      value={config.siteSubtitle}
                      onChange={e => setConfig({...config, siteSubtitle: e.target.value})}
                      placeholder="e.g. Interactive Workspace"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-1">App URL (for OAuth & Callbacks)</label>
                    <div className="relative">
                      <Globe className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
                      <input 
                        type="text"
                        className="w-full pl-12 pr-4 py-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
                        value={config.appUrl}
                        onChange={e => setConfig({...config, appUrl: e.target.value})}
                        placeholder="https://your-app.run.app"
                      />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div 
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mb-6">
                  <Shield size={32} />
                </div>
                <h2 className="text-3xl font-bold text-stone-900">Security Setup</h2>
                <p className="text-stone-500">Create a master password for the administrator account.</p>
                
                <div className="space-y-4 pt-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-1">Master Admin Password</label>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
                      <input 
                        type="password"
                        className="w-full pl-12 pr-4 py-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
                        value={config.adminPassword}
                        onChange={e => setConfig({...config, adminPassword: e.target.value})}
                        placeholder="••••••••"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-1">Confirm Password</label>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
                      <input 
                        type="password"
                        className="w-full pl-12 pr-4 py-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
                        value={config.confirmPassword}
                        onChange={e => setConfig({...config, confirmPassword: e.target.value})}
                        placeholder="••••••••"
                      />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div 
                key="step3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="w-16 h-16 bg-purple-100 text-purple-600 rounded-2xl flex items-center justify-center mb-6">
                  <Globe size={32} />
                </div>
                <h2 className="text-3xl font-bold text-stone-900">Integrations (Optional)</h2>
                <p className="text-stone-500">Configure external data sources like Google Sheets.</p>
                
                <div className="space-y-4 pt-4">
                  <div className="flex items-center justify-between p-4 bg-stone-50 rounded-2xl border border-stone-100">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-white border border-stone-200 rounded-xl flex items-center justify-center text-emerald-600">
                        <ImageIcon size={20} />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-stone-900">Google Auth</p>
                        <p className="text-[10px] text-stone-500">Enable Google login</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setConfig({...config, googleAuthEnabled: !config.googleAuthEnabled})}
                      className={`w-12 h-6 rounded-full transition-all relative ${config.googleAuthEnabled ? 'bg-emerald-500' : 'bg-stone-200'}`}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${config.googleAuthEnabled ? 'left-7' : 'left-1'}`} />
                    </button>
                  </div>

                  {config.googleAuthEnabled && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="space-y-4 pt-2"
                    >
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-1">Google API Key</label>
                        <input 
                          type="text"
                          className="w-full px-4 py-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
                          value={config.googleApiKey}
                          onChange={e => setConfig({...config, googleApiKey: e.target.value})}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-1">Client ID</label>
                          <input 
                            type="text"
                            className="w-full px-4 py-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
                            value={config.googleOauthClientId}
                            onChange={e => setConfig({...config, googleOauthClientId: e.target.value})}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest ml-1">Client Secret</label>
                          <input 
                            type="password"
                            className="w-full px-4 py-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-stone-900 transition-all"
                            value={config.googleOauthClientSecret}
                            onChange={e => setConfig({...config, googleOauthClientSecret: e.target.value})}
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </div>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div 
                key="step4"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6 text-center"
              >
                <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Check size={40} />
                </div>
                <h2 className="text-3xl font-bold text-stone-900">All Set!</h2>
                <p className="text-stone-500">Your map system is ready to be used. You can always change these settings later in the admin panel.</p>
                
                <div className="bg-stone-50 p-6 rounded-2xl border border-stone-100 text-left space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-stone-500">Site Title:</span>
                    <span className="font-bold text-stone-900">{config.siteTitle}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-stone-500">System Status:</span>
                    <span className="font-bold text-emerald-600">Enabled</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-stone-500">Google Auth:</span>
                    <span className="font-bold text-stone-900">{config.googleAuthEnabled ? 'Enabled' : 'Disabled'}</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {error && (
            <div className="mt-6 p-4 bg-red-50 text-red-600 text-xs font-bold rounded-xl flex items-center gap-3 border border-red-100">
              <Shield size={16} />
              {error}
            </div>
          )}

          <div className="flex items-center justify-between mt-12">
            {step > 1 ? (
              <button 
                onClick={handleBack}
                className="flex items-center gap-2 px-6 py-3 text-stone-500 font-bold hover:text-stone-900 transition-all"
              >
                <ChevronLeft size={20} />
                Back
              </button>
            ) : <div />}

            {step < 4 ? (
              <button 
                onClick={handleNext}
                className="flex items-center gap-2 px-8 py-3 bg-stone-900 text-white rounded-2xl font-bold hover:bg-stone-800 transition-all shadow-lg"
              >
                Next
                <ChevronRight size={20} />
              </button>
            ) : (
              <button 
                onClick={handleSubmit}
                disabled={loading}
                className="flex items-center gap-2 px-10 py-4 bg-emerald-500 text-white rounded-2xl font-bold hover:bg-emerald-600 transition-all shadow-lg disabled:opacity-50"
              >
                {loading ? 'Saving...' : 'Finish Setup'}
                <Check size={20} />
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
