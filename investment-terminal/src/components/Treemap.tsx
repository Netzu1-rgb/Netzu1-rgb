// Squarified treemap: tile area = size, tile color = change. Groups (sectors, asset classes) get a header.
import { hierarchy, treemap, treemapSquarify, type HierarchyRectangularNode } from 'd3-hierarchy'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'

export interface Tile {
  id: string
  label: string
  /** area; tiles with 0 or no size are not drawn */
  size: number
  color: string
  /** second line, e.g. "+2,31 %" */
  value: string
  /** third line when there is room, e.g. the price */
  detail?: string
  held?: boolean
  dimmed?: boolean
  /** page to open on click (on touch screens: first tap shows the tooltip, second tap opens) */
  href?: string
  ariaLabel: string
}

export interface Group {
  name: string
  tiles: Tile[]
}

type Node = { name?: string; tile?: Tile; children?: Node[] }

export default function Treemap({ groups, height, tooltip }: { groups: Group[]; height: number; tooltip: (t: Tile) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [hover, setHover] = useState<{ tile: Tile; x: number; y: number } | null>(null)
  const navigate = useNavigate()
  const lastTouch = useRef<string | null>(null)

  function open(t: Tile, e: React.PointerEvent) {
    if (!t.href) return
    if (e.pointerType !== 'mouse' && lastTouch.current !== t.id) {
      lastTouch.current = t.id
      return
    }
    navigate(t.href)
  }

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const leaves = useMemo(() => {
    if (!width) return { tiles: [] as HierarchyRectangularNode<Node>[], heads: [] as HierarchyRectangularNode<Node>[] }
    const showHeads = groups.filter((g) => g.tiles.some((t) => t.size > 0)).length > 1
    const root = hierarchy<Node>({
      children: groups.map((g) => ({ name: g.name, children: g.tiles.filter((t) => t.size > 0).map((t) => ({ tile: t })) })),
    })
      .sum((d) => d.tile?.size ?? 0)
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
    const laid = treemap<Node>()
      .size([width, height])
      .tile(treemapSquarify)
      .paddingInner(2)
      .paddingOuter((d) => (d.depth === 0 ? 0 : 1))
      .paddingTop((d) => (d.depth === 1 && showHeads ? 18 : d.depth === 0 ? 0 : 1))(root)
    return { tiles: laid.leaves().filter((l) => l.data.tile), heads: showHeads ? (laid.children ?? []) : [] }
  }, [groups, width, height])

  function move(tile: Tile, e: React.PointerEvent) {
    const r = box.current!.getBoundingClientRect()
    setHover({ tile, x: e.clientX - r.left, y: e.clientY - r.top })
  }

  return (
    <div ref={box} className="relative w-full select-none overflow-hidden rounded-md bg-bg" style={{ height }} onPointerLeave={() => setHover(null)}>
      {leaves.heads.map((g) => (
        <div
          key={`h-${g.data.name}`}
          className="pointer-events-none absolute truncate px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-300"
          style={{ left: g.x0, top: g.y0 + 2, width: g.x1 - g.x0 }}
        >
          {g.data.name}
        </div>
      ))}
      {leaves.tiles.map((l) => {
        const t = l.data.tile!
        const w = l.x1 - l.x0
        const h = l.y1 - l.y0
        const fs = Math.max(8, Math.min(30, Math.min(w / 4.2, h / 2.6)))
        return (
          <div
            key={t.id}
            role="img"
            aria-label={t.ariaLabel}
            onPointerMove={(e) => move(t, e)}
            onPointerDown={(e) => move(t, e)}
            onPointerUp={(e) => open(t, e)}
            className={`absolute flex flex-col items-center justify-center overflow-hidden rounded-[3px] text-center leading-tight text-white transition-opacity ${t.href ? 'cursor-pointer' : ''}`}
            style={{
              left: l.x0,
              top: l.y0,
              width: w,
              height: h,
              background: t.color,
              opacity: t.dimmed ? 0.22 : 1,
              boxShadow: t.held ? 'inset 0 0 0 2px #fbbf24' : undefined,
            }}
          >
            {w > 20 && h > 13 && (
              <span className="max-w-full truncate px-0.5 font-semibold" style={{ fontSize: fs }}>
                {t.label}
              </span>
            )}
            {w > 34 && h > 30 && (
              <span className="max-w-full truncate px-0.5 font-mono tabular-nums opacity-90" style={{ fontSize: Math.max(9, fs * 0.62) }}>
                {t.value}
              </span>
            )}
            {t.detail && w > 80 && h > 70 && (
              <span className="max-w-full truncate px-0.5 font-mono tabular-nums opacity-75" style={{ fontSize: Math.max(9, fs * 0.48) }}>
                {t.detail}
              </span>
            )}
            {t.held && w > 22 && h > 22 && <span className="absolute right-1 top-0.5 text-[10px] text-amber-300" aria-hidden>●</span>}
          </div>
        )
      })}
      {hover && (
        <div
          className="pointer-events-none absolute z-10 w-64 rounded-md border border-line bg-panel/95 p-3 text-xs shadow-xl backdrop-blur"
          style={{
            left: Math.min(hover.x + 14, Math.max(0, width - 264)),
            top: hover.y + 14 + 180 > height ? Math.max(0, hover.y - 194) : hover.y + 14,
          }}
        >
          {tooltip(hover.tile)}
        </div>
      )}
    </div>
  )
}
