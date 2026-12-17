import { create } from 'zustand';
import type { ReactNode } from 'react';

interface TipState {
  content: ReactNode | null;
  x: number;
  y: number;
  show: (c: ReactNode, x: number, y: number) => void;
  hide: () => void;
}

export const useTip = create<TipState>((set) => ({
  content: null,
  x: 0,
  y: 0,
  show: (content, x, y) => set({ content, x, y }),
  hide: () => set({ content: null }),
}));

export function Tip({ tip, children, className, style, as = 'span' }: { tip: ReactNode; children: ReactNode; className?: string; style?: React.CSSProperties; as?: 'span' | 'div' | 'th' | 'td' }) {
  const show = useTip((s) => s.show);
  const hide = useTip((s) => s.hide);
  const Tag = as as 'span';
  return (
    <Tag
      className={className}
      style={style}
      onMouseEnter={(e) => {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        show(tip, r.left + r.width / 2, r.bottom + 8);
      }}
      onMouseLeave={hide}
    >
      {children}
    </Tag>
  );
}

export function TooltipLayer() {
  const { content, x, y } = useTip();
  if (!content) return null;
  const left = Math.min(Math.max(10, x - 140), window.innerWidth - 300);
  const top = y + 140 > window.innerHeight ? y - 150 : y;
  return (
    <div className="tooltip" style={{ left, top }}>
      {content}
    </div>
  );
}
