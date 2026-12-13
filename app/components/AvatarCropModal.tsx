"use client";

import React, { useRef, useState } from "react";

interface AvatarCropModalProps {
  imageSrc: string;
  fileName: string;
  onCancel: () => void;
  onSave: (croppedPngDataUrl: string) => void;
}

const CROP_VIEW_SIZE = 240;
const OUTPUT_SIZE = 256;

export default function AvatarCropModal({
  imageSrc,
  fileName,
  onCancel,
  onSave,
}: AvatarCropModalProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
    null
  );

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(
    null
  );
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const baseScale = naturalSize
    ? Math.max(CROP_VIEW_SIZE / naturalSize.w, CROP_VIEW_SIZE / naturalSize.h)
    : 1;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({
      x: dragStartRef.current.ox + dx,
      y: dragStartRef.current.oy + dy,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleApplyCrop = () => {
    const img = imgRef.current;
    if (!img || !naturalSize) return;

    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    const ratio = OUTPUT_SIZE / CROP_VIEW_SIZE;
    const totalScale = baseScale * zoom * ratio;
    const drawW = naturalSize.w * totalScale;
    const drawH = naturalSize.h * totalScale;
    const centerX = OUTPUT_SIZE / 2 + offset.x * ratio;
    const centerY = OUTPUT_SIZE / 2 + offset.y * ratio;

    ctx.drawImage(img, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);
    onSave(canvas.toDataURL("image/png"));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-crop-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3
              id="avatar-crop-title"
              className="text-base font-bold text-[#162338]"
            >
              Crop Profile Picture
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 truncate max-w-[280px]">
              Drag to reposition and zoom to fit ({fileName})
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
            aria-label="Close crop dialog"
          >
            ✕
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex justify-center">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ width: CROP_VIEW_SIZE, height: CROP_VIEW_SIZE }}
              className="relative overflow-hidden rounded-full border-2 border-[#162338]/25 bg-slate-100 shadow-inner select-none touch-none cursor-grab active:cursor-grabbing"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) => {
                  const target = e.currentTarget;
                  setNaturalSize({
                    w: target.naturalWidth,
                    h: target.naturalHeight,
                  });
                }}
                style={{
                  width: naturalSize ? naturalSize.w * baseScale : "100%",
                  height: naturalSize ? naturalSize.h * baseScale : "100%",
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) scale(${zoom})`,
                  transformOrigin: "center center",
                }}
                className="absolute left-1/2 top-1/2 max-w-none pointer-events-none select-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#243b5a]">Zoom</span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-slate-500">
                  {zoom.toFixed(2)}x
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setOffset({ x: 0, y: 0 });
                  }}
                  className="text-[11px] font-semibold text-[#284b7a] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label="Zoom profile picture"
              className="w-full accent-[#162338] cursor-pointer"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-200 bg-white hover:bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApplyCrop}
            disabled={!naturalSize}
            className="rounded-xl bg-[#162338] hover:bg-[#1f314d] px-5 py-2 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50"
          >
            Save Cropped Photo
          </button>
        </div>
      </div>
    </div>
  );
}
