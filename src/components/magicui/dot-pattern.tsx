"use client"

import React, { useEffect, useId, useMemo, useRef, useState } from "react"
import { motion } from "motion/react"

import { cn } from "@/lib/utils"

/**
 *  DotPattern Component Props
 *
 * @param {number} [width=16] - The horizontal spacing between dots
 * @param {number} [height=16] - The vertical spacing between dots
 * @param {number} [x=0] - The x-offset of the entire pattern
 * @param {number} [y=0] - The y-offset of the entire pattern
 * @param {number} [cx=1] - The x-offset of individual dots
 * @param {number} [cy=1] - The y-offset of individual dots
 * @param {number} [cr=1] - The radius of each dot
 * @param {string} [className] - Additional CSS classes to apply to the SVG container
 * @param {boolean} [glow=false] - Whether dots should have a glowing animation effect
 */
interface DotPatternProps extends React.SVGProps<SVGSVGElement> {
  width?: number
  height?: number
  x?: number
  y?: number
  cx?: number
  cy?: number
  cr?: number
  className?: string
  glow?: boolean
  [key: string]: unknown
}

/**
 * DotPattern Component
 *
 * A React component that creates an animated or static dot pattern background using SVG.
 * The pattern automatically adjusts to fill its container and can optionally display glowing dots.
 *
 * @component
 *
 * @see DotPatternProps for the props interface.
 *
 * @example
 * // Basic usage
 * <DotPattern />
 *
 * // With glowing effect and custom spacing
 * <DotPattern
 *   width={20}
 *   height={20}
 *   glow={true}
 *   className="opacity-50"
 * />
 *
 * @notes
 * - The component is client-side only ("use client")
 * - Automatically responds to container size changes
 * - When glow is enabled, dots will animate with random delays and durations
 * - Uses Motion for animations
 * - Dots color can be controlled via the text color utility classes
 */

export function DotPattern({
  width = 16,
  height = 16,
  x = 0,
  y = 0,
  cx = 1,
  cy = 1,
  cr = 1,
  className,
  glow = false,
  ...props
}: DotPatternProps) {
  const id = useId()
  const containerRef = useRef<SVGSVGElement>(null)
  if (!glow) return <StaticDotPattern id={id} width={width} height={height} x={x} y={y} cx={cx} cy={cy} cr={cr} className={className} {...props} />
  return <GlowDotPattern id={id} containerRef={containerRef} width={width} height={height} x={x} y={y} cx={cx} cy={cy} cr={cr} className={className} {...props} />
}

/**
 * Without the glow there is nothing to animate, so one repeating SVG pattern
 * draws the same dots: no per-dot elements, no measuring, no motion work.
 * (The home hero used ~1,900 animated circles for a still background.)
 */
function StaticDotPattern({ id, width, height, x, y, cx, cy, cr, className, ...props }: { id: string; width: number; height: number; x: number; y: number; cx: number; cy: number; cr: number; className?: string } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 h-full w-full text-neutral-400/80",
        className
      )}
      {...props}
    >
      <defs>
        <pattern id={`${id}-dots`} width={width} height={height} patternUnits="userSpaceOnUse" x={x} y={y}>
          <circle cx={cx} cy={cy} r={cr} fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id}-dots)`} />
    </svg>
  )
}

function GlowDotPattern({
  id,
  containerRef,
  width,
  height,
  x,
  y,
  cx,
  cy,
  cr,
  className,
  ...props
}: { id: string; containerRef: React.RefObject<SVGSVGElement | null>; width: number; height: number; x: number; y: number; cx: number; cy: number; cr: number; className?: string } & React.SVGProps<SVGSVGElement>) {
  const glow = true
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const { width, height } = containerRef.current.getBoundingClientRect()
        setDimensions({ width, height })
      }
    }

    updateDimensions()
    window.addEventListener("resize", updateDimensions)
    return () => window.removeEventListener("resize", updateDimensions)
  }, [containerRef])

  // Math.random() during render is impure: it produces a different value on
  // every pass and a different one on the server than the client. A cheap
  // deterministic hash of the dot index gives the same scattered look while
  // staying stable across renders.
  const dots = useMemo(() => {
    const scatter = (i: number, salt: number) => {
      const n = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453
      return n - Math.floor(n)
    }
    const cols = Math.ceil(dimensions.width / width)

    return Array.from(
      { length: cols * Math.ceil(dimensions.height / height) },
      (_, i) => {
        const col = i % cols
        const row = Math.floor(i / cols)
        return {
          x: col * width + cx + x,
          y: row * height + cy + y,
          delay: scatter(i, 1) * 5,
          duration: scatter(i, 2) * 3 + 2,
        }
      }
    )
  }, [dimensions.width, dimensions.height, width, height, cx, cy, x, y])

  return (
    <svg
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 h-full w-full text-neutral-400/80",
        className
      )}
      {...props}
    >
      <defs>
        <radialGradient id={`${id}-gradient`}>
          <stop offset="0%" stopColor="currentColor" stopOpacity="1" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      {dots.map((dot) => (
        <motion.circle
          key={`${dot.x}-${dot.y}`}
          cx={dot.x}
          cy={dot.y}
          r={cr}
          fill={glow ? `url(#${id}-gradient)` : "currentColor"}
          initial={glow ? { opacity: 0.4, scale: 1 } : {}}
          animate={
            glow
              ? {
                  opacity: [0.4, 1, 0.4],
                  scale: [1, 1.5, 1],
                }
              : {}
          }
          transition={
            glow
              ? {
                  duration: dot.duration,
                  repeat: Infinity,
                  repeatType: "reverse",
                  delay: dot.delay,
                  ease: "easeInOut",
                }
              : {}
          }
        />
      ))}
    </svg>
  )
}
