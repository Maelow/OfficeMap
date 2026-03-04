import React, { useState, useEffect, useRef } from 'react';
import { Stage, Layer, Rect, Line, Group, Text, Circle, Transformer, Image as KonvaImage, RegularPolygon } from 'react-konva';
import { MapElement, ObjectConfig, Floor, MapHistoryEntry } from '../types';
import { LucideIcon, MousePointer2, Square, Minus, Table, Box, Trash2, Save, Undo2, ZoomIn, ZoomOut, CheckCircle2, Target, Move, Circle as CircleIcon, Palette, Copy, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Image as ImageIcon, ImagePlus, Type, Bold, Italic, AlignCenter, Triangle, History as HistoryIcon, X, Loader2, Clock, User, Download, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import axios from 'axios';

import { MapBackground } from './MapBackground';

interface MapEditorProps {
  floor: Floor;
  elements: MapElement[];
  objectConfigs: ObjectConfig[];
  onSave: (elements: Partial<MapElement>[], backgroundTransform?: { x: number, y: number, scale: number }, versionName?: string, centerPos?: { x: number, y: number }) => void;
  adminPassword: string;
  sessionToken?: string | null;
  onDirtyChange?: (isDirty: boolean) => void;
  onRollback?: () => void;
}

type Tool = 'select' | 'line' | 'shapes' | 'object' | 'image' | 'text' | 'center';

const ImageElement = ({ url, ...props }: any) => {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const img = new window.Image();
    img.src = url;
    img.onload = () => setImage(img);
  }, [url]);
  return <KonvaImage image={image} {...props} />;
};

