import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

const Ctx = createContext(null);
export const useToast = () => useContext(Ctx);

const ICONS = { success: CheckCircle2, error: AlertTriangle, info: Info };
const COLORS = { success: "text-human", error: "text-ai", info: "text-blue" };

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const dismiss = useCallback((id) => setItems((i) => i.filter((t) => t.id !== id)), []);
  const push = useCallback((type, message, title) => {
    const id = crypto.randomUUID();
    setItems((i) => [...i.slice(-3), { id, type, message, title }]);
    setTimeout(() => dismiss(id), type === "error" ? 7000 : 4200);
  }, [dismiss]);
  const api = useMemo(() => ({
    success: (m, t) => push("success", m, t), error: (m, t) => push("error", m, t), info: (m, t) => push("info", m, t),
  }), [push]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex w-[min(92vw,380px)] flex-col gap-2 no-print" role="region" aria-label="Notifications" aria-live="polite">
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const Icon = ICONS[t.type];
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40, scale: 0.96 }} transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className="glass flex items-start gap-3 p-3.5 pr-2.5" role={t.type === "error" ? "alert" : "status"}>
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${COLORS[t.type]}`} />
                <div className="min-w-0 flex-1 text-sm">
                  {t.title && <p className="font-semibold">{t.title}</p>}
                  <p className="text-snow/85 break-words">{t.message}</p>
                </div>
                <button onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="rounded-lg p-1 text-muted hover:bg-white/5 hover:text-snow"><X className="h-4 w-4" /></button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
