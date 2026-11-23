import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { Search, X, MapPin, Loader2 } from 'lucide-react';
import { Floor, ObjectConfig } from '../types';

export interface SearchableObject {
  id: string;
  floor_id: number;
  objectId: string;
  publicId: string;
  configId: number | null;
}

export interface SearchResult {
  object: SearchableObject;
  floor: Floor;
  matchLabel?: string;
  matchValue?: string;
}

interface MapSearchProps {
  floors: Floor[];
  objectConfigs: ObjectConfig[];
  selectedId: string | null;
  onSelect: (result: SearchResult) => void;
  onClear: () => void;
  onMatchesChange: (counts: Record<number, number>) => void;
}

type FieldIndex = Record<string, { label: string; value: string }[]>;

const colIndex = (col?: string) => (col || 'A').toUpperCase().charCodeAt(0) - 65;
const indexKey = (configId: number | null, objectId: string) => `${configId}:${objectId}`;
const MAX_RESULTS = 50;

// Loads data from all enabled object configs so objects can be found by field values (user name, hostname, ...)
async function buildFieldIndex(configs: ObjectConfig[]): Promise<FieldIndex> {
  const index: FieldIndex = {};
  const add = (configId: number, id: string, label: string, value: string) => {
    if (!id || !value) return;
    (index[indexKey(configId, id)] ||= []).push({ label, value });
  };

  await Promise.all(configs.filter(c => c.enabled).flatMap(config => config.mappings.map(async mapping => {
    try {
      if (config.type === 'sheet' && mapping.sheetId && mapping.sheetName) {
        const res = await axios.get('/api/sheets-data', {
          params: { spreadsheetId: mapping.sheetId, range: `${mapping.sheetName}!A:Z` }
        });
        const rows: any[][] = res.data.values || [];
        const idCol = colIndex(mapping.column);
        rows.forEach(row => {
          const id = String(row[idCol] ?? '');
          mapping.fields.forEach(f => add(config.id, id, f.name, String(row[colIndex(f.source)] ?? '')));
        });
      } else if (config.type === 'json' && mapping.jsonUrl) {
        const res = await axios.get(mapping.jsonUrl, { params: { _t: Date.now() } });
        const items = Array.isArray(res.data) ? res.data : [res.data];
        items.forEach((item: any) => {
          const id = String(item?.id ?? item?.objectId ?? item?.ID ?? '');
          mapping.fields.forEach(f => {
            const v = f.source.split('.').reduce((o: any, k) => o?.[k], item);
            add(config.id, id, f.name, v != null ? String(v) : '');
          });
        });
      }
    } catch (err) {
      console.error('Search: failed to load mapping data', err);
    }
  })));

  return index;
}

export const MapSearch: React.FC<MapSearchProps> = ({ floors, objectConfigs, selectedId, onSelect, onClear, onMatchesChange }) => {
  const [query, setQuery] = useState('');
  const [objects, setObjects] = useState<SearchableObject[]>([]);
  const [fieldIndex, setFieldIndex] = useState<FieldIndex>({});
  const [loading, setLoading] = useState(false);
  const loadedRef = useRef(false);

  // Data is loaded lazily on first focus to avoid hitting Sheets API for every visitor
  const loadData = async (force = false) => {
    if (loadedRef.current && !force) return;
    loadedRef.current = true;
    setLoading(true);
    try {
      const [objRes, idx] = await Promise.all([
        axios.get('/api/objects'),
        buildFieldIndex(objectConfigs)
      ]);
      setObjects(objRes.data);
      setFieldIndex(idx);
    } catch (err) {
      console.error('Search: failed to load objects', err);
      loadedRef.current = false;
    } finally {
      setLoading(false);
    }
  };

  // Reload when map data or configs change, but only if search was already used
  useEffect(() => {
    if (loadedRef.current) loadData(true);
  }, [floors, objectConfigs]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const floorById = new Map(floors.map(f => [f.id, f]));
    const out: SearchResult[] = [];

    for (const obj of objects) {
      const floor = floorById.get(obj.floor_id);
      if (!floor) continue;

      if (obj.objectId.toLowerCase().includes(q) || obj.publicId.toLowerCase().includes(q)) {
        out.push({ object: obj, floor });
        continue;
      }
      const match = fieldIndex[indexKey(obj.configId, obj.objectId)]?.find(f => f.value.toLowerCase().includes(q));
      if (match) out.push({ object: obj, floor, matchLabel: match.label, matchValue: match.value });
    }

    const order = new Map(floors.map((f, i) => [f.id, i]));
    return out.sort((a, b) => (order.get(a.floor.id)! - order.get(b.floor.id)!) ||
      (a.object.publicId || a.object.objectId).localeCompare(b.object.publicId || b.object.objectId, undefined, { numeric: true }));
  }, [query, objects, fieldIndex, floors]);

  useEffect(() => {
    const counts: Record<number, number> = {};
    results.forEach(r => { counts[r.floor.id] = (counts[r.floor.id] || 0) + 1; });
    onMatchesChange(counts);
  }, [results]);

  const clear = () => {
    setQuery('');
    onClear();
  };

  return (
    <div className="md:p-6 md:bg-white md:rounded-xl md:border md:border-stone-200 md:shadow-sm">
      <div className="flex items-center gap-2 text-stone-900 mb-4">
        <Search size={18} />
        <h2 className="font-semibold">Search PC</h2>
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
        <input
          type="text"
          value={query}
          onFocus={() => loadData()}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && results[0]) onSelect(results[0]);
            if (e.key === 'Escape') clear();
          }}
          placeholder="ID, name, user..."
          className="w-full pl-8 pr-8 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-400"
        />
        {loading ? (
          <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 animate-spin" />
        ) : query && (
          <button onClick={clear} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700">
            <X size={14} />
          </button>
        )}
      </div>

      {query.trim() && (
        <div className="mt-3 space-y-1 max-h-72 overflow-y-auto">
          {results.slice(0, MAX_RESULTS).map(r => {
            const isSelected = selectedId === r.object.id;
            return (
              <button
                key={r.object.id}
                onClick={() => onSelect(r)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-all flex items-start gap-2 ${
                  isSelected ? 'bg-amber-100 ring-1 ring-amber-400' : 'hover:bg-stone-50'
                }`}
              >
                <MapPin size={14} className={`mt-0.5 shrink-0 ${isSelected ? 'text-amber-600' : 'text-stone-400'}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-stone-900 truncate">{r.object.publicId || r.object.objectId}</span>
                    <span className="text-[10px] text-stone-500 shrink-0">{r.floor.name}</span>
                  </div>
                  {r.matchValue && (
                    <div className="text-stone-500 truncate">{r.matchLabel}: {r.matchValue}</div>
                  )}
                </div>
              </button>
            );
          })}
          {results.length > MAX_RESULTS && (
            <p className="text-[10px] text-stone-400 italic px-3">Showing first {MAX_RESULTS} of {results.length}. Refine the query.</p>
          )}
          {!loading && results.length === 0 && (
            <p className="text-xs text-stone-400 italic py-2">Nothing found.</p>
          )}
        </div>
      )}
    </div>
  );
};
