"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";

export default function LandingReveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const elementRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          element.dataset.revealState = "visible";
          if (!reduceMotion) {
            void animate(
              element,
              { opacity: [0, 1], y: [18, 0] },
              { duration: 0.6, ease: [0.2, 0.75, 0.25, 1] },
            );
          }
          observer.unobserve(element);
        } else if (!element.dataset.revealState) {
          element.dataset.revealState = "pending";
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [reduceMotion]);

  return <div ref={elementRef} className={`landing-reveal ${className ?? ""}`}>{children}</div>;
}
