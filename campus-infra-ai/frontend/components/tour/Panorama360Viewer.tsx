"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Compass,
  Plus,
  Minus,
  RotateCcw,
  Play,
  Pause,
  ArrowRight,
  MapPin,
} from "lucide-react";
import { LocationItem } from "@/lib/constants";

interface Panorama360ViewerProps {
  landmark: LocationItem;
  onSelectLandmark: (targetId: string) => void;
  resetSignal?: number;
}

interface ProjectedHotspot {
  targetId: string;
  label: string;
  x: number;
  y: number;
  visible: boolean;
}

const VERTEX_SHADER = `
  attribute vec2 aPosition;
  varying vec2 vUv;
  void main() {
    vUv = aPosition;
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uTexture;
  uniform float uYaw;
  uniform float uPitch;
  uniform float uFov;
  uniform float uAspect;

  const float PI = 3.14159265359;

  void main() {
    float halfFovRad = radians(uFov * 0.5);
    float tanHalfFov = tan(halfFovRad);

    vec3 ray = normalize(vec3(
      vUv.x * uAspect * tanHalfFov,
      vUv.y * tanHalfFov,
      1.0
    ));

    // Pitch rotation around X axis
    float cosP = cos(uPitch);
    float sinP = sin(uPitch);
    vec3 pitched = vec3(
      ray.x,
      ray.y * cosP - ray.z * sinP,
      ray.y * sinP + ray.z * cosP
    );

    // Yaw rotation around Y axis
    float cosY = cos(uYaw);
    float sinY = sin(uYaw);
    vec3 dir = vec3(
      pitched.x * cosY + pitched.z * sinY,
      pitched.y,
      -pitched.x * sinY + pitched.z * cosY
    );

    float lon = atan(dir.x, dir.z);
    float lat = asin(clamp(dir.y, -1.0, 1.0));

    float u = lon / (2.0 * PI) + 0.5;
    float v = 0.5 - lat / PI;

    gl_FragColor = texture2D(uTexture, vec2(fract(u), clamp(v, 0.0, 1.0)));
  }
`;

