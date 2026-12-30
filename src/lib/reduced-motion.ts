/** Whether the system asks for no movement. CSS already obeys it: this is for a movement made in code. */
export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
