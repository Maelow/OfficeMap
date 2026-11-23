import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Stage, Layer, Rect, Line, Group, Text, Circle, Image as KonvaImage, Label, Tag } from 'react-konva';
import { MapElement, ObjectConfig, Floor } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import axios from 'axios';
import { ZoomIn, ZoomOut, Target, Printer, Tag as TagIcon, ChevronRight, X } from 'lucide-react';
import { MapBackground } from './MapBackground';
import Konva from 'konva';

interface MapViewProps {
  elements: MapElement[];
  objectConfigs: ObjectConfig[];
  floor?: Floor;
  highlight?: { elementId: string; nonce: number } | null;
  onClearHighlight?: () => void;
}

const HIGHLIGHT_MIN_SCALE = 1.5;

// Pulsing ring drawn around the object found by search
const HighlightRing = ({ x, y, radius }: { x: number; y: number; radius: number }) => {
  const ringRef = useRef<Konva.Circle>(null);
  useEffect(() => {
    const node = ringRef.current;
    if (!node) return;
    const anim = new Konva.Animation(frame => {
      const t = ((frame?.time || 0) % 1200) / 1200;
      node.scale({ x: 1 + t * 0.8, y: 1 + t * 0.8 });
      node.opacity(1 - t);
    }, node.getLayer() ?? undefined);
    anim.start();
    return () => { anim.stop(); };
  }, []);
  return (
    <Group x={x} y={y} listening={false}>
      <Circle radius={radius} stroke="#f59e0b" strokeWidth={3} strokeScaleEnabled={false} />
      <Circle ref={ringRef} radius={radius} stroke="#f59e0b" strokeWidth={4} strokeScaleEnabled={false} />
    </Group>
  );
};

const ImageElement = ({ url, ...props }: any) => {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const img = new window.Image();
    img.src = url;
    img.onload = () => setImage(img);
  }, [url]);
  return <KonvaImage image={image} {...props} />;
};

