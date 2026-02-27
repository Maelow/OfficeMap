import React, { useEffect, useState } from 'react';
import { Image as KonvaImage } from 'react-konva';
import * as pdfjs from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.js?url';

// Set worker path using Vite's URL loader
try {
  pdfjs.GlobalWorkerOptions.workerSrc = pdfjsWorker;
} catch (e) {
  console.error('Failed to set pdfjs worker', e);
}

interface MapBackgroundProps {
  url: string;
  x?: number;
  y?: number;
  scale?: number;
  draggable?: boolean;
  onDragEnd?: (e: any) => void;
  onTransformEnd?: (e: any) => void;
}

export const MapBackground: React.FC<MapBackgroundProps> = ({ 
  url, 
  x = 0, 
  y = 0, 
  scale = 1, 
  draggable = false,
  onDragEnd,
  onTransformEnd
}) => {
  const [image, setImage] = useState<HTMLImageElement | HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!url) {
      setImage(null);
      return;
    }

    const isPdf = url.toLowerCase().endsWith('.pdf');

    if (isPdf) {
      renderPdf(url);
    } else {
      const img = new window.Image();
      img.src = url;
      img.onload = () => {
        setImage(img);
      };
    }
  }, [url]);

  const renderPdf = async (pdfUrl: string) => {
    try {
      const loadingTask = pdfjs.getDocument(pdfUrl);
      const pdf = await loadingTask.promise;
      const page = await pdf.getPage(1); // Render first page

      const viewport = page.getViewport({ scale: 2 }); // Higher scale for better quality
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');

      if (context) {
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({
          canvasContext: context,
          viewport: viewport
        }).promise;

        setImage(canvas);
      }
    } catch (error) {
      console.error('Error rendering PDF:', error);
    }
  };

  if (!image) return null;

  return (
    <KonvaImage
      image={image}
      x={x}
      y={y}
      scaleX={scale}
      scaleY={scale}
      draggable={draggable}
      onDragEnd={onDragEnd}
      onTransformEnd={onTransformEnd}
      listening={draggable} // Only listen if draggable
      opacity={0.5} // Make it a bit transparent so grid is visible
    />
  );
};
