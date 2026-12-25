import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

/** @type {[number, number, number, number]} */
export const ease = [0.22, 1, 0.36, 1];
export const appear = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.48, ease } },
};
export const sequence = { hidden: {}, visible: { transition: { staggerChildren: 0.065 } } };

export function Reveal({ children, ...props }) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      {...props}
      variants={appear}
      initial={reduce ? false : 'hidden'}
      whileInView="visible"
      viewport={{ once: true, amount: 0.2 }}
    >
      {children}
    </motion.section>
  );
}
export function Card({ children, className = 'panel stack', ...props }) {
  const reduce = useReducedMotion();
  return (
    <motion.article
      {...props}
      className={'lift ' + className}
      variants={appear}
      whileHover={reduce ? undefined : { y: -4 }}
      transition={{ duration: 0.24, ease }}
    >
      {children}
    </motion.article>
  );
}

export function Tap(props) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      {...props}
      whileTap={reduce ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.16, ease }}
    />
  );
}

export function Transition({ page, children }) {
  const reduce = useReducedMotion();
  if (reduce)
    return (
      <div key={page} className="stack">
        {children}
      </div>
    );
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        className="stack"
        key={page}
        initial={{ opacity: 0, y: 9 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -5, transition: { duration: 0.105, ease } }}
        transition={{ duration: 0.23, ease }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
