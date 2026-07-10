"use client";

import type { ReactNode } from "react";

interface TopbarProps {
  title: string;
  searchPlaceholder?: string;
  children?: ReactNode;
}

export default function Topbar({ title, searchPlaceholder, children }: TopbarProps) {
  return (
    <header className="fixed top-0 right-0 left-[280px] h-16 bg-surface/80 backdrop-blur-xl border-b border-outline-variant flex justify-between items-center px-lg z-40">
      <div className="flex items-center gap-lg">
        <h1 className="text-title-lg font-title-lg font-black text-on-surface tracking-tight">
          {title}
        </h1>
      </div>
      <div className="flex items-center gap-md">
        {searchPlaceholder && (
          <div className="relative group">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">
              search
            </span>
            <input
              className="bg-surface-container-high border border-outline-variant rounded-full pl-10 pr-md py-1.5 text-body-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all w-64 group-hover:w-80"
              placeholder={searchPlaceholder}
              type="text"
            />
          </div>
        )}
        <button className="material-symbols-outlined text-on-surface-variant hover:text-primary transition-all p-2 rounded-full hover:bg-surface-container-high">
          notifications
        </button>
        {children}
      </div>
    </header>
  );
}
