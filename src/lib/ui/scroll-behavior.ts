/**
 * 'smooth' unless the user asked the OS to reduce motion. An explicit `behavior: 'smooth'` in JS
 * overrides any CSS setting, and framer-motion's MotionConfig doesn't cover window scrolls.
 */
export function scrollBehavior(): ScrollBehavior {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth';
}
