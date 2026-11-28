import React from 'react';
import { EasySSLCBrandLogo } from './SubjectVisual';

export interface NavItem {
  id: string;
  label: string;
}

interface TopBarProps {
  navItems: NavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  onLogoClick: () => void;
  isLoggedIn?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  navItems,
  activeNavId,
  onSelectNav,
  primaryActionLabel,
  onPrimaryAction,
  onLogoClick,
  isLoggedIn = false,
}) => {
  return (
    <header className="sticky top-0 z-30 glass-topbar">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark (with Easy SSLC logo beside heading when signed in) */}
        <button
          type="button"
          onClick={onLogoClick}
          className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-800 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2c5ea8] rounded-lg"
        >
          {isLoggedIn && <EasySSLCBrandLogo className="w-8 h-8" />}
          <span>{isLoggedIn ? 'Easy SSLC · ഈസി എസ്എസ്എൽസി' : 'Easy SSLC'}</span>
        </button>

        {/* Zone 2: Concise single-line nav links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeNavId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  isActive
                    ? 'text-[#255296] border-[#2c5ea8]'
                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-400/50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="px-4 py-2 text-sm font-medium text-slate-50 bg-[#2c5ea8] rounded-xl hover:bg-[#234d8c] shadow-[0_2px_10px_-2px_rgba(44,94,168,0.35),inset_0_1px_0_rgba(255,255,255,0.22)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2c5ea8]"
          >
            {primaryActionLabel}
          </button>
        </div>
      </div>

      {/* Mobile Nav Strip */}
      {navItems.length > 0 && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden border-t border-white/45 px-4 py-2 flex items-center gap-4 overflow-x-auto"
        >
          {navItems.map((item) => {
            const isActive = activeNavId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={`text-xs font-medium py-1 whitespace-nowrap shrink-0 transition-colors ${
                  isActive ? 'text-[#255296]' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
};