export const MapView: React.FC<MapViewProps> = ({ elements, objectConfigs, floor, highlight, onClearHighlight }) => {
  const [hoveredObject, setHoveredObject] = useState<any>(null);
  const [objectData, setObjectData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [scale, setScale] = useState(1);
  const [dimensions, setDimensions] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [showLabelSelector, setShowLabelSelector] = useState(false);
  const [activeLabelConfig, setActiveLabelConfig] = useState<{ configId: number, fieldName: string } | null>(null);
  const [labelsData, setLabelsData] = useState<Record<string, { value: string, color?: string }>>({});
  const [fetchingLabels, setFetchingLabels] = useState(false);
  const [viewAsLabel, setViewAsLabel] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [focusedObjectId, setFocusedObjectId] = useState<string | null>(null);
  const stageRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const highlightedEl = useMemo(
    () => (highlight ? elements.find(el => el.id === highlight.elementId && el.type === 'object') : undefined),
    [elements, highlight]
  );
  const centeredNonceRef = useRef<number | null>(null);

  const renderedElements = useMemo(() => {
    const topId = highlightedEl?.id || focusedObjectId;
    if (!topId) return elements;
    
    const focusedEl = elements.find(el => el.id === topId);
    if (!focusedEl) return elements;
    
    // Create a new array where the focused element is at the end (top)
    // The rest keep their relative order
    const others = elements.filter(el => el.id !== topId);
    return [...others, focusedEl];
  }, [elements, focusedObjectId, highlightedEl]);

  const centerMap = () => {
    if (stageRef.current && floor) {
      const stage = stageRef.current;
      const centerX = floor.center_x || 0;
      const centerY = floor.center_y || 0;
      
      stage.position({
        x: dimensions.width / 2 - centerX * scale,
        y: dimensions.height / 2 - centerY * scale
      });
      stage.batchDraw();
    }
  };

  useEffect(() => {
    centerMap();
  }, [floor?.id, dimensions.width, dimensions.height]);

  // Zoom to and center on the object found by search (once per selection)
  useEffect(() => {
    if (!highlight || !highlightedEl || !stageRef.current) return;
    if (centeredNonceRef.current === highlight.nonce) return;
    centeredNonceRef.current = highlight.nonce;

    const stage = stageRef.current;
    const newScale = Math.max(stage.scaleX(), HIGHLIGHT_MIN_SCALE);
    const { x = 0, y = 0 } = highlightedEl.data;
    stage.scale({ x: newScale, y: newScale });
    setScale(newScale);
    stage.position({
      x: dimensions.width / 2 - x * newScale,
      y: dimensions.height / 2 - y * newScale
    });
    stage.batchDraw();
  }, [highlight, highlightedEl, dimensions.width, dimensions.height]);

  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        const width = containerRef.current.offsetWidth;
        const height = containerRef.current.offsetHeight;
        setDimensions({ width, height });
        setIsMobile(width < 768);
      }
    };

    window.addEventListener('resize', updateSize);
    updateSize();
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const handlePrint = () => {
    if (!stageRef.current) return;
    
    // Hide tooltips and other UI elements if necessary
    setHoveredObject(null);
    setShowLabelSelector(false);
    
    const stage = stageRef.current;
    
    // Get the data URL of the stage
    // We use a high pixel ratio for better print quality
    const dataURL = stage.toDataURL({ pixelRatio: 2 });
    
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Print Floor - ${floor?.name || 'Office Map'}</title>
            <style>
              body { margin: 0; display: flex; justify-content: center; align-items: center; background: white; }
              img { max-width: 100%; height: auto; }
              @media print {
                @page { margin: 0; }
                body { margin: 0; }
                img { width: 100%; }
              }
            </style>
          </head>
          <body>
            <img src="${dataURL}" onload="window.print(); window.close();" />
          </body>
        </html>
      `);
      printWindow.document.close();
    }
  };

  const handleObjectHover = async (el: any) => {
    setHoveredObject(el);
    if (!el) {
      setObjectData(null);
      return;
    }

    const config = objectConfigs.find(c => c.id === el.data.configId);
    if (!config || !config.enabled) return;

    setLoading(true);
    try {
      const allDetails: any[] = [];
      
      for (const mapping of config.mappings) {
        try {
          if (config.type === 'sheet') {
            const range = `${mapping.sheetName}!A:Z`;
            const response = await axios.get('/api/sheets-data', {
              params: { spreadsheetId: mapping.sheetId, range }
            });

            const rows = response.data.values;
            if (!rows || rows.length === 0) continue;

            const idColIndex = (mapping.column || 'A').charCodeAt(0) - 65;
            const targetRow = rows.find((row: any) => String(row[idColIndex]) === String(el.data.objectId));

            if (targetRow) {
              mapping.fields.forEach(field => {
                const colIndex = field.source.charCodeAt(0) - 65;
                const value = targetRow[colIndex] || 'N/A';
                const dynamicColor = field.dynamicData?.find(dd => dd.value === String(value))?.color;
                allDetails.push({
                  label: field.name,
                  value: String(value),
                  color: dynamicColor
                });
              });
            }
          } else if (config.type === 'json' && mapping.jsonUrl) {
            const response = await axios.get(mapping.jsonUrl, {
              params: { _t: Date.now() }
            });
            const data = response.data;
            
            const findInJson = (obj: any, id: string): any => {
              if (Array.isArray(obj)) {
                return obj.find(item => String(item.id) === String(id) || String(item.objectId) === String(id) || String(item.ID) === String(id));
              }
              return String(obj.id) === String(id) ? obj : null;
            };

            const target = findInJson(data, el.data.objectId);
            if (target) {
              mapping.fields.forEach(field => {
                const value = field.source.split('.').reduce((o, i) => o?.[i], target);
                const valStr = value !== undefined ? String(value) : 'N/A';
                const dynamicColor = field.dynamicData?.find(dd => dd.value === valStr)?.color;
                allDetails.push({
                  label: field.name,
                  value: valStr,
                  color: dynamicColor
                });
              });
            }
          }
        } catch (err) {
          console.error('Error processing mapping:', err);
        }
      }

      setObjectData({
        name: config.name,
        id: el.data.objectId,
        details: allDetails,
        showName: el.data.showNameInView !== false,
        showId: el.data.showIdInView !== false
      });
    } catch (error) {
      console.error('Error fetching object data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectLabelField = async (configId: number, fieldName: string) => {
    if (activeLabelConfig?.configId === configId && activeLabelConfig?.fieldName === fieldName) {
      setActiveLabelConfig(null);
      setLabelsData({});
      return;
    }

    setFetchingLabels(true);
    setActiveLabelConfig({ configId, fieldName });
    const newLabelsData: Record<string, { value: string, color?: string }> = {};

    try {
      const config = objectConfigs.find(c => c.id === configId);
      if (!config) return;

      for (const mapping of config.mappings) {
        if (config.type === 'sheet') {
          const range = `${mapping.sheetName}!A:Z`;
          const response = await axios.get('/api/sheets-data', {
            params: { spreadsheetId: mapping.sheetId, range }
          });

          const rows = response.data.values;
          if (!rows || rows.length === 0) continue;

          const idColIndex = (mapping.column || 'A').charCodeAt(0) - 65;
          const field = mapping.fields.find(f => f.name === fieldName);
          if (!field) continue;
          const colIndex = field.source.charCodeAt(0) - 65;

          rows.forEach((row: any) => {
            const id = String(row[idColIndex]);
            const val = String(row[colIndex] || '');
            if (id && val) {
              const dynamicColor = field.dynamicData?.find(dd => dd.value === val)?.color;
              newLabelsData[id] = { value: val, color: dynamicColor };
            }
          });
        } else if (config.type === 'json' && mapping.jsonUrl) {
          const response = await axios.get(mapping.jsonUrl, {
            params: { _t: Date.now() }
          });
          const data = response.data;
          const field = mapping.fields.find(f => f.name === fieldName);
          if (!field) continue;

          const items = Array.isArray(data) ? data : [data];
          items.forEach((item: any) => {
            const id = String(item.id || item.objectId || item.ID);
            const val = String(field.source.split('.').reduce((o, i) => o?.[i], item) || '');
            if (id && val) {
              const dynamicColor = field.dynamicData?.find(dd => dd.value === val)?.color;
              newLabelsData[id] = { value: val, color: dynamicColor };
            }
          });
        }
      }
      setLabelsData(newLabelsData);
    } catch (err) {
      console.error('Error fetching labels data:', err);
    } finally {
      setFetchingLabels(false);
    }
  };

  const handleWheel = (e: any) => {
    e.evt.preventDefault();
    const scaleBy = 1.1;
    const stage = stageRef.current;
    const oldScale = stage.scaleX();

    const mousePointTo = {
      x: stage.getPointerPosition().x / oldScale - stage.x() / oldScale,
      y: stage.getPointerPosition().y / oldScale - stage.y() / oldScale,
    };

    const newScale = e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;

    stage.scale({ x: newScale, y: newScale });
    setScale(newScale);

    const newPos = {
      x: -(mousePointTo.x - stage.getPointerPosition().x / newScale) * newScale,
      y: -(mousePointTo.y - stage.getPointerPosition().y / newScale) * newScale,
    };
    stage.position(newPos);
    stage.batchDraw();
  };

  const getTooltipPosition = () => {
    if (!hoveredObject || !stageRef.current) return { left: 0, top: 0 };
    
    if (isMobile) {
      return {
        left: '50%',
        top: '50%',
        width: '90%',
        maxWidth: '320px',
        maxHeight: '80vh'
      };
    }

    const stage = stageRef.current;
    const pos = hoveredObject.data;
    
    // Calculate absolute position on screen
    const absX = (pos.x * stage.scaleX()) + stage.x();
    const absY = (pos.y * stage.scaleY()) + stage.y();
    
    return {
      left: absX + 300, // Offset for sidebar and padding
      top: absY + 100
    };
  };

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--background-color)' }}>
      <div className="absolute top-4 right-4 z-10 flex items-center bg-white/80 backdrop-blur shadow-sm rounded-lg p-1 border border-stone-200">
        <button onClick={() => {
          const stage = stageRef.current;
          const newScale = scale / 1.1;
          stage.scale({ x: newScale, y: newScale });
          setScale(newScale);
        }} className="p-1.5 hover:bg-stone-100 rounded transition-colors text-stone-600"><ZoomOut size={18}/></button>
        <span className="text-xs font-mono w-12 text-center text-stone-600">{Math.round(scale * 100)}%</span>
        <button onClick={() => {
          const stage = stageRef.current;
          const newScale = scale * 1.1;
          stage.scale({ x: newScale, y: newScale });
          setScale(newScale);
        }} className="p-1.5 hover:bg-stone-100 rounded transition-colors text-stone-600"><ZoomIn size={18}/></button>
        <div className="w-px h-6 bg-stone-200 mx-1" />
        <button onClick={centerMap} className="p-1.5 hover:bg-stone-100 rounded transition-colors text-stone-600" title="Center Map"><Target size={18}/></button>
        <div className="w-px h-6 bg-stone-200 mx-1" />
        <button 
          onClick={handlePrint} 
          className="p-1.5 hover:bg-stone-100 rounded transition-colors text-stone-600" 
          title="Print Floor"
        >
          <Printer size={18}/>
        </button>
        <div className="w-px h-6 bg-stone-200 mx-1" />
        <button 
          onClick={() => setShowLabelSelector(!showLabelSelector)} 
          className={`p-1.5 rounded transition-colors ${showLabelSelector ? 'bg-stone-900 text-white' : 'hover:bg-stone-100 text-stone-600'}`} 
          title="Display Labels"
        >
          <TagIcon size={18}/>
        </button>
      </div>

      <AnimatePresence>
        {showLabelSelector && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className="absolute top-16 right-4 z-20 w-64 bg-white/90 backdrop-blur-md border border-stone-200 rounded-xl shadow-xl overflow-hidden"
          >
            <div className="p-3 border-b border-stone-100 flex items-center justify-between bg-stone-50/50">
              <h4 className="text-xs font-bold text-stone-900 uppercase tracking-wider">Display Labels</h4>
              <button onClick={() => setShowLabelSelector(false)} className="text-stone-400 hover:text-stone-600"><X size={14}/></button>
            </div>
            <div className="p-2 max-h-80 overflow-y-auto">
              {objectConfigs.filter(c => c.enabled).map(config => (
                <div key={config.id} className="mb-2">
                  <div className="px-2 py-1 text-[10px] font-bold text-stone-400 uppercase tracking-widest">{config.name}</div>
                  <div className="space-y-1">
                    {config.mappings.flatMap(m => m.fields).filter((v, i, a) => a.findIndex(t => t.name === v.name) === i).map(field => {
                      const isActive = activeLabelConfig?.configId === config.id && activeLabelConfig?.fieldName === field.name;
                      return (
                        <button
                          key={field.name}
                          onClick={() => handleSelectLabelField(config.id, field.name)}
                          className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-all ${
                            isActive ? 'bg-stone-900 text-white' : 'hover:bg-stone-100 text-stone-600'
                          }`}
                        >
                          <span>{field.name}</span>
                          {isActive ? (
                            fetchingLabels ? <div className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" /> : <ChevronRight size={14} />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {objectConfigs.filter(c => c.enabled).length === 0 && (
                <p className="p-4 text-center text-xs text-stone-400 italic">No object configurations found.</p>
              )}
            </div>
            {activeLabelConfig && (
              <div className="p-2 border-t border-stone-100 bg-stone-50/50 space-y-2">
                <div className="flex items-center gap-2 px-1">
                  <input 
                    type="checkbox" 
                    id="viewAsLabel" 
                    checked={viewAsLabel} 
                    onChange={(e) => setViewAsLabel(e.target.checked)}
                    className="rounded border-stone-300 text-stone-900 focus:ring-stone-900 w-3 h-3"
                  />
                  <label htmlFor="viewAsLabel" className="text-xs text-stone-600 font-medium cursor-pointer select-none">
                    View as label
                  </label>
                </div>
                <button 
                  onClick={() => { setActiveLabelConfig(null); setLabelsData({}); }}
                  className="w-full py-1.5 text-[10px] font-bold text-red-500 hover:text-red-600 uppercase tracking-widest transition-colors border border-red-100 rounded bg-white"
                >
                  Clear Labels
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 relative flex flex-col overflow-hidden" ref={containerRef}>
        <div className="canvas-container w-full flex-1">
          <Stage 
            width={dimensions.width} 
            height={dimensions.height}
            draggable
            onWheel={handleWheel}
            ref={stageRef}
          >
            <Layer>
              {floor?.background_url && (
                <MapBackground 
                  url={floor.background_url} 
                  x={floor.background_x} 
                  y={floor.background_y} 
                  scale={floor.background_scale} 
                />
              )}
              {/* Grid lines for context */}
              {Array.from({ length: 100 }).map((_, i) => (
                <React.Fragment key={i}>
                  <Line points={[i * 50 - 2500, -2500, i * 50 - 2500, 2500]} stroke="#f1f5f9" strokeWidth={1} />
                  <Line points={[-2500, i * 50 - 2500, 2500, i * 50 - 2500]} stroke="#f1f5f9" strokeWidth={1} />
                </React.Fragment>
              ))}
              {renderedElements.map((el: any) => {
              const data = el.data;
              const rotation = data.rotation || 0;
              const isFocused = focusedObjectId === el.id;
              
              if (el.type === 'line' || el.type === 'wall' || el.type === 'window') {
                return (
                  <Line
                    key={el.id}
                    points={data.points}
                    stroke={data.stroke}
                    strokeWidth={data.strokeWidth}
                    lineCap="round"
                    lineJoin="round"
                    strokeScaleEnabled={false}
                    rotation={data.rotation || 0}
                    x={data.x || 0}
                    y={data.y || 0}
                    scaleX={data.scaleX || 1}
                    scaleY={data.scaleY || 1}
                  />
                );
              }
              
              if (el.type === 'image') {
                return (
                  <ImageElement
                    key={el.id}
                    url={data.url}
                    x={data.x}
                    y={data.y}
                    width={data.width}
                    height={data.height}
                    scaleX={data.scaleX || 1}
                    scaleY={data.scaleY || 1}
                    opacity={data.opacity || 1}
                    rotation={data.rotation || 0}
                  />
                );
              }

              if (el.type === 'furniture') {
                if (data.shape === 'circle') {
                  return (
                    <Circle
                      key={el.id}
                      x={data.x}
                      y={data.y}
                      radius={data.radius}
                      fill={data.fill}
                      stroke={data.stroke}
                      strokeWidth={data.strokeWidth}
                      rotation={rotation}
                      strokeScaleEnabled={false}
                    />
                  );
                }
                return (
                  <Rect
                    key={el.id}
                    x={data.x}
                    y={data.y}
                    width={data.width}
                    height={data.height}
                    fill={data.fill}
                    stroke={data.stroke}
                    strokeWidth={data.strokeWidth}
                    rotation={rotation}
                    strokeScaleEnabled={false}
                  />
                );
              }
              if (el.type === 'object') {
                const labelData = activeLabelConfig?.configId === data.configId && labelsData[data.objectId] 
                  ? labelsData[data.objectId] 
                  : null;
                
                const textToShow = (labelData && !viewAsLabel) ? labelData.value : (data.publicId || data.objectId);
                const dynamicFill = labelData?.color || data.fill || '#10b981';
                const dynamicStroke = labelData?.color ? labelData.color : (data.stroke || '#059669');

                return (
                  <Group
                    key={el.id}
                    x={data.x}
                    y={data.y}
                    rotation={rotation}
                    onMouseEnter={() => !isMobile && handleObjectHover(el)}
                    onMouseLeave={() => !isMobile && handleObjectHover(null)}
                    onClick={() => {
                      if (isMobile) {
                        handleObjectHover(el);
                      } else {
                        // On desktop, bring to front temporarily
                        setFocusedObjectId(el.id);
                      }
                    }}
                    onTap={() => {
                      if (isMobile) {
                        handleObjectHover(el);
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {data.shape === 'rect' ? (
                      <Rect
                        width={data.width || 30}
                        height={data.height || 30}
                        x={-(data.width || 30) / 2}
                        y={-(data.height || 30) / 2}
                        fill={dynamicFill}
                        stroke={dynamicStroke}
                        strokeWidth={2}
                        cornerRadius={4}
                      />
                    ) : (
                      <Circle radius={data.radius || 12} fill={dynamicFill} stroke={dynamicStroke} strokeWidth={2} />
                    )}
                    <Text
                      text={textToShow}
                      fontSize={data.fontSize || 9}
                      fill="white"
                      align="center"
                      verticalAlign="middle"
                      x={-(data.width || 30) / 2}
                      y={-(data.height || 30) / 2}
                      width={data.width || 30}
                      height={data.height || 30}
                      wrap="char"
                      ellipsis={true}
                    />
                    {labelData && viewAsLabel && (
                      <Label 
                        y={-(data.height || 30) / 2}
                        opacity={0.9}
                      >
                        <Tag 
                          fill="#1c1917" 
                          pointerDirection="down" 
                          pointerWidth={8} 
                          pointerHeight={6} 
                          cornerRadius={4}
                          shadowColor="black"
                          shadowBlur={4}
                          shadowOpacity={0.2}
                          shadowOffset={{x: 1, y: 1}}
                        />
                        <Text 
                          text={labelData.value} 
                          fontFamily="sans-serif"
                          fontSize={10} 
                          padding={6} 
                          fill="white"
                          align="center"
                        />
                      </Label>
                    )}
                  </Group>
                );
              }
              return null;
            })}
            {highlightedEl && (
              <HighlightRing
                x={highlightedEl.data.x || 0}
                y={highlightedEl.data.y || 0}
                radius={Math.max(
                  highlightedEl.data.shape === 'rect'
                    ? Math.hypot(highlightedEl.data.width || 30, highlightedEl.data.height || 30) / 2
                    : highlightedEl.data.radius || 12,
                  12
                ) + 8}
              />
            )}
          </Layer>
        </Stage>
        </div>
      </div>

      {highlightedEl && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 bg-amber-100 border border-amber-300 text-amber-900 text-xs font-medium rounded-lg pl-3 pr-1 py-1 shadow-sm">
          <Target size={14} />
          <span>{floor?.name}: {highlightedEl.data.publicId || highlightedEl.data.objectId}</span>
          <button
            onClick={() => onClearHighlight?.()}
            className="p-1 hover:bg-amber-200 rounded"
            title="Clear highlight"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <AnimatePresence>
        {hoveredObject && (
          <motion.div
            initial={isMobile ? { opacity: 0, x: "-50%", y: "-45%", scale: 0.95 } : { opacity: 0, y: 10, scale: 0.95 }}
            animate={isMobile ? { opacity: 1, x: "-50%", y: "-50%", scale: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={isMobile ? { opacity: 0, x: "-50%", y: "-45%", scale: 0.95 } : { opacity: 0, scale: 0.95 }}
            className={`fixed z-50 ${isMobile ? 'pointer-events-auto' : 'pointer-events-none'}`}
            style={getTooltipPosition()}
          >
            <div className="bg-white/90 backdrop-blur-md border border-stone-200 p-4 rounded-xl shadow-xl min-w-[240px] relative max-h-[80vh] overflow-y-auto">
              {isMobile && (
                <button 
                  onClick={() => handleObjectHover(null)}
                  className="absolute top-2 right-2 p-1 hover:bg-stone-100 rounded-full text-stone-400 transition-colors"
                >
                  <X size={16} />
                </button>
              )}
              {loading ? (
                <div className="flex items-center gap-2 text-stone-500 py-4">
                  <div className="w-4 h-4 border-2 border-stone-300 border-t-stone-600 rounded-full animate-spin" />
                  <span className="text-sm">Loading data...</span>
                </div>
              ) : objectData ? (
                <div>
                  <div className="flex items-baseline gap-2 mb-2 border-b border-stone-100 pb-2 pr-6">
                    {objectData.showName && <h3 className="font-semibold text-stone-900">{objectData.name}</h3>}
                    {objectData.showId && <span className="text-xs font-mono text-stone-500">#{objectData.id}</span>}
                  </div>
                  {objectData.error ? (
                    <p className="text-xs text-red-500">{objectData.error}</p>
                  ) : (
                    <div className="space-y-1.5">
                      {objectData.details.map((d: any, i: number) => (
                        <div key={i} className="flex justify-between gap-4 text-xs">
                          <span className="text-stone-500 uppercase tracking-wider font-medium">{d.label}:</span>
                          <span 
                            className="text-stone-900 font-semibold px-1.5 py-0.5 rounded"
                            style={d.color ? { backgroundColor: d.color, color: '#fff' } : {}}
                          >
                            {d.value}
                          </span>
                        </div>
                      ))}
                      {objectData.details.length === 0 && !loading && (
                        <p className="text-[10px] text-stone-400 italic">No data found for this ID.</p>
                      )}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
