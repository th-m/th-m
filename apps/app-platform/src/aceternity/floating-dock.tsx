// Adapted from the Aceternity UI registry · https://ui.aceternity.com/components/floating-dock
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import type { MotionValue } from "motion/react";
import { useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { LayoutPanelTop } from "lucide-react";

export type FloatingDockItem = {
  id: string; title: string; icon: ReactNode;
  appearance: { "data-tone": string; style: CSSProperties };
};
interface DockProps {
  items: FloatingDockItem[];
  selected?: string;
  onSelect: (id: string) => void;
}

export function FloatingDock(props: DockProps) {
  const [open, setOpen] = useState(false);
  const mouseX = useMotionValue(Infinity);
  return <>
    <motion.div className="aceternity-dock-desktop"
      onMouseMove={(event) => mouseX.set(event.clientX)} onMouseLeave={() => mouseX.set(Infinity)}>
      {props.items.map((item) => <IconContainer key={item.id} mouseX={mouseX} item={item} {...props} />)}
    </motion.div>
    <div className="aceternity-dock-mobile">
      <AnimatePresence>
        {open && <motion.div className="aceternity-dock-mobile-items" initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>
          {props.items.map((item) => <button key={item.id} type="button" {...item.appearance} aria-expanded={props.selected === item.id}
            onClick={() => props.onSelect(item.id)}>{item.icon}{item.title}</button>)}
        </motion.div>}
      </AnimatePresence>
      <button type="button" aria-label="Edit categories" aria-expanded={open} onClick={() => setOpen(!open)}>
        <LayoutPanelTop size={18} aria-hidden="true" />
      </button>
    </div>
  </>;
}

function IconContainer({ item, mouseX, selected, onSelect }: DockProps & { item: FloatingDockItem; mouseX: MotionValue<number> }) {
  const ref = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedMotion();
  const [hovered, setHovered] = useState(false);
  const distance = useTransform(mouseX, (x) => {
    const bounds = ref.current?.getBoundingClientRect();
    return bounds ? x - bounds.left - bounds.width / 2 : Infinity;
  });
  const settings = { mass: 0.1, stiffness: 150, damping: 12 };
  const width = useSpring(useTransform(distance, [-145, 0, 145], [36, 62, 36]), settings);
  const height = useSpring(useTransform(distance, [-145, 0, 145], [36, 62, 36]), settings);
  const iconWidth = useSpring(useTransform(distance, [-145, 0, 145], [18, 27, 18]), settings);
  const iconHeight = useSpring(useTransform(distance, [-145, 0, 145], [18, 27, 18]), settings);

  return <motion.button type="button" ref={ref} {...item.appearance}
    style={{ ...item.appearance.style, ...(reduceMotion ? {} : { width, height }) }}
    aria-label={item.title} aria-expanded={selected === item.id} onClick={() => onSelect(item.id)}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={() => setHovered(true)} onBlur={() => setHovered(false)}>
    <AnimatePresence>
      {hovered && <motion.span className="aceternity-dock-tooltip" aria-hidden="true"
        initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
        {item.title}
      </motion.span>}
    </AnimatePresence>
    <motion.span className="aceternity-dock-icon" style={reduceMotion ? undefined : { width: iconWidth, height: iconHeight }}>
      {item.icon}
    </motion.span>
  </motion.button>;
}
