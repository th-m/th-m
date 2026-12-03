// Adapted from the authorized Aceternity Pro source:
// https://ui.aceternity.com/interactions/hover-image-links
import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { motion, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, useTransform, useVelocity } from "motion/react";
import type { MotionValue } from "motion/react";

export type HoverPoint = { x: number; y: number };

export function HoverImageLinks({ active, pointer, children, imageWidth = 272, imageHeight = 164,
  stiffness = 160, damping = 22, tilt = 10 }: {
  active?: string;
  pointer: MotionValue<HoverPoint>;
  children?: ReactNode;
  imageWidth?: number;
  imageHeight?: number;
  stiffness?: number;
  damping?: number;
  tilt?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  // Aceternity's cursor springs and horizontal velocity tilt.
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const spring = { stiffness, damping, mass: 0.5 };
  const x = useSpring(pointerX, reduceMotion ? { stiffness: 10000, damping: 1000 } : spring);
  const y = useSpring(pointerY, reduceMotion ? { stiffness: 10000, damping: 1000 } : spring);
  const speed = useVelocity(x);
  const lean = useTransform(speed, [-1500, 0, 1500], [-tilt, 0, tilt], { clamp: true });
  const rotate = useSpring(lean, { stiffness: 200, damping: 25 });

  function moveTo(point: HoverPoint, jump: boolean) {
    const box = containerRef.current;
    if (!box) return;
    const bounds = box.getBoundingClientRect();
    const scale = bounds.width / (box.offsetWidth || bounds.width || 1) || 1;
    const px = (point.x - bounds.left) / scale;
    const py = (point.y - bounds.top) / scale;
    const width = Math.min(imageWidth, box.offsetWidth - 12);
    const position = {
      x: Math.max(6, Math.min(px + 18, box.offsetWidth - width - 6)),
      y: Math.max(6, Math.min(py + 18, box.offsetHeight - imageHeight - 6)),
    };
    pointerX.set(position.x);
    pointerY.set(position.y);
    if (jump || reduceMotion) {
      x.jump(position.x);
      y.jump(position.y);
    }
  }

  useMotionValueEvent(pointer, "change", (point) => { if (active) moveTo(point, false); });
  useLayoutEffect(() => { if (active) moveTo(pointer.get(), true); }, [active]);

  return <div ref={containerRef} className="aceternity-hover-links" aria-hidden="true">
    <motion.div className="aceternity-hover-pointer" style={{ x, y, rotate: reduceMotion ? 0 : rotate }}>
      <motion.div initial={false}
        animate={active ? { opacity: 1, scale: 1 } : { opacity: 0, scale: reduceMotion ? 1 : 0.7 }}
        transition={{ type: "spring", stiffness: 300, damping: 26 }}
        style={{ width: imageWidth, maxHeight: imageHeight }} className="aceternity-hover-preview">
        {children}
      </motion.div>
    </motion.div>
  </div>;
}