export const MapEditor: React.FC<MapEditorProps> = ({ floor, elements: initialElements, objectConfigs, onSave, adminPassword: password, sessionToken, onDirtyChange, onRollback }) => {
  const [elements, setElements] = useState<any[]>(initialElements.map(el => ({ ...el, ...el.data })));
  const [initialState, setInitialState] = useState<any[]>(initialElements.map(el => ({ ...el, ...el.data })));
  const [history, setHistory] = useState<any[][]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tool, setTool] = useState<Tool>('select');
  const [isDrawing, setIsDrawing] = useState(false);
  const [newElement, setNewElement] = useState<any>(null);
  const [selectedObjectConfigId, setSelectedObjectConfigId] = useState<number | null>(null);
  const [objectId, setObjectId] = useState('');
  const [publicId, setPublicId] = useState('');
  const [scale, setScale] = useState(1);
  const [isSaved, setIsSaved] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [floorHistory, setFloorHistory] = useState<MapHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [versionName, setVersionName] = useState('');
  const [confirmRollbackId, setConfirmRollbackId] = useState<number | null>(null);
  const [dimensions, setDimensions] = useState({ width: window.innerWidth, height: window.innerHeight });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight
        });
      }
    };

    window.addEventListener('resize', updateSize);
    updateSize();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        // Don't delete if we're typing in an input
        if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
          return;
        }
        handleDelete();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedIds, elements]); // Need elements and selectedIds in dependency for handleDelete to work correctly if it's not using functional updates (it is using functional updates for elements but selectedIds is used)


  const fetchFloorHistory = async () => {
    setLoadingHistory(true);
    try {
      const headers: any = {};
      if (password) headers['x-admin-password'] = password;
      if (sessionToken) headers['x-auth-token'] = sessionToken;
      const res = await axios.get(`/api/floors/${floor.id}/history`, { headers });
      setFloorHistory(res.data);
    } catch (err) {
      console.error('Failed to fetch floor history', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleRollback = async (historyId: number) => {
    try {
      const headers: any = {};
      if (password) headers['x-admin-password'] = password;
      if (sessionToken) headers['x-auth-token'] = sessionToken;
      const res = await axios.post(`/api/floors/${floor.id}/rollback`, { historyId }, { headers });
      
      // Update local state with rolled back elements
      const rolledBackElements = res.data.elements.map((el: any) => ({ ...el, ...el.data }));
      setElements(rolledBackElements);
      setInitialState(rolledBackElements);
      setShowHistoryModal(false);
      setConfirmRollbackId(null);
      if (onRollback) {
        onRollback();
      }
    } catch (err) {
      console.error('Rollback failed', err);
    }
  };

  // Check for unsaved changes
  useEffect(() => {
    if (onDirtyChange) {
      // Simple comparison - in a real app might need deep comparison ignoring some fields
      const isDirty = JSON.stringify(elements) !== JSON.stringify(initialState);
      onDirtyChange(isDirty);
    }
  }, [elements, initialState, onDirtyChange]);

  // New states for shapes and colors
  const [furnitureShape, setFurnitureShape] = useState<'rect' | 'circle' | 'triangle'>('rect');
  const [furnitureFill, setFurnitureFill] = useState('#e7e5e4');
  const [furnitureStroke, setFurnitureStroke] = useState('#a8a29e');
  const [objectColor, setObjectColor] = useState('#10b981');
  const [objectStroke, setObjectStroke] = useState('#059669');
  const [objectShape, setObjectShape] = useState<'circle' | 'rect'>('circle');
  const [objectFontSize, setObjectFontSize] = useState(10);
  const [lineColor, setLineColor] = useState('#1c1917');
  const [lineWidth, setLineWidth] = useState(4);
  const [textSettings, setTextSettings] = useState({
    fontSize: 16,
    fill: '#1c1917',
    fontStyle: 'normal',
    text: 'New Text'
  });
  const [recentColors, setRecentColors] = useState<string[]>(['#10b981', '#ef4444', '#3b82f6', '#f59e0b', '#1c1917']);
  const [centerPos, setCenterPos] = useState({ x: floor.center_x || 0, y: floor.center_y || 0 });

  const stageRef = useRef<any>(null);
  const transformerRef = useRef<any>(null);

  // Derived state for selected elements
  const selectedElements = elements.filter(el => selectedIds.includes(el.id));
  const singleSelectedElement = selectedElements.length === 1 ? selectedElements[0] : null;

  useEffect(() => {
    if (tool !== 'select') {
      setSelectedIds([]);
    }
  }, [tool]);

  const addRecentColor = (color: string) => {
    if (!recentColors.includes(color)) {
      setRecentColors(prev => [color, ...prev.slice(0, 4)]);
    }
  };

  // Background transformation state
  const [bgTransform, setBgTransform] = useState({
    x: floor.background_x || 0,
    y: floor.background_y || 0,
    scale: floor.background_scale || 1
  });

  useEffect(() => {
    const init = initialElements.map(el => ({ ...el, ...el.data }));
    setElements(init);
    setInitialState(init);
    setBgTransform({
      x: floor.background_x || 0,
      y: floor.background_y || 0,
      scale: floor.background_scale || 1
    });
    setHistory([]);
  }, [initialElements, floor]);

  const saveToHistory = () => {
    setHistory([...history, elements]);
  };

  const handleUndo = () => {
    if (history.length > 0) {
      const previous = history[history.length - 1];
      setElements(previous);
      setHistory(history.slice(0, -1));
      setSelectedIds([]);
    }
  };

  const handleMouseDown = (e: any) => {
    if (tool === 'select') {
      const clickedOnEmpty = e.target === e.target.getStage();
      if (clickedOnEmpty) {
        setSelectedIds([]);
      }
      return;
    }

    const stage = e.target.getStage();
    const pos = stage.getRelativePointerPosition();
    setIsDrawing(true);
    saveToHistory();

    const id = Math.random().toString(36).substr(2, 9);

    if (tool === 'line') {
      setNewElement({
        id,
        type: 'line',
        x: pos.x,
        y: pos.y,
        points: [0, 0, 0, 0],
        stroke: lineColor,
        strokeWidth: lineWidth,
        rotation: 0,
      });
    } else if (tool === 'shapes') {
      setNewElement({
        id,
        type: 'furniture',
        shape: furnitureShape,
        x: pos.x,
        y: pos.y,
        width: 0,
        height: 0,
        radius: 0,
        fill: furnitureFill,
        stroke: furnitureStroke,
        strokeWidth: 1,
        rotation: 0,
      });
    } else if (tool === 'object') {
      if (!selectedObjectConfigId || objectId.length === 0) {
        // alert('Please select an object type and enter an ID');
        setIsDrawing(false);
        return;
      }
      const config = objectConfigs.find(c => c.id === selectedObjectConfigId);
      const el = {
        id,
        type: 'object',
        shape: objectShape,
        x: pos.x,
        y: pos.y,
        width: 30,
        height: 30,
        radius: 15,
        configId: selectedObjectConfigId,
        objectId,
        publicId,
        showNameInView: true,
        showIdInView: true,
        label: `${config?.name}: ${objectId}`,
        fill: objectColor,
        stroke: objectStroke,
        fontSize: objectFontSize,
        rotation: 0,
      };
      setElements([...elements, el]);
      setIsDrawing(false);
      setTool('select');
      setSelectedIds([id]);
    } else if (tool === 'text') {
      const el = {
        id,
        type: 'text',
        x: pos.x,
        y: pos.y,
        text: textSettings.text,
        fontSize: textSettings.fontSize,
        fill: textSettings.fill,
        fontStyle: textSettings.fontStyle,
        rotation: 0,
      };
      setElements([...elements, el]);
      setIsDrawing(false);
      setTool('select');
      setSelectedIds([id]);
    }
  };

  const handleMouseMove = (e: any) => {
    if (!isDrawing || !newElement) return;

    const stage = e.target.getStage();
    const pos = stage.getRelativePointerPosition();

    if (tool === 'line') {
      setNewElement({
        ...newElement,
        points: [0, 0, pos.x - newElement.x, pos.y - newElement.y],
      });
    } else if (tool === 'shapes') {
      if (furnitureShape === 'rect') {
        setNewElement({
          ...newElement,
          width: pos.x - newElement.x,
          height: pos.y - newElement.y,
        });
      } else {
        const dx = pos.x - newElement.x;
        const dy = pos.y - newElement.y;
        setNewElement({
          ...newElement,
          radius: Math.sqrt(dx * dx + dy * dy),
        });
      }
    }
  };

  const handleMouseUp = () => {
    if (!isDrawing || !newElement) return;

    setElements([...elements, newElement]);
    setNewElement(null);
    setIsDrawing(false);
  };

  const handleDelete = () => {
    if (selectedIds.length > 0) {
      saveToHistory();
      setElements(elements.filter(el => !selectedIds.includes(el.id)));
      setSelectedIds([]);
    }
  };

  const handleDuplicate = () => {
    if (selectedIds.length === 0) return;
    saveToHistory();
    
    const newElements = [...elements];
    const newSelectedIds: string[] = [];

    selectedIds.forEach(id => {
      const el = elements.find(e => e.id === id);
      if (el) {
        const newId = Math.random().toString(36).substr(2, 9);
        const duplicated = { 
          ...el, 
          id: newId,
          x: (el.x || 0) + 20,
          y: (el.y || 0) + 20
        };
        newElements.push(duplicated);
        newSelectedIds.push(newId);
      }
    });

    setElements(newElements);
    setSelectedIds(newSelectedIds);
  };

  const handleMoveLayer = (direction: 'up' | 'down') => {
    if (selectedIds.length === 0) return;
    
    // Only support single element layer moving for now to avoid complexity
    if (selectedIds.length > 1) return;
    
    const selectedId = selectedIds[0];
    const index = elements.findIndex(el => el.id === selectedId);
    if (index === -1) return;

    const newElements = [...elements];
    if (direction === 'up' && index < elements.length - 1) {
      [newElements[index], newElements[index + 1]] = [newElements[index + 1], newElements[index]];
    } else if (direction === 'down' && index > 0) {
      [newElements[index], newElements[index - 1]] = [newElements[index - 1], newElements[index]];
    }
    
    saveToHistory();
    setElements(newElements);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      const headers: any = { 'Content-Type': 'multipart/form-data' };
      if (password) headers['x-admin-password'] = password;
      if (sessionToken) headers['x-auth-token'] = sessionToken;

      const res = await axios.post('/api/upload', formData, { headers });
      
      // Load image to get dimensions
      const img = new window.Image();
      img.src = res.data.url;
      img.onload = () => {
        saveToHistory();
        const id = Math.random().toString(36).substr(2, 9);
        const newEl = {
          id,
          type: 'image',
          url: res.data.url,
          x: 100,
          y: 100,
          width: img.width,
          height: img.height,
          scaleX: 1,
          scaleY: 1,
          opacity: 1,
          rotation: 0,
        };
        setElements([...elements, newEl]);
        setSelectedIds([id]);
        setTool('select');
      };
    } catch (err) {
      console.error(err);
      // alert('Failed to upload image');
    }
  };

  const handleImageReplace = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedElement || selectedElement.type !== 'image') return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      const headers: any = { 'Content-Type': 'multipart/form-data' };
      if (password) headers['x-admin-password'] = password;
      if (sessionToken) headers['x-auth-token'] = sessionToken;

      const res = await axios.post('/api/upload', formData, { headers });
      
      // Load new image to get dimensions
      const img = new window.Image();
      img.src = res.data.url;
      img.onload = () => {
        saveToHistory();
        
        // We want to preserve the rendered size.
        // Current rendered width = selectedElement.width * selectedElement.scaleX
        // New rendered width = img.width * newScaleX
        // So: newScaleX = (selectedElement.width * selectedElement.scaleX) / img.width
        
        const currentRenderedWidth = (selectedElement.width || 0) * (selectedElement.scaleX || 1);
        const currentRenderedHeight = (selectedElement.height || 0) * (selectedElement.scaleY || 1);
        
        const newScaleX = currentRenderedWidth / img.width;
        const newScaleY = currentRenderedHeight / img.height;

        updateSelectedObject({
          url: res.data.url,
          width: img.width,
          height: img.height,
          scaleX: newScaleX,
          scaleY: newScaleY
        });
      };
    } catch (err) {
      console.error(err);
      // alert('Failed to replace image');
    }
  };

  const handleImageDownload = () => {
    if (!selectedElement || selectedElement.type !== 'image' || !selectedElement.url) return;
    
    const link = document.createElement('a');
    link.href = selectedElement.url;
    link.download = `image-${selectedElement.id}.png`; // Browser might ignore filename for cross-origin
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const adjustColor = (color: string, amount: number) => {
    return '#' + color.replace(/^#/, '').replace(/../g, color => ('0' + Math.min(255, Math.max(0, parseInt(color, 16) + amount)).toString(16)).substr(-2));
  };

  const handleSave = () => {
    const formatted = elements.map(el => {
      const { id, type, ...data } = el;
      return { id, type, data };
    });
    onSave(formatted, bgTransform, versionName, centerPos);
    setVersionName('');
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const updateSelectedObject = (updates: Partial<any>) => {
    if (selectedIds.length === 0) return;
    saveToHistory();
    setElements(elements.map(el => {
      if (selectedIds.includes(el.id)) {
        return { ...el, ...updates };
      }
      return el;
    }));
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

  const renderElement = (el: any) => {
    const isSelected = selectedIds.includes(el.id);
    const commonProps = {
      id: el.id,
      onClick: (e: any) => {
        if (tool === 'select') {
          const isMulti = e.evt.shiftKey;
          if (isMulti) {
            if (isSelected) {
              setSelectedIds(selectedIds.filter(id => id !== el.id));
            } else {
              setSelectedIds([...selectedIds, el.id]);
            }
          } else {
            if (!isSelected) {
              setSelectedIds([el.id]);
            }
          }
        }
      },
      onTap: (e: any) => {
        if (tool === 'select') {
          setSelectedIds([el.id]);
        }
      },
      draggable: tool === 'select' && isSelected,
      onDragStart: () => {
        if (tool === 'select') saveToHistory();
      },
      onDragEnd: (e: any) => {
        // If dragging one of the selected elements, move all selected elements
        if (isSelected) {
          const dx = e.target.x() - el.x;
          const dy = e.target.y() - el.y;

          const newElements = elements.map(item => {
            if (selectedIds.includes(item.id)) {
              return { 
                ...item, 
                x: item.x + dx, 
                y: item.y + dy 
              };
            }
            return item;
          });
          setElements(newElements);
          
          // Reset the dragged node position to avoid double movement visual glitch
          // (since we updated state, React will re-render with new positions)
          e.target.position({ x: el.x + dx, y: el.y + dy });
        }
      },
      onTransformEnd: (e: any) => {
        const node = e.target;
        const scaleX = node.scaleX();
        const scaleY = node.scaleY();
        
        saveToHistory();
        setElements(elements.map(item => {
          if (item.id === el.id) {
            if (item.type === 'line' || item.type === 'wall' || item.type === 'window') {
              const p = item.points || [0, 0, 0, 0];
              // Bake scale into points and reset scale to 1
              const newPoints = [
                p[0] * scaleX,
                p[1] * scaleY,
                p[2] * scaleX,
                p[3] * scaleY
              ];
              
              node.scaleX(1);
              node.scaleY(1);

              return {
                ...item,
                x: node.x(),
                y: node.y(),
                points: newPoints,
                scaleX: 1,
                scaleY: 1,
                rotation: node.rotation(),
              };
            }
            
            if (item.type === 'image') {
              // For images, we want to preserve scaleX/scaleY instead of baking it into width/height
              // This allows for percentage-based scaling relative to original size
              return {
                ...item,
                x: node.x(),
                y: node.y(),
                scaleX: scaleX,
                scaleY: scaleY,
                rotation: node.rotation(),
              };
            }
            
            // reset scale to 1 and apply to width/height or radius for others
            node.scaleX(1);
            node.scaleY(1);

            if (item.type === 'furniture' && (item.shape === 'circle' || item.shape === 'triangle')) {
              return {
                ...item,
                x: node.x(),
                y: node.y(),
                radius: item.radius * scaleX,
                rotation: node.rotation(),
              };
            }
            if (item.type === 'object') {
              return {
                ...item,
                x: node.x(),
                y: node.y(),
                width: Math.max(5, (item.width || 30) * scaleX),
                height: Math.max(5, (item.height || 30) * scaleY),
                radius: (item.radius || 15) * scaleX,
                fontSize: (item.fontSize || 10) * scaleX,
                rotation: node.rotation(),
              };
            }
            if (item.type === 'text') {
              return {
                ...item,
                x: node.x(),
                y: node.y(),
                fontSize: (item.fontSize || 16) * scaleX,
                rotation: node.rotation(),
              };
            }
            return {
              ...item,
              x: node.x(),
              y: node.y(),
              width: Math.max(5, (item.width || 0) * scaleX),
              height: Math.max(5, (item.height || 0) * scaleY),
              rotation: node.rotation(),
            };
          }
          return item;
        }));
      }
    };

    if (el.type === 'line' || el.type === 'wall' || el.type === 'window') {
      return (
        <Line
          key={el.id}
          {...commonProps}
          points={el.points}
          stroke={el.stroke}
          strokeWidth={el.strokeWidth}
          lineCap="round"
          lineJoin="round"
          opacity={isSelected ? 0.5 : 1}
          strokeScaleEnabled={false}
          rotation={el.rotation || 0}
          x={el.x || 0}
          y={el.y || 0}
          scaleX={el.scaleX || 1}
          scaleY={el.scaleY || 1}
        />
      );
    }

    if (el.type === 'image') {
      return (
        <ImageElement
          key={el.id}
          {...commonProps}
          url={el.url}
          x={el.x}
          y={el.y}
          width={el.width}
          height={el.height}
          scaleX={el.scaleX || 1}
          scaleY={el.scaleY || 1}
          opacity={el.opacity || 1}
          rotation={el.rotation || 0}
          stroke={isSelected ? '#ef4444' : undefined}
          strokeWidth={isSelected ? 2 : 0}
        />
      );
    }

    if (el.type === 'furniture') {
      if (el.shape === 'circle') {
        return (
          <Circle
            key={el.id}
            {...commonProps}
            x={el.x}
            y={el.y}
            radius={el.radius}
            fill={el.fill}
            stroke={isSelected ? '#ef4444' : el.stroke}
            strokeWidth={el.strokeWidth}
            rotation={el.rotation || 0}
            strokeScaleEnabled={false}
          />
        );
      }
      if (el.shape === 'triangle') {
        return (
          <RegularPolygon
            key={el.id}
            {...commonProps}
            x={el.x}
            y={el.y}
            sides={3}
            radius={el.radius}
            fill={el.fill}
            stroke={isSelected ? '#ef4444' : el.stroke}
            strokeWidth={el.strokeWidth}
            rotation={el.rotation || 0}
            strokeScaleEnabled={false}
          />
        );
      }
      return (
        <Rect
          key={el.id}
          {...commonProps}
          x={el.x}
          y={el.y}
          width={el.width}
          height={el.height}
          fill={el.fill}
          stroke={isSelected ? '#ef4444' : el.stroke}
          strokeWidth={el.strokeWidth}
          rotation={el.rotation || 0}
          strokeScaleEnabled={false}
        />
      );
    }

    if (el.type === 'object') {
      return (
        <Group key={el.id} {...commonProps} x={el.x} y={el.y} rotation={el.rotation || 0}>
          {el.shape === 'rect' ? (
            <Rect
              width={el.width || 30}
              height={el.height || 30}
              x={-(el.width || 30) / 2}
              y={-(el.height || 30) / 2}
              fill={el.fill || '#10b981'}
              stroke={isSelected ? '#ef4444' : (el.stroke || '#059669')}
              strokeWidth={2}
              cornerRadius={4}
            />
          ) : (
            <Circle radius={el.radius || 15} fill={el.fill || '#10b981'} stroke={isSelected ? '#ef4444' : (el.stroke || '#059669')} strokeWidth={2} />
          )}
          <Text
            text={el.publicId || el.objectId}
            fontSize={el.fontSize || 10}
            fill="white"
            align="center"
            verticalAlign="middle"
            x={-(el.width || 30) / 2}
            y={-(el.height || 30) / 2}
            width={el.width || 30}
            height={el.height || 30}
          />
        </Group>
      );
    }

    if (el.type === 'text') {
      return (
        <Text
          key={el.id}
          {...commonProps}
          text={el.text}
          fontSize={el.fontSize}
          fill={el.fill}
          fontStyle={el.fontStyle}
          rotation={el.rotation || 0}
          x={el.x}
          y={el.y}
          scaleX={el.scaleX || 1}
          scaleY={el.scaleY || 1}
        />
      );
    }

    return null;
  };

  const selectedElement = elements.find(el => selectedIds.includes(el.id));
  const isMultiSelect = selectedIds.length > 1;

  return (
    <div className="flex flex-col h-full relative" style={{ backgroundColor: 'var(--background-color)' }}>
      {/* Top Toolbar - Tools & Actions */}
      <div className="flex flex-col border-b border-stone-200 bg-white shadow-sm z-20">
        <div className="flex items-center gap-2 p-2 border-b border-stone-100">
          <div className="flex items-center gap-1 bg-stone-50 p-1 rounded-lg border border-stone-100">
            <ToolbarButton active={tool === 'select'} onClick={() => setTool('select')} icon={MousePointer2} label="Select" />
            <div className="w-px h-6 bg-stone-200 mx-1" />
            <ToolbarButton active={tool === 'line'} onClick={() => setTool('line')} icon={Minus} label="Line" />
            <ToolbarButton active={tool === 'shapes'} onClick={() => setTool('shapes')} icon={Square} label="Shapes" />
            <ToolbarButton active={tool === 'object'} onClick={() => setTool('object')} icon={Box} label="Object" />
            <ToolbarButton active={tool === 'text'} onClick={() => setTool('text')} icon={Type} label="Text" />
            <ToolbarButton active={tool === 'center'} onClick={() => setTool('center')} icon={Target} label="Center" />
            <div className="relative">
              <ToolbarButton active={tool === 'image'} onClick={() => {}} icon={ImagePlus} label="Image" />
              <input 
                type="file" 
                accept="image/*" 
                className="absolute inset-0 opacity-0 cursor-pointer" 
                onChange={handleImageUpload}
                title="Upload Image"
              />
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
             <button
              onClick={() => {
                fetchFloorHistory();
                setShowHistoryModal(true);
              }}
              className="p-2 text-stone-600 hover:bg-stone-100 rounded-md transition-colors"
              title="Map History"
            >
              <HistoryIcon size={20} />
            </button>
             <button
              onClick={handleUndo}
              disabled={history.length === 0}
              className="p-2 text-stone-600 hover:bg-stone-100 rounded-md disabled:opacity-30 transition-colors"
              title="Undo"
            >
              <Undo2 size={20} />
            </button>
            <div className="w-px h-6 bg-stone-200 mx-2" />
            <button
              onClick={handleSave}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md transition-all ${
                isSaved ? 'bg-emerald-600 text-white' : 'bg-stone-900 text-white hover:bg-stone-800'
              }`}
            >
              {isSaved ? <CheckCircle2 size={18} /> : <Save size={18} />}
              <span className="text-sm font-medium">{isSaved ? 'Saved!' : 'Save'}</span>
            </button>
          </div>
        </div>

        {/* Second Toolbar - Contextual Settings */}
        <div className="flex items-center gap-4 p-2 min-h-[48px] bg-stone-50/50 overflow-x-auto">
          {/* Selection Actions */}
          {selectedIds.length > 0 && tool === 'select' && (
            <div className="flex items-center gap-2 animate-in fade-in slide-in-from-top-1">
              <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-stone-200 shadow-sm">
                <button onClick={() => handleMoveLayer('up')} disabled={isMultiSelect} className="p-1.5 hover:bg-stone-100 rounded text-stone-600 transition-colors disabled:opacity-30" title="Bring Forward"><ChevronUp size={16}/></button>
                <button onClick={() => handleMoveLayer('down')} disabled={isMultiSelect} className="p-1.5 hover:bg-stone-100 rounded text-stone-600 transition-colors disabled:opacity-30" title="Send Backward"><ChevronDown size={16}/></button>
                <div className="w-px h-4 bg-stone-300 mx-1" />
                <button onClick={handleDuplicate} className="p-1.5 hover:bg-stone-100 rounded text-stone-600 transition-colors" title="Duplicate"><Copy size={16}/></button>
                <div className="w-px h-4 bg-stone-300 mx-1" />
                <button onClick={handleDelete} className="p-1.5 hover:bg-red-50 rounded text-red-600 transition-colors" title="Delete"><Trash2 size={16}/></button>
              </div>
              <div className="w-px h-6 bg-stone-300 mx-2" />
            </div>
          )}

          {/* Line Settings */}
          {(tool === 'line' || (selectedElement?.type === 'line' || selectedElement?.type === 'wall' || selectedElement?.type === 'window')) && !isMultiSelect && (
            <div className="flex items-center gap-3 animate-in fade-in slide-in-from-left-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Color</span>
                <input 
                  type="color" 
                  className="w-6 h-6 border rounded cursor-pointer"
                  value={selectedElement?.type ? selectedElement.stroke : lineColor}
                  onChange={(e) => {
                    const color = e.target.value;
                    if (selectedElement?.id) updateSelectedObject({ stroke: color });
                    else setLineColor(color);
                    addRecentColor(color);
                  }}
                />
                <div className="flex items-center gap-0.5 ml-1">
                  {recentColors.map(c => (
                    <button
                      key={c}
                      className="w-3 h-3 rounded-full border border-stone-200"
                      style={{ backgroundColor: c }}
                      onClick={() => {
                        if (selectedElement?.id) updateSelectedObject({ stroke: c });
                        else setLineColor(c);
                        addRecentColor(c);
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Width</span>
                <input 
                  type="number" 
                  className="w-12 px-2 py-1 text-xs border border-stone-200 rounded bg-white"
                  value={selectedElement?.id ? selectedElement.strokeWidth : lineWidth}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    if (!isNaN(val)) {
                      if (selectedElement?.id) updateSelectedObject({ strokeWidth: val });
                      else setLineWidth(val);
                    }
                  }}
                />
              </div>
            </div>
          )}

          {/* Shape Settings */}
          {(tool === 'shapes' || selectedElement?.type === 'furniture') && !isMultiSelect && (
            <div className="flex items-center gap-4 animate-in fade-in slide-in-from-left-2">
              <div className="flex items-center gap-1 bg-white p-0.5 rounded border border-stone-200">
                <button 
                  onClick={() => {
                    if (selectedElement?.type === 'furniture') updateSelectedObject({ shape: 'rect' });
                    else setFurnitureShape('rect');
                  }}
                  className={`p-1.5 rounded ${ (selectedElement?.type === 'furniture' ? selectedElement.shape === 'rect' : furnitureShape === 'rect') ? 'bg-stone-900 text-white' : 'text-stone-500'}`}
                >
                  <Square size={14} />
                </button>
                <button 
                  onClick={() => {
                    if (selectedElement?.type === 'furniture') updateSelectedObject({ shape: 'circle' });
                    else setFurnitureShape('circle');
                  }}
                  className={`p-1.5 rounded ${ (selectedElement?.type === 'furniture' ? selectedElement.shape === 'circle' : furnitureShape === 'circle') ? 'bg-stone-900 text-white' : 'text-stone-500'}`}
                >
                  <CircleIcon size={14} />
                </button>
                <button 
                  onClick={() => {
                    if (selectedElement?.type === 'furniture') updateSelectedObject({ shape: 'triangle' });
                    else setFurnitureShape('triangle');
                  }}
                  className={`p-1.5 rounded ${ (selectedElement?.type === 'furniture' ? selectedElement.shape === 'triangle' : furnitureShape === 'triangle') ? 'bg-stone-900 text-white' : 'text-stone-500'}`}
                >
                  <Triangle size={14} />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Fill</span>
                <input 
                  type="color" 
                  className="w-6 h-6 border rounded cursor-pointer"
                  value={selectedElement?.type === 'furniture' ? selectedElement.fill : furnitureFill}
                  onChange={(e) => {
                    const color = e.target.value;
                    if (selectedElement?.type === 'furniture') updateSelectedObject({ fill: color });
                    else setFurnitureFill(color);
                    addRecentColor(color);
                  }}
                />
                <div className="flex items-center gap-0.5 ml-1">
                  {recentColors.map(c => (
                    <button
                      key={c}
                      className="w-3 h-3 rounded-full border border-stone-200"
                      style={{ backgroundColor: c }}
                      onClick={() => {
                        if (selectedElement?.type === 'furniture') updateSelectedObject({ fill: c });
                        else setFurnitureFill(c);
                        addRecentColor(c);
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Stroke</span>
                <input 
                  type="color" 
                  className="w-6 h-6 border rounded cursor-pointer"
                  value={selectedElement?.type === 'furniture' ? selectedElement.stroke : furnitureStroke}
                  onChange={(e) => {
                    const color = e.target.value;
                    if (selectedElement?.type === 'furniture') updateSelectedObject({ stroke: color });
                    else setFurnitureStroke(color);
                    addRecentColor(color);
                  }}
                />
                <div className="flex items-center gap-0.5 ml-1">
                  {recentColors.map(c => (
                    <button
                      key={c}
                      className="w-3 h-3 rounded-full border border-stone-200"
                      style={{ backgroundColor: c }}
                      onClick={() => {
                        if (selectedElement?.type === 'furniture') updateSelectedObject({ stroke: c });
                        else setFurnitureStroke(c);
                        addRecentColor(c);
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Object Settings */}
          {(tool === 'object' || selectedElement?.type === 'object') && !isMultiSelect && (
            <div className="flex items-center gap-4 animate-in fade-in slide-in-from-left-2">
              <div className="flex items-center gap-1 bg-white p-0.5 rounded border border-stone-200">
                <button 
                  onClick={() => {
                    if (selectedElement?.type === 'object') updateSelectedObject({ shape: 'circle' });
                    else setObjectShape('circle');
                  }}
                  className={`p-1.5 rounded ${ (selectedElement?.type === 'object' ? selectedElement.shape === 'circle' : objectShape === 'circle') ? 'bg-emerald-100 text-emerald-900' : 'text-stone-500'}`}
                >
                  <CircleIcon size={14} />
                </button>
                <button 
                  onClick={() => {
                    if (selectedElement?.type === 'object') updateSelectedObject({ shape: 'rect' });
                    else setObjectShape('rect');
                  }}
                  className={`p-1.5 rounded ${ (selectedElement?.type === 'object' ? selectedElement.shape === 'rect' : objectShape === 'rect') ? 'bg-emerald-100 text-emerald-900' : 'text-stone-500'}`}
                >
                  <Square size={14} />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Fill</span>
                <input 
                  type="color" 
                  className="w-6 h-6 border rounded cursor-pointer"
                  value={selectedElement?.type === 'object' ? selectedElement.fill : objectColor}
                  onChange={(e) => {
                    const color = e.target.value;
                    const darkerColor = adjustColor(color, -40); // Darken by 40
                    
                    if (selectedElement?.type === 'object') {
                      updateSelectedObject({ fill: color, stroke: darkerColor });
                    } else {
                      setObjectColor(color);
                      setObjectStroke(darkerColor);
                    }
                    addRecentColor(color);
                  }}
                />
                <div className="flex items-center gap-0.5 ml-1">
                  {recentColors.map(c => (
                    <button
                      key={c}
                      className="w-3 h-3 rounded-full border border-stone-200"
                      style={{ backgroundColor: c }}
                      onClick={() => {
                        const darkerColor = adjustColor(c, -40);
                        if (selectedElement?.type === 'object') {
                          updateSelectedObject({ fill: c, stroke: darkerColor });
                        } else {
                          setObjectColor(c);
                          setObjectStroke(darkerColor);
                        }
                        addRecentColor(c);
                      }}
                    />
                  ))}
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Font Size</span>
                <input 
                  type="number" 
                  className="w-12 px-2 py-1 text-xs border border-stone-200 rounded bg-white"
                  value={selectedElement?.type === 'object' ? Math.round(selectedElement.fontSize) : objectFontSize}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    if (!isNaN(val)) {
                      if (selectedElement?.type === 'object') updateSelectedObject({ fontSize: val });
                      else setObjectFontSize(val);
                    }
                  }}
                />
              </div>

              <select
                className="px-2 py-1 text-xs border border-stone-200 rounded bg-white outline-none"
                value={selectedElement?.type === 'object' ? selectedElement.configId : (selectedObjectConfigId || '')}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (selectedElement?.type === 'object') {
                    const config = objectConfigs.find(c => c.id === val);
                    updateSelectedObject({ 
                      configId: val, 
                      label: `${config?.name}: ${selectedElement.objectId}` 
                    });
                  } else {
                    setSelectedObjectConfigId(val);
                  }
                }}
              >
                <option value="">Name</option>
                {objectConfigs.filter(c => c.enabled).map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              <input
                type="text"
                placeholder="ID"
                className="w-16 px-2 py-1 text-xs border border-stone-200 rounded bg-white text-center font-mono outline-none"
                value={selectedElement?.type === 'object' ? selectedElement.objectId : objectId}
                onChange={(e) => {
                  const val = e.target.value;
                  if (selectedElement?.type === 'object') {
                    const config = objectConfigs.find(c => c.id === selectedElement.configId);
                    updateSelectedObject({ 
                      objectId: val, 
                      label: `${config?.name}: ${val}` 
                    });
                  } else {
                    setObjectId(val);
                  }
                }}
              />

              <input
                type="text"
                placeholder="Public ID"
                className="w-20 px-2 py-1 text-xs border border-stone-200 rounded bg-white text-center font-mono outline-none"
                value={selectedElement?.type === 'object' ? (selectedElement.publicId || '') : publicId}
                onChange={(e) => {
                  const val = e.target.value;
                  if (selectedElement?.type === 'object') {
                    updateSelectedObject({ publicId: val });
                  } else {
                    setPublicId(val);
                  }
                }}
              />

              <div className="flex items-center gap-3 ml-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    id="showName"
                    className="w-3.5 h-3.5 rounded border-stone-300"
                    checked={selectedElement?.type === 'object' ? selectedElement.showNameInView : true}
                    onChange={(e) => {
                      if (selectedElement?.type === 'object') updateSelectedObject({ showNameInView: e.target.checked });
                    }}
                  />
                  <label htmlFor="showName" className="text-[10px] font-medium text-stone-500 whitespace-nowrap">Name Object</label>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    id="showId"
                    className="w-3.5 h-3.5 rounded border-stone-300"
                    checked={selectedElement?.type === 'object' ? selectedElement.showIdInView : true}
                    onChange={(e) => {
                      if (selectedElement?.type === 'object') updateSelectedObject({ showIdInView: e.target.checked });
                    }}
                  />
                  <label htmlFor="showId" className="text-[10px] font-medium text-stone-500 whitespace-nowrap">ID Object</label>
                </div>
              </div>
            </div>
          )}

          {/* Text Settings */}
          {(tool === 'text' || selectedElement?.type === 'text') && !isMultiSelect && (
            <div className="flex items-center gap-4 animate-in fade-in slide-in-from-left-2">
              <input
                type="text"
                placeholder="Text content"
                className="px-2 py-1 text-xs border border-stone-200 rounded bg-white outline-none min-w-[150px]"
                value={selectedElement?.type === 'text' ? selectedElement.text : textSettings.text}
                onChange={(e) => {
                  if (selectedElement?.type === 'text') updateSelectedObject({ text: e.target.value });
                  else setTextSettings({ ...textSettings, text: e.target.value });
                }}
              />
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Size</span>
                <input 
                  type="number" 
                  className="w-12 px-2 py-1 text-xs border border-stone-200 rounded bg-white"
                  value={selectedElement?.type === 'text' ? Math.round(selectedElement.fontSize) : textSettings.fontSize}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    if (!isNaN(val)) {
                      if (selectedElement?.type === 'text') updateSelectedObject({ fontSize: val });
                      else setTextSettings({ ...textSettings, fontSize: val });
                    }
                  }}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Color</span>
                <input 
                  type="color" 
                  className="w-6 h-6 border rounded cursor-pointer"
                  value={selectedElement?.type === 'text' ? selectedElement.fill : textSettings.fill}
                  onChange={(e) => {
                    const color = e.target.value;
                    if (selectedElement?.type === 'text') updateSelectedObject({ fill: color });
                    else setTextSettings({ ...textSettings, fill: color });
                    addRecentColor(color);
                  }}
                />
                <div className="flex items-center gap-0.5 ml-1">
                  {recentColors.map(c => (
                    <button
                      key={c}
                      className="w-3 h-3 rounded-full border border-stone-200"
                      style={{ backgroundColor: c }}
                      onClick={() => {
                        if (selectedElement?.type === 'text') updateSelectedObject({ fill: c });
                        else setTextSettings({ ...textSettings, fill: c });
                        addRecentColor(c);
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1 bg-white p-0.5 rounded border border-stone-200">
                <button 
                  onClick={() => {
                    const currentStyle = selectedElement?.type === 'text' ? selectedElement.fontStyle : textSettings.fontStyle;
                    const newStyle = currentStyle.includes('bold') ? currentStyle.replace('bold', '').trim() : `${currentStyle} bold`.trim();
                    if (selectedElement?.type === 'text') updateSelectedObject({ fontStyle: newStyle });
                    else setTextSettings({ ...textSettings, fontStyle: newStyle });
                  }}
                  className={`p-1.5 rounded ${ (selectedElement?.type === 'text' ? selectedElement.fontStyle.includes('bold') : textSettings.fontStyle.includes('bold')) ? 'bg-stone-900 text-white' : 'text-stone-500'}`}
                >
                  <Bold size={14} />
                </button>
                <button 
                  onClick={() => {
                    const currentStyle = selectedElement?.type === 'text' ? selectedElement.fontStyle : textSettings.fontStyle;
                    const newStyle = currentStyle.includes('italic') ? currentStyle.replace('italic', '').trim() : `${currentStyle} italic`.trim();
                    if (selectedElement?.type === 'text') updateSelectedObject({ fontStyle: newStyle });
                    else setTextSettings({ ...textSettings, fontStyle: newStyle });
                  }}
                  className={`p-1.5 rounded ${ (selectedElement?.type === 'text' ? selectedElement.fontStyle.includes('italic') : textSettings.fontStyle.includes('italic')) ? 'bg-stone-900 text-white' : 'text-stone-500'}`}
                >
                  <Italic size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Image Settings */}
          {selectedElement?.type === 'image' && !isMultiSelect && (
            <div className="flex flex-wrap items-center gap-4 animate-in fade-in slide-in-from-left-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Opacity</span>
                <input 
                  type="range" 
                  min="0" 
                  max="1" 
                  step="0.01" 
                  value={selectedElement.opacity || 1} 
                  onChange={(e) => updateSelectedObject({ opacity: parseFloat(e.target.value) })}
                  className="w-24 accent-stone-900"
                />
              </div>
              
              {/* Scale Inputs */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Scale X %</span>
                <div className="relative">
                  <input 
                    type="number" 
                    min="1" 
                    max="1000" 
                    value={Math.round((selectedElement.scaleX || 1) * 100)} 
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (!isNaN(val)) {
                        const newScale = val / 100;
                        updateSelectedObject({ scaleX: newScale });
                      }
                    }}
                    className="w-16 px-2 py-1 text-xs border border-stone-200 rounded focus:ring-2 focus:ring-stone-900 outline-none"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-stone-400 pointer-events-none">%</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Scale Y %</span>
                <div className="relative">
                  <input 
                    type="number" 
                    min="1" 
                    max="1000" 
                    value={Math.round((selectedElement.scaleY || 1) * 100)} 
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (!isNaN(val)) {
                        const newScale = val / 100;
                        updateSelectedObject({ scaleY: newScale });
                      }
                    }}
                    className="w-16 px-2 py-1 text-xs border border-stone-200 rounded focus:ring-2 focus:ring-stone-900 outline-none"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-stone-400 pointer-events-none">%</span>
                </div>
              </div>

              {/* Image Actions */}
              <div className="flex items-center gap-2 border-l border-stone-200 pl-2">
                <button
                  onClick={handleImageDownload}
                  className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 rounded transition-colors"
                  title="Download Image"
                >
                  <Download size={14} />
                  Download
                </button>
                
                <div className="relative">
                  <button
                    className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 rounded transition-colors"
                    title="Replace Image"
                  >
                    <RefreshCw size={14} />
                    Replace
                  </button>
                  <input 
                    type="file" 
                    accept="image/*" 
                    className="absolute inset-0 opacity-0 cursor-pointer" 
                    onChange={handleImageReplace}
                    title="Replace Image"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 bg-stone-100 relative overflow-hidden flex justify-center items-start">
        {/* Floating Controls */}
        <div className="absolute bottom-6 right-6 flex items-stretch gap-2 z-10">
          {/* Zoom Controls */}
          <div className="flex flex-col bg-white rounded-xl shadow-lg border border-stone-200 overflow-hidden w-10">
            <button 
              onClick={() => {
                const stage = stageRef.current;
                const newScale = scale * 1.1;
                stage.scale({ x: newScale, y: newScale });
                setScale(newScale);
              }} 
              className="flex-1 flex items-center justify-center hover:bg-stone-50 text-stone-600 transition-colors border-b border-stone-100"
              title="Zoom In"
            >
              <ZoomIn size={18}/>
            </button>
            <div className="py-1 text-[9px] font-mono text-center bg-stone-50 text-stone-500 border-b border-stone-100">
              {Math.round(scale * 100)}%
            </div>
            <button 
              onClick={() => {
                const stage = stageRef.current;
                const newScale = scale / 1.1;
                stage.scale({ x: newScale, y: newScale });
                setScale(newScale);
              }} 
              className="flex-1 flex items-center justify-center hover:bg-stone-50 text-stone-600 transition-colors"
              title="Zoom Out"
            >
              <ZoomOut size={18}/>
            </button>
          </div>

          {/* Panning Controls */}
          <div className="grid grid-cols-3 gap-1 bg-white p-2 rounded-xl shadow-lg border border-stone-200">
            <div />
            <button 
              onClick={() => {
                const stage = stageRef.current;
                stage.y(stage.y() + 50);
                stage.batchDraw();
              }}
              className="p-2 hover:bg-stone-100 rounded-lg text-stone-600 transition-colors"
              title="Move Up"
            >
              <ChevronUp size={20} />
            </button>
            <div />
            
            <button 
              onClick={() => {
                const stage = stageRef.current;
                stage.x(stage.x() + 50);
                stage.batchDraw();
              }}
              className="p-2 hover:bg-stone-100 rounded-lg text-stone-600 transition-colors"
              title="Move Left"
            >
              <ChevronLeft size={20} />
            </button>
            <button 
              onClick={() => {
                const stage = stageRef.current;
                // Center using manual center if available
                stage.position({ 
                  x: dimensions.width / 2 - centerPos.x * scale, 
                  y: dimensions.height / 2 - centerPos.y * scale 
                });
                stage.batchDraw();
              }}
              className="p-2 bg-stone-50 hover:bg-stone-100 rounded-lg text-stone-900 transition-colors"
              title="Center Map"
            >
              <Target size={20} />
            </button>
            <button 
              onClick={() => {
                const stage = stageRef.current;
                stage.x(stage.x() - 50);
                stage.batchDraw();
              }}
              className="p-2 hover:bg-stone-100 rounded-lg text-stone-600 transition-colors"
              title="Move Right"
            >
              <ChevronRight size={20} />
            </button>

            <div />
            <button 
              onClick={() => {
                const stage = stageRef.current;
                stage.y(stage.y() - 50);
                stage.batchDraw();
              }}
              className="p-2 hover:bg-stone-100 rounded-lg text-stone-600 transition-colors"
              title="Move Down"
            >
              <ChevronDown size={20} />
            </button>
            <div />
          </div>
        </div>

        <div className="canvas-container w-full flex-1" ref={containerRef}>
          <Stage
            width={dimensions.width}
            height={dimensions.height}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onWheel={handleWheel}
            draggable={tool === 'select'}
            ref={stageRef}
          >
            <Layer>
              {floor.background_url && (
                <MapBackground 
                  url={floor.background_url} 
                  x={bgTransform.x}
                  y={bgTransform.y}
                  scale={bgTransform.scale}
                />
              )}
              {/* Grid lines */}
              {Array.from({ length: 100 }).map((_, i) => (
                <React.Fragment key={i}>
                  <Line points={[i * 50 - 2500, -2500, i * 50 - 2500, 2500]} stroke="#f1f5f9" strokeWidth={1} />
                  <Line points={[-2500, i * 50 - 2500, 2500, i * 50 - 2500]} stroke="#f1f5f9" strokeWidth={1} />
                </React.Fragment>
              ))}

              {/* Elements Layer */}
              {elements.map(renderElement)}
              {newElement && renderElement(newElement)}

              {/* Center Marker - Render on top if tool is center, otherwise render below elements (or just always on top?) */}
              {/* The user specifically asked "display it at this moment on top of all elements" when selected. */}
              {/* So we render it AFTER elements. */}
              
              <Group
                x={centerPos.x}
                y={centerPos.y}
                draggable={tool === 'center'}
                onDragEnd={(e) => {
                  setCenterPos({ x: e.target.x(), y: e.target.y() });
                }}
                visible={true}
                opacity={tool === 'center' ? 1 : 0.4} // Fade out when not active
              >
                {/* Always visible marker */}
                <Line points={[-15, 0, 15, 0]} stroke="#ef4444" strokeWidth={2} />
                <Line points={[0, -15, 0, 15]} stroke="#ef4444" strokeWidth={2} />
                
                {/* Enhanced visibility when tool is active */}
                {tool === 'center' && (
                  <>
                    <Circle radius={20} stroke="#ef4444" strokeWidth={1} dash={[4, 4]} opacity={0.5} />
                    <Circle radius={5} fill="#ef4444" opacity={0.8} />
                    <Text 
                      text="DRAG TO SET CENTER" 
                      fontSize={10} 
                      fill="#ef4444" 
                      y={-25} 
                      x={-50} 
                      width={100}
                      align="center"
                      fontStyle="bold"
                    />
                  </>
                )}
                
                <Text 
                  text="MAP CENTER" 
                  fontSize={10} 
                  fill="#ef4444" 
                  y={18} 
                  x={-30} 
                  fontStyle="bold"
                />
              </Group>

              {selectedIds.length > 0 && tool === 'select' && (
                <Transformer
                  ref={(node) => {
                    if (node && stageRef.current) {
                      const selectedNodes = selectedIds
                        .map(id => stageRef.current.findOne('#' + id))
                        .filter(Boolean);
                      
                      if (selectedNodes.length > 0) {
                        node.nodes(selectedNodes);
                      } else {
                        node.nodes([]);
                      }
                    }
                  }}
                  enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right', 'top-center', 'bottom-center', 'left-center', 'right-center']}
                  rotateEnabled={true}
                  boundBoxFunc={(oldBox, newBox) => {
                    if (newBox.width < 5 || newBox.height < 5) {
                      return oldBox;
                    }
                    return newBox;
                  }}
                />
              )}
            </Layer>
          </Stage>
        </div>
      </div>
      {/* History Modal */}
      <AnimatePresence>
        {showHistoryModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]"
            >
              <div className="p-6 border-b border-stone-100 flex items-center justify-between bg-stone-50">
                <h3 className="font-bold text-stone-900 flex items-center gap-2">
                  <HistoryIcon size={20} className="text-amber-600" />
                  Map Version History
                </h3>
                <button onClick={() => setShowHistoryModal(false)} className="p-2 hover:bg-stone-200 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {loadingHistory ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="animate-spin text-stone-400" size={32} />
                  </div>
                ) : floorHistory.length === 0 ? (
                  <div className="text-center py-12 text-stone-400 italic">No history found for this floor.</div>
                ) : (
                  floorHistory.map((entry, index) => (
                    <div key={entry.id} className="flex items-center justify-between p-4 bg-stone-50 rounded-xl border border-stone-100 hover:border-stone-300 transition-all group">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                            <Clock size={14} className="text-stone-400" />
                            {new Date(entry.updated_at).toLocaleString()}
                          </span>
                          {index === 0 && <span className="text-[10px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">Current</span>}
                        </div>
                        <div className="flex items-center gap-3 text-xs text-stone-500">
                          <span className="flex items-center gap-1"><User size={12} /> {entry.updated_by}</span>
                        </div>
                      </div>
                      {confirmRollbackId === entry.id ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-red-600 font-medium">Are you sure?</span>
                          <button
                            onClick={() => handleRollback(entry.id)}
                            className="px-3 py-1.5 bg-red-600 text-white text-xs font-bold rounded-lg hover:bg-red-700 transition-colors"
                          >
                            Yes
                          </button>
                          <button
                            onClick={() => setConfirmRollbackId(null)}
                            className="px-3 py-1.5 bg-stone-200 text-stone-700 text-xs font-bold rounded-lg hover:bg-stone-300 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmRollbackId(entry.id)}
                          className="px-4 py-2 bg-white border border-stone-200 text-stone-700 rounded-lg text-xs font-bold hover:bg-stone-900 hover:text-white hover:border-stone-900 transition-all opacity-0 group-hover:opacity-100"
                        >
                          Rollback
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
              <div className="p-4 border-t border-stone-100 bg-stone-50 flex justify-end">
                <button onClick={() => setShowHistoryModal(false)} className="px-6 py-2 bg-stone-900 text-white rounded-xl font-bold text-xs">Close</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const ToolbarButton = ({ active, onClick, icon: Icon, label }: { active: boolean, onClick: () => void, icon: LucideIcon, label: string }) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-2 px-3 py-1.5 rounded-md transition-all border-none ${
      active ? 'bg-stone-900 text-white shadow-md' : 'text-stone-600 hover:bg-stone-100'
    }`}
  >
    <Icon size={18} />
    <span className="text-sm font-medium">{label}</span>
  </button>
);