function createEquirectangularPanorama(landmark: LocationItem): HTMLCanvasElement {
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const horizonY = height * 0.52;

  // 1. Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, landmark.skyTop);
  skyGrad.addColorStop(1, landmark.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, horizonY);

  // Subtle sun glow
  const sunX = width * 0.72;
  const sunY = height * 0.2;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 220);
  sunGrad.addColorStop(0, "rgba(255, 250, 220, 0.95)");
  sunGrad.addColorStop(0.3, "rgba(255, 235, 175, 0.35)");
  sunGrad.addColorStop(1, "rgba(255, 235, 175, 0)");
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, width, horizonY);

  // Procedural soft clouds (wrapping seamlessly)
  ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
  for (let i = 0; i < 16; i++) {
    const cx = ((i * 137 + landmark.id.length * 41) % width);
    const cy = 90 + ((i * 53) % 180);
    const rw = 90 + ((i * 29) % 110);
    const rh = 24 + ((i * 11) % 18);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    if (cx + rw > width) {
      ctx.beginPath();
      ctx.ellipse(cx - width, cy, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Ground / Campus Plaza & Lawns
  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  groundGrad.addColorStop(0, "#1E293B");
  groundGrad.addColorStop(0.12, "#334155");
  groundGrad.addColorStop(0.55, "#475569");
  groundGrad.addColorStop(1, "#0F172A");
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // Green campus lawns flanking the central promenade
  ctx.fillStyle = "rgba(22, 163, 74, 0.35)";
  ctx.fillRect(0, horizonY + 14, width, 70);

  // Perspective walkway pavers
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 2;
  for (let x = 0; x < width; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, horizonY + 35);
    ctx.lineTo(x + (x - width / 2) * 0.12, height);
    ctx.stroke();
  }

  // 3. Distant Campus Tree Line
  for (let x = 0; x < width; x += 28) {
    const treeH = 26 + ((x * 19 + landmark.name.length * 13) % 24);
    ctx.fillStyle = x % 56 === 0 ? "#15803D" : "#166534";
    ctx.beginPath();
    ctx.arc(x, horizonY - treeH * 0.4, treeH * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. 360° LPU Campus Architecture (Buildings all around the horizon)
  const buildingCount = 10;
  const slotW = width / buildingCount;

  for (let i = 0; i < buildingCount; i++) {
    const bx = i * slotW + 18;
    const bw = slotW - 36;
    const isHero = i === 5 || i === 0;
    const bh = isHero ? 190 : 115 + ((i * 37 + landmark.id.length * 17) % 65);
    const by = horizonY - bh + 18;

    // Building shadow / side depth
    ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
    ctx.fillRect(bx + 8, by + 6, bw, bh);

    // Main facade
    ctx.fillStyle = isHero ? landmark.buildingPrimary : "#CBD5E1";
    ctx.fillRect(bx, by, bw, bh);

    // LPU Accent Roof Band
    ctx.fillStyle = landmark.buildingAccent;
    ctx.fillRect(bx, by, bw, isHero ? 16 : 10);

    // Glass Window Grid
    const cols = isHero ? 6 : 4;
    const rows = isHero ? 5 : 3;
    const padX = 14;
    const padY = isHero ? 28 : 20;
    const winW = (bw - padX * 2) / cols - 6;
    const winH = (bh - padY - 24) / rows - 8;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = bx + padX + c * (winW + 6);
        const wy = by + padY + r * (winH + 8);
        ctx.fillStyle = (r + c) % 3 === 0 ? "#38BDF8" : "#1E293B";
        ctx.fillRect(wx, wy, Math.max(8, winW), Math.max(8, winH));
      }
    }

    // Entrance Arch / Signage on Hero Building
    if (isHero) {
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(bx + bw * 0.32, horizonY - 46, bw * 0.36, 46);
      ctx.fillStyle = landmark.buildingAccent;
      ctx.fillRect(bx + bw * 0.22, by + 22, bw * 0.56, 22);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(landmark.id.toUpperCase(), bx + bw * 0.5, by + 37);
    }

    // Campus Street Lamp between buildings
    const lampX = bx + bw + 14;
    ctx.strokeStyle = "#94A3B8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lampX, horizonY + 12);
    ctx.lineTo(lampX, horizonY - 58);
    ctx.stroke();
    ctx.fillStyle = "#FDE047";
    ctx.beginPath();
    ctx.arc(lampX, horizonY - 60, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

function getCompassLabel(yawDeg: number): string {
  const normalized = ((yawDeg % 360) + 360) % 360;
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(normalized / 45) % 8];
}

export default function Panorama360Viewer({
  landmark,
  onSelectLandmark,
  resetSignal = 0,
}: Panorama360ViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRef = useRef<WebGLRenderingContext | null>(null);
  const textureRef = useRef<WebGLTexture | null>(null);
  const uniformsRef = useRef<{
    yaw: WebGLUniformLocation | null;
    pitch: WebGLUniformLocation | null;
    fov: WebGLUniformLocation | null;
    aspect: WebGLUniformLocation | null;
  } | null>(null);

  // Camera state stored in refs for 60fps animation loop
  const yawRef = useRef<number>(0);
  const pitchRef = useRef<number>(0);
  const fovRef = useRef<number>(75);
  const velYawRef = useRef<number>(0);
  const velPitchRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pinchDistRef = useRef<number | null>(null);

  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const autoRotateRef = useRef<boolean>(false);
  const [compassDeg, setCompassDeg] = useState<number>(0);
  const [fovDisplay, setFovDisplay] = useState<number>(75);
  const [projectedHotspots, setProjectedHotspots] = useState<ProjectedHotspot[]>([]);
  const [renderMode, setRenderMode] = useState<"webgl" | "2d">("webgl");

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  // Reset camera when landmark changes or resetSignal increments
  useEffect(() => {
    yawRef.current = 0;
    pitchRef.current = 0;
    fovRef.current = 75;
    velYawRef.current = 0;
    velPitchRef.current = 0;
    setFovDisplay(75);
  }, [landmark.id, resetSignal]);

  // Generate equirectangular panorama texture whenever landmark changes
  useEffect(() => {
    const pano = createEquirectangularPanorama(landmark);
    panoCanvasRef.current = pano;

    const gl = glRef.current;
    const texture = textureRef.current;
    if (gl && texture) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pano);
    }
  }, [landmark]);

  // Initialize WebGL (with automatic 2D fallback)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", { antialias: true, preserveDrawingBuffer: false });
    if (!gl) {
      setRenderMode("2d");
      return;
    }

    const compileShader = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setRenderMode("2d");
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setRenderMode("2d");
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setRenderMode("2d");
      return;
    }

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(program, "aPosition");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    if (panoCanvasRef.current) {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        panoCanvasRef.current
      );
    }

    glRef.current = gl;
    textureRef.current = texture;
    uniformsRef.current = {
      yaw: gl.getUniformLocation(program, "uYaw"),
      pitch: gl.getUniformLocation(program, "uPitch"),
      fov: gl.getUniformLocation(program, "uFov"),
      aspect: gl.getUniformLocation(program, "uAspect"),
    };
    setRenderMode("webgl");
  }, []);

  // Project 3D hotspot yaw/pitch into 2D screen coordinates
  const projectHotspots = useCallback(
    (width: number, height: number) => {
      const yawRad = (yawRef.current * Math.PI) / 180;
      const pitchRad = (pitchRef.current * Math.PI) / 180;
      const halfFovRad = ((fovRef.current * 0.5) * Math.PI) / 180;
      const tanHalfFov = Math.tan(halfFovRad);
      const aspect = width / Math.max(1, height);

      const projected: ProjectedHotspot[] = landmark.hotspots.map((hs) => {
        const hy = (hs.yaw * Math.PI) / 180;
        const hp = (hs.pitch * Math.PI) / 180;

        // World direction vector
        const wx = Math.cos(hp) * Math.sin(hy);
        const wy = Math.sin(hp);
        const wz = Math.cos(hp) * Math.cos(hy);

        // Inverse yaw
        const cosY = Math.cos(-yawRad);
        const sinY = Math.sin(-yawRad);
        const rx = wx * cosY + wz * sinY;
        const rz1 = -wx * sinY + wz * cosY;

        // Inverse pitch
        const cosP = Math.cos(-pitchRad);
        const sinP = Math.sin(-pitchRad);
        const ry = wy * cosP - rz1 * sinP;
        const rz = wy * sinP + rz1 * cosP;

        if (rz <= 0.15) {
          return { targetId: hs.targetId, label: hs.label, x: 0, y: 0, visible: false };
        }

        const ndcX = rx / (rz * tanHalfFov * aspect);
        const ndcY = ry / (rz * tanHalfFov);

        const visible = Math.abs(ndcX) <= 0.92 && Math.abs(ndcY) <= 0.85;
        return {
          targetId: hs.targetId,
          label: hs.label,
          x: (ndcX * 0.5 + 0.5) * width,
          y: (-ndcY * 0.5 + 0.5) * height,
          visible,
        };
      });

      setProjectedHotspots(projected);
    },
    [landmark.hotspots]
  );

  // Main 60fps render loop
  useEffect(() => {
    let rafId = 0;
    let frameCount = 0;

    const render = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = container.getBoundingClientRect();
        const targetW = Math.max(1, Math.floor(rect.width * dpr));
        const targetH = Math.max(1, Math.floor(rect.height * dpr));

        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        // Apply inertia & auto-rotate
        if (!isDraggingRef.current) {
          if (Math.abs(velYawRef.current) > 0.01 || Math.abs(velPitchRef.current) > 0.01) {
            yawRef.current += velYawRef.current;
            pitchRef.current = Math.max(
              -60,
              Math.min(60, pitchRef.current + velPitchRef.current)
            );
            velYawRef.current *= 0.92;
            velPitchRef.current *= 0.92;
          } else if (autoRotateRef.current) {
            yawRef.current += 0.08;
          }
        }

        const gl = glRef.current;
        const uniforms = uniformsRef.current;
        if (renderMode === "webgl" && gl && uniforms) {
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.uniform1f(uniforms.yaw, (yawRef.current * Math.PI) / 180);
          gl.uniform1f(uniforms.pitch, (pitchRef.current * Math.PI) / 180);
          gl.uniform1f(uniforms.fov, fovRef.current);
          gl.uniform1f(uniforms.aspect, canvas.width / Math.max(1, canvas.height));
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        } else if (panoCanvasRef.current) {
          // 2D cylindrical wrap-around fallback
          const ctx = canvas.getContext("2d");
          const pano = panoCanvasRef.current;
          if (ctx) {
            const normYaw = (((yawRef.current % 360) + 360) % 360) / 360;
            const srcX = normYaw * pano.width;
            const viewFrac = fovRef.current / 360;
            const srcW = pano.width * viewFrac;
            const pitchOffset = (pitchRef.current / 180) * pano.height;
            const srcH = pano.height * (fovRef.current / 180);
            const srcY = Math.max(
              0,
              Math.min(pano.height - srcH, (pano.height - srcH) * 0.5 - pitchOffset)
            );

            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (srcX + srcW <= pano.width) {
              ctx.drawImage(pano, srcX, srcY, srcW, srcH, 0, 0, canvas.width, canvas.height);
            } else {
              const firstW = pano.width - srcX;
              const secondW = srcW - firstW;
              const splitCanvasX = (firstW / srcW) * canvas.width;
              ctx.drawImage(pano, srcX, srcY, firstW, srcH, 0, 0, splitCanvasX, canvas.height);
              ctx.drawImage(
                pano,
                0,
                srcY,
                secondW,
                srcH,
                splitCanvasX,
                0,
                canvas.width - splitCanvasX,
                canvas.height
              );
            }
          }
        }

        frameCount++;
        if (frameCount % 2 === 0) {
          setCompassDeg(Math.round(((yawRef.current % 360) + 360) % 360));
          projectHotspots(rect.width, rect.height);
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [renderMode, projectHotspots]);

  // Pointer & Touch Handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    isDraggingRef.current = true;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    velYawRef.current = 0;
    velPitchRef.current = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };

    const sensitivity = (fovRef.current / 75) * 0.22;
    const deltaYaw = -dx * sensitivity;
    const deltaPitch = dy * sensitivity;

    yawRef.current += deltaYaw;
    pitchRef.current = Math.max(-60, Math.min(60, pitchRef.current + deltaPitch));
    velYawRef.current = deltaYaw * 0.7;
    velPitchRef.current = deltaPitch * 0.7;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const nextFov = Math.max(35, Math.min(105, fovRef.current + e.deltaY * 0.04));
    fovRef.current = nextFov;
    setFovDisplay(Math.round(nextFov));
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchDistRef.current !== null) {
        const delta = pinchDistRef.current - dist;
        const nextFov = Math.max(35, Math.min(105, fovRef.current + delta * 0.15));
        fovRef.current = nextFov;
        setFovDisplay(Math.round(nextFov));
      }
      pinchDistRef.current = dist;
    }
  };

  const handleTouchEnd = () => {
    pinchDistRef.current = null;
  };

  const adjustZoom = (delta: number) => {
    const nextFov = Math.max(35, Math.min(105, fovRef.current + delta));
    fovRef.current = nextFov;
    setFovDisplay(Math.round(nextFov));
  };

  const resetCamera = () => {
    yawRef.current = 0;
    pitchRef.current = 0;
    fovRef.current = 75;
    velYawRef.current = 0;
    velPitchRef.current = 0;
    setFovDisplay(75);
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="relative w-full h-full overflow-hidden select-none cursor-grab active:cursor-grabbing bg-slate-950"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />

      {/* Interactive 3D Hotspots */}
      {projectedHotspots.map(
        (hs) =>
          hs.visible && (
            <button
              key={hs.targetId}
              type="button"
              onClick={() => onSelectLandmark(hs.targetId)}
              style={{
                left: `${hs.x}px`,
                top: `${hs.y}px`,
                transform: "translate(-50%, -50%)",
              }}
              className="absolute z-20 group flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-950/85 hover:bg-lpu-orange text-white border border-white/30 hover:border-white shadow-xl backdrop-blur-md transition-all duration-150 hover:scale-105"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-lpu-orange group-hover:bg-white shrink-0" />
              <span className="text-xs font-semibold whitespace-nowrap">{hs.label}</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-80 group-hover:translate-x-0.5 transition-transform" />
            </button>
          )
      )}

      {/* HUD Top-Left: Landmark Info */}
      <div className="absolute top-3 left-3 z-20 max-w-xs sm:max-w-sm bg-slate-950/80 backdrop-blur-md border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-white shadow-lg pointer-events-none">
        <div className="flex items-center gap-2">
          <MapPin className="w-3.5 h-3.5 text-lpu-orange shrink-0" />
          <span className="text-xs sm:text-sm font-bold truncate">{landmark.name}</span>
        </div>
        <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-300">
          <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-400 font-semibold">
            {landmark.zone}
          </span>
          <span className="text-slate-400 truncate hidden sm:inline">
            {landmark.highlights[0]}
          </span>
        </div>
      </div>

      {/* HUD Top-Right: Compass & Auto-Rotate */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/80 backdrop-blur-md border border-slate-700/80 text-xs font-semibold text-white shadow-lg">
          <Compass className="w-3.5 h-3.5 text-lpu-orange" />
          <span>{getCompassLabel(compassDeg)}</span>
          <span className="text-slate-400 font-mono text-[11px]">{compassDeg}°</span>
        </div>

        <button
          type="button"
          onClick={() => setAutoRotate((prev) => !prev)}
          title={autoRotate ? "Pause Auto-Rotate" : "Start Auto-Rotate"}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl backdrop-blur-md border text-xs font-semibold shadow-lg transition-colors ${
            autoRotate
              ? "bg-lpu-orange/90 border-lpu-orange text-white"
              : "bg-slate-950/80 border-slate-700/80 text-slate-300 hover:text-white"
          }`}
        >
          {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{autoRotate ? "Auto" : "Paused"}</span>
        </button>
      </div>

      {/* HUD Bottom-Left: Highlights */}
      <div className="absolute bottom-3 left-3 z-20 hidden md:flex items-center gap-1.5 pointer-events-none">
        {landmark.highlights.map((hl) => (
          <span
            key={hl}
            className="px-2.5 py-1 rounded-lg bg-slate-950/75 backdrop-blur-md border border-slate-700/70 text-[11px] text-slate-200 font-medium"
          >
            {hl}
          </span>
        ))}
      </div>

      {/* HUD Bottom-Right: Zoom & Reset Controls */}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 bg-slate-950/80 backdrop-blur-md border border-slate-700/80 rounded-xl p-1 shadow-lg">
        <button
          type="button"
          onClick={() => adjustZoom(-10)}
          title="Zoom In"
          className="p-1.5 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-white transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
        <span className="px-1.5 text-[11px] font-mono text-slate-300">
          {Math.round((75 / fovDisplay) * 100)}%
        </span>
        <button
          type="button"
          onClick={() => adjustZoom(10)}
          title="Zoom Out"
          className="p-1.5 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-white transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>
        <div className="w-px h-4 bg-slate-700 mx-0.5" />
        <button
          type="button"
          onClick={resetCamera}
          title="Reset Camera"
          className="p-1.5 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-white transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
