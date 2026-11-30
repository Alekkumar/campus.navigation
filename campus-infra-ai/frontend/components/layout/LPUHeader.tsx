"use client";

import React from "react";
import Link from "next/link";
import { Compass, MapPin } from "lucide-react";

export const LPUHeader: React.FC = () => {
  return (
    <header className="w-full bg-white border-b border-gray-200 shadow-xs relative z-30">
      {/* Top 2px decorative orange line */}
      <div className="h-0.5 w-full bg-lpu-orange" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* LEFT: LPU circular logo + text */}
        <Link href="/" className="flex items-center space-x-3 group">
          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-lpu-orange-dark via-lpu-orange to-amber-500 p-0.5 shadow-xs group-hover:scale-105 transition-transform flex items-center justify-center shrink-0">
            <div className="w-full h-full rounded-full bg-white flex flex-col items-center justify-center p-0.5">
              <span className="text-[11px] font-black tracking-tighter text-lpu-orange leading-none">
                LPU
              </span>
              <span className="text-[6px] font-bold text-gray-700 tracking-tightest leading-none mt-0.5">
                INDIA
              </span>
            </div>
          </div>
          <div className="flex flex-col">
            <span className="text-xs sm:text-sm font-bold tracking-tight text-lpu-black leading-tight">
              LOVELY PROFESSIONAL UNIVERSITY
            </span>
            <span className="text-[10px] sm:text-[11px] text-gray-500 leading-tight">
              Transforming Education Transforming India
            </span>
          </div>
        </Link>

        {/* RIGHT: Clean Campus Navigator Badge */}
        <div className="hidden sm:flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-50 border border-orange-200/80 text-xs font-medium text-lpu-orange-dark">
            <Compass className="w-3.5 h-3.5 text-lpu-orange" />
            <span>Campus Navigator</span>
          </div>
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 text-xs font-medium text-slate-600">
            <MapPin className="w-3.5 h-3.5 text-slate-500" />
            <span>Phagwara, Punjab</span>
          </div>
        </div>
      </div>

      {/* Bottom 2px orange accent stripe */}
      <div className="h-0.5 w-full bg-gradient-to-r from-lpu-orange-dark via-lpu-orange to-amber-400" />
    </header>
  );
};

export default LPUHeader;
