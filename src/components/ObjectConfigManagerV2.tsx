import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ObjectConfig, Mapping, MappingField } from '../types';
import { Plus, Trash2, Database, Edit2, CheckCircle2, XCircle, Loader2, X, Check, ChevronDown, FileJson, Table, AlertCircle, Palette } from 'lucide-react';
import axios from 'axios';
import { motion, AnimatePresence } from 'motion/react';

interface ObjectConfigManagerProps {
  configs: ObjectConfig[];
  onAdd: (config: Omit<ObjectConfig, 'id'>) => void;
  onUpdate: (id: number, config: Omit<ObjectConfig, 'id'>) => void;
  onDelete: (id: number) => void;
}

export const ObjectConfigManager: React.FC<ObjectConfigManagerProps> = ({ configs, onAdd, onUpdate, onDelete }) => {
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [editingConfig, setEditingConfig] = useState<ObjectConfig | null>(null);
  
  // Main Modal State
  const [mainModalOpen, setMainModalOpen] = useState(false);
  const [formData, setFormData] = useState<Omit<ObjectConfig, 'id'>>({
    name: '',
    type: 'sheet',
    enabled: true,
    mappings: []
  });
  const [isDirty, setIsDirty] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Mapping Modal State
  const [mappingModalOpen, setMappingModalOpen] = useState(false);
  const [currentMapping, setCurrentMapping] = useState<Mapping | null>(null);
  const [mappingIndex, setMappingIndex] = useState<number | null>(null);

  // Field Modal State
  const [isDynamicFieldConfigOpen, setIsDynamicFieldConfigOpen] = useState(false);
  const [activeDynamicField, setActiveDynamicField] = useState<MappingField | null>(null);
  const [activeDynamicFieldIndex, setActiveDynamicFieldIndex] = useState<number | null>(null);

  const [testStatus, setTestStatus] = useState<{ status: 'idle' | 'loading' | 'success' | 'error', message?: string }>({ status: 'idle' });

  const handleOpenMainModal = (type: 'sheet' | 'json', config?: ObjectConfig) => {
    if (config) {
      setFormData({
        name: config.name,
        type: config.type,
        enabled: config.enabled,
        mappings: JSON.parse(JSON.stringify(config.mappings))
      });
      setEditingConfig(config);
    } else {
      setFormData({
        name: '',
        type: type,
        enabled: true,
        mappings: []
      });
      setEditingConfig(null);
    }
    setMainModalOpen(true);
    setIsDirty(false);
    setShowAddMenu(false);
  };

  const handleCloseMainModal = () => {
    if (isDirty) {
      setShowCloseConfirm(true);
    } else {
      setMainModalOpen(false);
    }
  };

  const handleSaveMain = () => {
    if (!formData.name.trim()) {
      alert('Please enter an object name');
      return;
    }
    if (editingConfig) {
      onUpdate(editingConfig.id, formData);
    } else {
      onAdd(formData);
    }
    setSaveSuccess(true);
    setTimeout(() => {
      setSaveSuccess(false);
      setMainModalOpen(false);
      setIsDirty(false);
    }, 1000);
  };

  // Mapping Handlers
  const handleOpenMappingModal = (mapping?: Mapping, index?: number) => {
    if (mapping) {
      setCurrentMapping(JSON.parse(JSON.stringify(mapping)));
      setMappingIndex(index!);
    } else {
      setCurrentMapping({
        id: Math.random().toString(36).substr(2, 9),
        fields: []
      });
      setMappingIndex(null);
    }
    setMappingModalOpen(true);
  };

  const handleSaveMapping = () => {
    if (!currentMapping) return;
    const newMappings = [...formData.mappings];
    if (mappingIndex !== null) {
      newMappings[mappingIndex] = currentMapping;
    } else {
      newMappings.push(currentMapping);
    }
    setFormData({ ...formData, mappings: newMappings });
    setIsDirty(true);
    setMappingModalOpen(false);
  };

  // Field Handlers
  const openDynamicFieldEditor = (field?: MappingField, index?: number) => {
    if (field) {
      const clonedField = JSON.parse(JSON.stringify(field));
      if (!clonedField.dynamicData) clonedField.dynamicData = [];
      setActiveDynamicField(clonedField);
      setActiveDynamicFieldIndex(index!);
    } else {
      setActiveDynamicField({
        id: Math.random().toString(36).substr(2, 9),
        name: '',
        source: '',
        dynamicData: []
      });
      setActiveDynamicFieldIndex(null);
    }
    setIsDynamicFieldConfigOpen(true);
  };

  const saveDynamicFieldConfig = () => {
    if (!activeDynamicField || !currentMapping) return;
    const newFields = [...currentMapping.fields];
    if (activeDynamicFieldIndex !== null) {
      newFields[activeDynamicFieldIndex] = activeDynamicField;
    } else {
      newFields.push(activeDynamicField);
    }
    setCurrentMapping({ ...currentMapping, fields: newFields });
    setIsDynamicFieldConfigOpen(false);
  };

  const testConnection = async (mapping: Mapping) => {
    if (formData.type === 'sheet') {
      if (!mapping.sheetId || !mapping.sheetName) {
        setTestStatus({ status: 'error', message: 'Sheet ID and Name are required' });
        return;
      }
      setTestStatus({ status: 'loading' });
      try {
        const range = `${mapping.sheetName}!A1:B2`;
        const response = await axios.get('/api/sheets-data', {
          params: { spreadsheetId: mapping.sheetId, range }
        });
        if (response.data.error) setTestStatus({ status: 'error', message: response.data.error.message || 'Failed' });
        else setTestStatus({ status: 'success', message: 'Connection successful!' });
      } catch (err: any) {
        setTestStatus({ status: 'error', message: err.response?.data?.error || 'Network error' });
      }
    } else {
      // JSON test
      if (!mapping.jsonUrl) {
        setTestStatus({ status: 'error', message: 'JSON URL is required' });
        return;
      }
      setTestStatus({ status: 'loading' });
      try {
        const response = await axios.get(mapping.jsonUrl);
        setTestStatus({ status: 'success', message: 'Connection successful!' });
      } catch (err: any) {
        setTestStatus({ status: 'error', message: 'Failed to fetch JSON' });
      }
    }
  };

  return (
    <div className="space-y-4 md:p-6 md:bg-white md:rounded-xl md:border md:border-stone-200 md:shadow-sm">
      <div className="flex items-center justify-between mb-2 md:mb-6">
        <div className="flex items-center gap-2">
          <Database className="text-stone-400" size={20} />
          <h2 className="text-lg font-semibold text-stone-900">Object</h2>
        </div>
        <div className="relative">
          <button
            onClick={() => setShowAddMenu(!showAddMenu)}
            className="flex items-center gap-2 px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-white rounded-md transition-colors text-sm font-medium"
          >
            <Plus size={16} />
            <span>Add New</span>
          </button>
          
          <AnimatePresence>
            {showAddMenu && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setShowAddMenu(false)} />
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-xl border border-stone-200 z-40 overflow-hidden"
                >
                  <button
                    onClick={() => handleOpenMainModal('sheet')}
                    className="w-full flex items-center gap-3 px-4 py-3 text-sm text-stone-700 hover:bg-stone-50 transition-colors border-b border-stone-100"
                  >
                    <Table size={16} className="text-emerald-600" />
                    <span>Sheet Type</span>
                  </button>
                  <button
                    onClick={() => handleOpenMainModal('json')}
                    className="w-full flex items-center gap-3 px-4 py-3 text-sm text-stone-700 hover:bg-stone-50 transition-colors"
                  >
                    <FileJson size={16} className="text-blue-600" />
                    <span>Json Type</span>
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="space-y-3">
        {configs.map(config => (
          <div key={config.id} className={`flex items-center justify-between p-3 border rounded-lg transition-colors ${config.enabled ? 'border-stone-100 hover:border-stone-200' : 'border-stone-100 bg-stone-50 opacity-60'}`}>
            <div className="flex-1">
              <h4 className={`font-medium ${config.enabled ? 'text-stone-900' : 'text-stone-400'}`}>{config.name}</h4>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${config.type === 'sheet' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                  {config.type}
                </span>
                <span className="text-[10px] text-stone-400">
                  {config.mappings.length} Mappings
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => handleOpenMainModal(config.type, config)}
                className="p-2 text-stone-400 hover:text-stone-900 transition-colors"
                title="Edit"
              >
                <Edit2 size={14} />
              </button>
              <button
                onClick={() => onDelete(config.id)}
                className="p-2 text-stone-400 hover:text-red-600 transition-colors"
                title="Delete"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
        {configs.length === 0 && (
          <p className="text-center py-8 text-stone-400 text-sm italic">
            No objects yet.
          </p>
        )}
      </div>

      {/* Main Modal */}
      {createPortal(
        <AnimatePresence>
          {mainModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-4 border-b border-stone-100 flex items-center justify-between bg-stone-50">
                <h3 className="font-bold text-stone-900 flex items-center gap-2">
                  {formData.type === 'sheet' ? <Table size={18} className="text-emerald-600" /> : <FileJson size={18} className="text-blue-600" />}
                  {formData.type === 'sheet' ? 'Sheet Type Object' : 'Json Type Object'} {editingConfig ? 'Edit' : 'Add'}
                </h3>
                <button onClick={handleCloseMainModal} className="p-2 hover:bg-red-50 text-red-500 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-6 flex-1">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-500 uppercase tracking-wider">Name Object</label>
                    <input
                      className="w-full px-4 py-2 bg-stone-100 border-none rounded-lg text-stone-900 focus:ring-2 focus:ring-stone-900 transition-all"
                      value={formData.name}
                      onChange={e => { setFormData({ ...formData, name: e.target.value }); setIsDirty(true); }}
                      placeholder="e.g. Workspace Table"
                    />
                  </div>
                  <div className="flex items-center gap-3 h-full pt-6">
                    <input
                      type="checkbox"
                      id="objEnabled"
                      className="w-5 h-5 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                      checked={formData.enabled}
                      onChange={e => { setFormData({ ...formData, enabled: e.target.checked }); setIsDirty(true); }}
                    />
                    <label htmlFor="objEnabled" className="text-sm font-medium text-stone-700">Enable</label>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-stone-900 uppercase tracking-widest">Data Mapping</h4>
                    <button
                      onClick={() => handleOpenMappingModal()}
                      className="flex items-center gap-1 px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded text-xs font-bold transition-colors"
                    >
                      <Plus size={14} />
                      <span>Add</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {formData.mappings.map((m, i) => (
                      <div key={m.id} className="flex items-center justify-between p-3 bg-stone-50 rounded-lg border border-stone-200 group">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-white rounded border border-stone-200 flex items-center justify-center text-stone-400 text-xs font-bold">
                            {i + 1}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-stone-900">
                              {formData.type === 'sheet' ? `Sheet: ${m.sheetName || 'Not set'}` : `URL: ${m.jsonUrl || 'Not set'}`}
                            </p>
                            <p className="text-[10px] text-stone-500">
                              {m.fields.length} Fields mapped
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => handleOpenMappingModal(m, i)} className="p-1.5 hover:bg-white rounded text-stone-400 hover:text-stone-900 transition-colors">
                            <Edit2 size={14} />
                          </button>
                          <button 
                            onClick={() => {
                              const updated = formData.mappings.filter((_, idx) => idx !== i);
                              setFormData({ ...formData, mappings: updated });
                              setIsDirty(true);
                            }}
                            className="p-1.5 hover:bg-white rounded text-stone-400 hover:text-red-500 transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {formData.mappings.length === 0 && (
                      <div className="text-center py-6 border-2 border-dashed border-stone-200 rounded-lg">
                        <p className="text-xs text-stone-400 italic">No data mappings added yet.</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-stone-100 bg-stone-50 flex justify-center">
                <button
                  onClick={handleSaveMain}
                  className={`flex items-center gap-2 px-8 py-2 rounded-full font-bold transition-all ${saveSuccess ? 'bg-emerald-600 text-white' : 'bg-stone-900 text-white hover:bg-stone-800'}`}
                >
                  {saveSuccess ? <Check size={20} /> : <SaveIcon size={20} />}
                  <span>{saveSuccess ? 'Saved' : 'Save'}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
        </AnimatePresence>,
        document.body
      )}

      {/* Mapping Modal */}
      {createPortal(
        <AnimatePresence>
          {mappingModalOpen && currentMapping && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="p-4 border-b border-stone-100 flex items-center justify-between bg-stone-50">
                <h3 className="font-bold text-stone-900 text-sm tracking-tighter uppercase">
                  {mappingIndex !== null ? 'Edit' : 'Add'} Data ID
                </h3>
                <button onClick={() => setMappingModalOpen(false)} className="p-2 hover:bg-stone-200 rounded-full transition-colors">
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-8 flex-1">
                {/* Block 1: Connection Info */}
                <div className="space-y-4">
                  <h4 className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Connection Settings</h4>
                  {formData.type === 'sheet' ? (
                    <div className="grid grid-cols-1 gap-4">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-stone-500 uppercase">Sheet ID</label>
                        <input
                          className="w-full px-3 py-2 bg-stone-100 border-none rounded-lg text-sm font-mono"
                          value={currentMapping.sheetId || ''}
                          onChange={e => setCurrentMapping({ ...currentMapping, sheetId: e.target.value })}
                          placeholder="Google Spreadsheet ID"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-stone-500 uppercase">Sheet Name</label>
                          <input
                            className="w-full px-3 py-2 bg-stone-100 border-none rounded-lg text-sm"
                            value={currentMapping.sheetName || ''}
                            onChange={e => setCurrentMapping({ ...currentMapping, sheetName: e.target.value })}
                            placeholder="e.g. Sheet1"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-stone-500 uppercase">Column</label>
                          <input
                            className="w-full px-3 py-2 bg-stone-100 border-none rounded-lg text-sm text-center"
                            value={currentMapping.column || ''}
                            onChange={e => setCurrentMapping({ ...currentMapping, column: e.target.value.toUpperCase() })}
                            placeholder="e.g. A"
                            maxLength={2}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-stone-500 uppercase">JSON URL</label>
                      <input
                        className="w-full px-3 py-2 bg-stone-100 border-none rounded-lg text-sm font-mono"
                        value={currentMapping.jsonUrl || ''}
                        onChange={e => setCurrentMapping({ ...currentMapping, jsonUrl: e.target.value })}
                        placeholder="https://api.example.com/data"
                      />
                    </div>
                  )}

                  <button
                    onClick={() => testConnection(currentMapping)}
                    disabled={testStatus.status === 'loading'}
                    className="w-full py-2 border border-stone-200 text-stone-600 rounded-lg hover:bg-stone-50 transition-colors text-xs font-bold flex items-center justify-center gap-2"
                  >
                    {testStatus.status === 'loading' ? <Loader2 size={14} className="animate-spin" /> : <Database size={14} />}
                    Test Connection
                  </button>

                  {testStatus.status !== 'idle' && (
                    <div className={`p-2 rounded text-[10px] flex items-start gap-2 ${testStatus.status === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                      {testStatus.status === 'success' ? <CheckCircle2 size={12} className="mt-0.5 shrink-0" /> : <XCircle size={12} className="mt-0.5 shrink-0" />}
                      <span>{testStatus.message}</span>
                    </div>
                  )}
                </div>

                {/* Block 2: Data Fields */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Data Fields</h4>
                    <button
                      onClick={() => openDynamicFieldEditor()}
                      className="flex items-center gap-1 px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded text-[10px] font-bold transition-colors"
                    >
                      <Plus size={12} />
                      <span>Add Field</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {currentMapping.fields.map((f, i) => (
                      <div key={f.id} className="flex items-center justify-between p-2 bg-stone-50 rounded border border-stone-100 group">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-stone-400">#{i+1}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-stone-700">{f.name}</span>
                            {f.dynamicData && f.dynamicData.length > 0 && (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Dynamic Data Configured" />
                            )}
                          </div>
                          <span className="text-[10px] text-stone-400">→ {f.source}</span>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => openDynamicFieldEditor(f, i)} className="p-1 hover:bg-white rounded text-stone-400 hover:text-stone-900 transition-colors">
                            <Edit2 size={12} />
                          </button>
                          <button 
                            onClick={() => {
                              const updated = currentMapping.fields.filter((_, idx) => idx !== i);
                              setCurrentMapping({ ...currentMapping, fields: updated });
                            }}
                            className="p-1 hover:bg-white rounded text-stone-400 hover:text-red-500 transition-colors"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {currentMapping.fields.length === 0 && (
                      <p className="text-center py-4 text-[10px] text-stone-400 italic">No fields added.</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-stone-100 bg-stone-50 flex justify-end gap-2">
                <button onClick={() => setMappingModalOpen(false)} className="px-4 py-2 text-stone-500 text-xs font-bold hover:bg-stone-100 rounded-lg transition-colors">Cancel</button>
                <button onClick={handleSaveMapping} className="px-6 py-2 bg-stone-900 text-white text-xs font-bold rounded-lg hover:bg-stone-800 transition-colors">Apply</button>
              </div>
            </motion.div>
          </div>
        )}
        </AnimatePresence>,
        document.body
      )}

      {/* Field Modal */}
      {createPortal(
        <AnimatePresence>
          {isDynamicFieldConfigOpen && activeDynamicField && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-md p-4 dynamic-config-v2">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-stone-200"
            >
              <div className="p-5 border-b border-stone-100 bg-stone-900 flex items-center justify-between text-white">
                <div className="flex flex-col">
                  <h3 className="font-bold text-sm tracking-tight">DYNAMIC FIELD CONFIGURATION</h3>
                </div>
                <button onClick={() => setIsDynamicFieldConfigOpen(false)} className="p-2 hover:bg-white/10 rounded-full transition-colors">
                  <X size={18} />
                </button>
              </div>
              <div className="p-6 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">Field Name</label>
                    <input
                      className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:ring-2 focus:ring-stone-900 transition-all outline-none"
                      value={activeDynamicField.name}
                      onChange={e => setActiveDynamicField({ ...activeDynamicField, name: e.target.value })}
                      placeholder="e.g. Price"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">{formData.type === 'sheet' ? 'Column' : 'JSON Path'}</label>
                    <input
                      className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:ring-2 focus:ring-stone-900 transition-all outline-none"
                      value={activeDynamicField.source}
                      onChange={e => setActiveDynamicField({ ...activeDynamicField, source: e.target.value })}
                      placeholder={formData.type === 'sheet' ? 'e.g. B' : 'e.g. data.price'}
                    />
                  </div>
                </div>

                <div className="space-y-4 pt-6 border-t border-stone-100">
                  <div className="flex items-center justify-between">
                    <div className="flex flex-col">
                      <label className="text-[11px] font-bold text-stone-900 uppercase tracking-tight">Data Coloring Rules</label>
                      <p className="text-[9px] text-stone-500">Highlight objects based on values</p>
                    </div>
                    <button 
                      onClick={() => {
                        const dd = activeDynamicField.dynamicData || [];
                        setActiveDynamicField({ ...activeDynamicField, dynamicData: [...dd, { value: '', color: '#10b981' }] });
                      }}
                      className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white text-[10px] font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-md shadow-emerald-100"
                    >
                      <Plus size={14} />
                      Add Rule
                    </button>
                  </div>
                  
                  <div className="space-y-3 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
                    {activeDynamicField.dynamicData?.map((dd, idx) => (
                      <div key={idx} className="flex items-center gap-3 p-4 bg-stone-50 rounded-2xl border border-stone-100 group transition-all hover:border-emerald-200 hover:bg-emerald-50/30">
                        <div className="flex-1 space-y-1.5">
                          <label className="text-[9px] font-bold text-stone-400 uppercase tracking-wide">If value equals...</label>
                          <input
                            className="w-full px-3 py-2 bg-white border border-stone-200 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 transition-all outline-none"
                            value={dd.value}
                            onChange={e => {
                              const newDD = [...(activeDynamicField.dynamicData || [])];
                              newDD[idx].value = e.target.value;
                              setActiveDynamicField({ ...activeDynamicField, dynamicData: newDD });
                            }}
                            placeholder="e.g. Active"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[9px] font-bold text-stone-400 uppercase tracking-wide">Color</label>
                          <div className="flex items-center gap-2">
                            <div className="relative w-10 h-10 rounded-xl overflow-hidden border-2 border-white shadow-sm ring-1 ring-stone-200">
                              <input
                                type="color"
                                className="absolute inset-0 w-[200%] h-[200%] -translate-x-1/4 -translate-y-1/4 cursor-pointer"
                                value={dd.color}
                                onChange={e => {
                                  const newDD = [...(activeDynamicField.dynamicData || [])];
                                  newDD[idx].color = e.target.value;
                                  setActiveDynamicField({ ...activeDynamicField, dynamicData: newDD });
                                }}
                              />
                            </div>
                            <button 
                              onClick={() => {
                                const newDD = activeDynamicField.dynamicData?.filter((_, i) => i !== idx);
                                setActiveDynamicField({ ...activeDynamicField, dynamicData: newDD });
                              }}
                              className="p-2.5 text-stone-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                    {(!activeDynamicField.dynamicData || activeDynamicField.dynamicData.length === 0) && (
                      <div className="text-center py-10 border-2 border-dashed border-stone-200 rounded-3xl bg-stone-50/50">
                        <div className="w-12 h-12 bg-stone-100 rounded-full flex items-center justify-center mx-auto mb-3">
                          <Palette className="text-stone-400" size={20} />
                        </div>
                        <p className="text-xs text-stone-500 font-bold">No coloring rules yet</p>
                        <p className="text-[10px] text-stone-400 mt-1 max-w-[200px] mx-auto">Add rules to automatically color objects based on their data</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="p-5 border-t border-stone-100 bg-stone-50 flex justify-end gap-3">
                <button onClick={() => setIsDynamicFieldConfigOpen(false)} className="px-5 py-2.5 text-stone-500 text-xs font-bold hover:bg-stone-200 rounded-xl transition-all">Cancel</button>
                <button onClick={saveDynamicFieldConfig} className="px-8 py-2.5 bg-stone-900 text-white text-xs font-black rounded-xl hover:bg-stone-800 transition-all shadow-lg shadow-stone-200 uppercase tracking-widest">Apply Changes</button>
              </div>
            </motion.div>
          </div>
        )}
        </AnimatePresence>,
        document.body
      )}

      {/* Close Confirmation */}
      {createPortal(
        <AnimatePresence>
          {showCloseConfirm && (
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
              <p className="text-stone-500 text-sm mb-6">You have unsaved changes. Are you sure you want to close this window?</p>
              <div className="flex gap-3">
                <button onClick={() => setShowCloseConfirm(false)} className="flex-1 px-4 py-2 border border-stone-200 text-stone-600 rounded-lg font-bold hover:bg-stone-50 transition-colors">Stay</button>
                <button onClick={() => { setShowCloseConfirm(false); setMainModalOpen(false); setIsDirty(false); }} className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 transition-colors">Close Anyway</button>
              </div>
            </motion.div>
          </div>
        )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

const SaveIcon = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
    <polyline points="17 21 17 13 7 13 7 21" />
    <polyline points="7 3 7 8 15 8" />
  </svg>
);
