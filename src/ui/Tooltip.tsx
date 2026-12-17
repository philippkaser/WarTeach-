import { useEffect, useRef, type ReactNode } from 'react';
import { create } from 'zustand';

interface TipState {
  content: ReactNode | null;
  owner: number;
  x: number;
  y: number;
  show: (owner: number, c: ReactNode, x: number, y: number) => void;
  hide: (owner?: number) => void;
}

export const useTip = create<TipState>((set, get) => ({
  content: null,
  owner: 0,
  x: 0,
  y: 0,
  show: (owner, content, x, y) => set({ owner, content, x, y }),
  // Only the element that opened the tooltip may close it (or anyone, without an owner).
  hide: (owner) => {
    if (owner === undefined || get().owner === owner) set({ content: null, owner: 0 });
  },
}));

let nextOwner = 1;

// A click anywhere (which often re-renders or removes the hovered element) closes the tooltip.
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => useTip.getState().hide(), true);

export function Tip({ tip, children, className, style, as = 'span' }: { tip: ReactNode; children: ReactNode; className?: string; style?: React.CSSProperties; as?: 'span' | 'div' | 'th' | 'td' }) {
  const id = useRef(0);
  if (!id.current) id.current = nextOwner++;
  const Tag = as as 'span';
  useEffect(() => () => useTip.getState().hide(id.current), []);
  return (
    <Tag
      className={className}
      style={style}
      onMouseEnter={(e) => {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        useTip.getState().show(id.current, tip, r.left + r.width / 2, r.bottom + 8);
      }}
      onMouseLeave={() => useTip.getState().hide(id.current)}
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
