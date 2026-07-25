"use client";

import { motion } from "framer-motion";
import { ensureLocalAuth } from "@/lib/local-auth";

export function LoginForm() {
  const enter = () => {
    ensureLocalAuth();
    window.location.href = "/projects";
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="flex flex-col items-center gap-6 w-full max-w-xs mx-auto"
    >
      <button
        onClick={enter}
        className="w-full py-4 bg-white text-black font-mono text-sm tracking-widest hover:bg-white/90 transition-all duration-200 cursor-pointer"
      >
        ENTER →
      </button>
      <p className="text-white/30 font-mono text-xs text-center">
        personal workspace · no credentials required
      </p>
    </motion.div>
  );
}
