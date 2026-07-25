"use client";
import Image from "next/image";
import Link from "next/link";
import React, { useRef } from "react";
import { motion } from "framer-motion";
import { TextAnimate } from "@/components/magicui/text-animate";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { BorderBeam } from "@/components/magicui/border-beam";
import { AnimatedBeam } from "@/components/magicui/animated-beam";

import {
  Announcement,
  AnnouncementTag,
  AnnouncementTitle,
} from "@/components/ui/kibo-ui/announcement";
import { ArrowUpRightIcon, Brain, ScanFace, Activity, BarChart3 } from "lucide-react";

// Square component for animated beam
const Circle = React.forwardRef<
  HTMLDivElement,
  { className?: string; children?: React.ReactNode }
>(({ className, children }, ref) => {
  return (
    <div
      ref={ref}
      className={`z-10 flex size-12 items-center justify-center border border-white/20 bg-black/60 p-3 ${className}`}
    >
      {children}
    </div>
  );
});

Circle.displayName = "Circle";

function FloatingPaths({ position }: { position: number }) {
  const paths = Array.from({ length: 36 }, (_, i) => ({
    id: i,
    d: `M-${380 - i * 5 * position} -${189 + i * 6}C-${380 - i * 5 * position} -${189 + i * 6} -${312 - i * 5 * position} ${216 - i * 6} ${152 - i * 5 * position} ${343 - i * 6}C${616 - i * 5 * position} ${470 - i * 6} ${684 - i * 5 * position} ${875 - i * 6} ${684 - i * 5 * position} ${875 - i * 6}`,
    color: `rgba(15,23,42,${0.1 + i * 0.03})`,
    width: 0.5 + i * 0.03,
  }));

  return (
    <div className="absolute inset-0 pointer-events-none z-0">
      <svg
        className="w-full h-full text-white"
        viewBox="0 0 696 316"
        fill="none"
      >
        <title>Background Paths</title>
        {paths.map((path) => (
          <motion.path
            key={path.id}
            d={path.d}
            stroke="currentColor"
            strokeWidth={path.width}
            strokeOpacity={0.1 + path.id * 0.03}
            initial={{ pathLength: 0.3, opacity: 0.6 }}
            animate={{
              pathLength: 1,
              opacity: [0.3, 0.6, 0.3],
              pathOffset: [0, 1, 0],
            }}
            transition={{
              duration: 20 + Math.random() * 10,
              repeat: Number.POSITIVE_INFINITY,
              ease: "linear",
            }}
          />
        ))}
      </svg>
    </div>
  );
}

export default function Landing() {
  const router = useRouter();

  // Refs for animated beam
  const containerRef = useRef<HTMLDivElement>(null);
  const div1Ref = useRef<HTMLDivElement>(null);
  const div2Ref = useRef<HTMLDivElement>(null);
  const div3Ref = useRef<HTMLDivElement>(null);
  const div4Ref = useRef<HTMLDivElement>(null);
  const div6Ref = useRef<HTMLDivElement>(null);
  const div7Ref = useRef<HTMLDivElement>(null);

  return (
    <>
      {/* Hero Section */}
      <div className="min-h-screen bg-black relative overflow-hidden">
        <FloatingPaths position={1} />
        <FloatingPaths position={-1} />
        <nav className="relative z-10 flex items-center py-6 px-8 w-full mx-auto bg-black/50">
          {/* Logo */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <Image
              src="/nemo-fish.svg"
              alt="Nemo logo"
              width={28}
              height={28}
              className="w-7 h-7"
              style={{ imageRendering: "pixelated" }}
            />
            <span className="ml-1 text-lg text-white font-mono">Nemo</span>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
            <button
              onClick={() => router.push("/projects")}
              className="px-4 py-2 hover:bg-white/20 bg-white/5 text-xs text-white font-mono transition cursor-pointer"
            >
              Console ↗
            </button>
          </div>
        </nav>

        <div
          style={{ height: "1px", backgroundColor: "white", opacity: 0.2 }}
          className="w-full mb-4"
        ></div>

        {/* Hero Section */}
        <section
          className="relative flex flex-col items-center justify-center min-h-[calc(100vh-100px)] flex-1 -mt-30"
          style={{
            fontFamily: "GellixMedium, sans-serif",
            minHeight: "calc(100vh - 100px)",
          }}
        >
          {/* Radial overlay for better text legibility */}
          <div
            className="absolute inset-0 z-5"
            style={{
              background:
                "radial-gradient(circle at center, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.6) 40%, rgba(0,0,0,0.3) 70%, transparent 100%)",
            }}
          ></div>

          <div className="relative z-10 w-full flex flex-col items-center">
            <Announcement className="mb-8">
              <AnnouncementTag>Powered by Meta TRIBE v2</AnnouncementTag>
              <AnnouncementTitle>
                fMRI-Grade Brand Intelligence
                <ArrowUpRightIcon className="shrink-0 text-muted-foreground" size={16} />
              </AnnouncementTitle>
            </Announcement>

            <TextAnimate
              animation="fadeIn"
              by="line"
              as="h1"
              className="text-5xl font-mono text-center text-white mb-6 max-w-3xl mx-auto"
            >
              {`See your brand through\n200 simulated brains.`}
            </TextAnimate>
            <TextAnimate
              animation="fadeIn"
              by="line"
              as="p"
              className="mt-2 text-sm text-white/50 text-center max-w-2xl mb-4 font-mono"
            >
              {`Upload a brand video. TRIBE v2 predicts how every frame activates the visual,\nauditory, language, and executive cortex — across 200 AI consumer personas.`}
            </TextAnimate>

            {/* Stat row */}
            <motion.div
              className="flex items-center justify-center gap-8 mt-4 mb-10"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.6 }}
            >
              {[["200","AI Personas"],["20,484","Cortical Vertices"],["7","Cognitive Dimensions"],["<4s","Per Frame"]].map(([v,l]) => (
                <div key={l} className="text-center">
                  <div className="text-xl font-mono text-white font-bold">{v}</div>
                  <div className="text-xs font-mono text-white/30 tracking-widest mt-1">{l.toUpperCase()}</div>
                </div>
              ))}
            </motion.div>

            <motion.div
              className="flex justify-center mt-2"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.8 }}
            >
              <Button
                size="lg"
                className="font-mono text-sm px-8 py-3 cursor-pointer bg-white text-black hover:bg-white/90 transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl"
                onClick={() => router.push("/projects")}
              >
                Start Analyzing
                <ArrowUpRightIcon className="ml-2 h-4 w-4" />
              </Button>
            </motion.div>
          </div>
        </section>

        {/* Gradient fade transition */}
        <div
          className="h-32"
          style={{
            background:
              "linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.3) 30%, rgba(0,0,0,0.7) 70%, rgba(0,0,0,1) 100%)",
          }}
        ></div>
      </div>

      {/* Rest of content with black background */}
      <div className="bg-black -mt-32">
        {/* App Preview Section */}
        <section className="relative z-10 flex justify-center items-center pb-20 px-8 -mt-50">
          <div className="relative max-w-6xl mx-auto">
            <BorderBeam />

            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.5 }}
              className="relative"
              style={{ width: '1200px', maxWidth: '100%' }}
            >
              {/* TRIBE v2 Architecture Flowchart */}
              <div className="shadow-2xl border border-white/20 p-1 w-full" style={{
                background: "#060606",
                fontFamily: "monospace",
                color: "#fff",
                padding: "40px 44px 32px",
                boxSizing: "border-box",
              }}>
                {/* Header */}
                <div style={{ marginBottom: 32 }}>
                  <div style={{ fontSize: 9, letterSpacing: 5, color: "rgba(255,255,255,0.22)", marginBottom: 6 }}>MODEL ARCHITECTURE</div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
                    <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: 2 }}>TRIBE v2</span>
                    <span style={{ fontSize: 10, color: "rgba(255,255,255,0.3)" }}>tri-modal fMRI prediction pipeline</span>
                  </div>
                </div>

                {/* Pipeline */}
                <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 36 }}>

                  {/* INPUT BOX */}
                  <div style={{ border: "1px solid rgba(255,255,255,0.18)", borderRadius: 8, overflow: "hidden", flexShrink: 0, minWidth: 200 }}>
                    {/* Video row */}
                    <div style={{ padding: "11px 14px", borderBottom: "1px solid rgba(255,255,255,0.1)", display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{ flex: 1, background: "rgba(255,255,255,0.06)", borderRadius: 4, height: 34, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, color: "rgba(255,255,255,0.5)" }}>▶</div>
                      <div style={{ textAlign: "right" }}>
                        {/* camera icon */}
                        <svg width="18" height="14" viewBox="0 0 18 14" fill="none" style={{ display: "block", margin: "0 0 2px auto" }}>
                          <rect x="1" y="3" width="16" height="10" rx="2" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5"/>
                          <circle cx="9" cy="8" r="2.5" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5"/>
                          <path d="M6 1l1.5 2h3L12 1" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" strokeLinejoin="round"/>
                        </svg>
                        <div style={{ fontSize: 7, letterSpacing: 2, color: "rgba(255,255,255,0.3)" }}>Video</div>
                      </div>
                    </div>
                    {/* Audio row */}
                    <div style={{ padding: "11px 14px", borderBottom: "1px solid rgba(255,255,255,0.1)", display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 2, height: 34 }}>
                        {[2,5,9,4,8,3,10,6,8,4,7,3,9,5,8,4,6,3].map((h, i) => (
                          <div key={i} style={{ width: 4, height: h * 2.8, background: "rgba(255,255,255,0.45)", borderRadius: 1 }} />
                        ))}
                      </div>
                      <div style={{ textAlign: "right" }}>
                        {/* speaker icon */}
                        <svg width="16" height="14" viewBox="0 0 16 14" fill="none" style={{ display: "block", margin: "0 0 2px auto" }}>
                          <path d="M2 4.5h2.5L8 1.5v11L4.5 9.5H2v-5z" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" strokeLinejoin="round"/>
                          <path d="M10 3.5c1.5 1 2 2.5 2 3.5s-.5 2.5-2 3.5" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" strokeLinecap="round"/>
                          <path d="M12.5 1.5c2 1.5 3 3.5 3 5.5s-1 4-3 5.5" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" strokeLinecap="round"/>
                        </svg>
                        <div style={{ fontSize: 7, letterSpacing: 2, color: "rgba(255,255,255,0.3)" }}>Audio</div>
                      </div>
                    </div>
                    {/* Text row */}
                    <div style={{ padding: "11px 14px", display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{ flex: 1, fontSize: 10, color: "rgba(255,255,255,0.55)" }}>
                        Hey,{" "}
                        <span style={{ background: "rgba(255,255,255,0.12)", padding: "1px 5px", borderRadius: 3 }}>how</span>
                        {" "}you doin'?
                      </div>
                      <div style={{ textAlign: "right" }}>
                        {/* text/T icon */}
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ display: "block", margin: "0 0 2px auto" }}>
                          <rect x="1" y="1" width="12" height="12" rx="2" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5"/>
                          <path d="M4 4.5h6M7 4.5v5" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" strokeLinecap="round"/>
                        </svg>
                        <div style={{ fontSize: 7, letterSpacing: 2, color: "rgba(255,255,255,0.3)" }}>Text</div>
                      </div>
                    </div>
                  </div>

                  {/* Arrow */}
                  <div style={{ fontSize: 18, color: "rgba(255,255,255,0.25)", flexShrink: 0 }}>→</div>

                  {/* ENCODERS */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 10, flexShrink: 0 }}>
                    {[
                      { name: "V-JEPA2",     sub: "visual encoder" },
                      { name: "wav2vec 2.0", sub: "audio encoder" },
                      { name: "Llama 3.2",   sub: "language encoder" },
                    ].map(({ name, sub }) => (
                      <div key={name} style={{ border: "1px solid rgba(255,255,255,0.14)", borderRadius: 6, padding: "9px 18px", background: "rgba(255,255,255,0.04)", textAlign: "center", minWidth: 130 }}>
                        <div style={{ fontSize: 12, fontWeight: 600 }}>{name}</div>
                        <div style={{ fontSize: 7, color: "rgba(255,255,255,0.28)", marginTop: 3, letterSpacing: 1 }}>{sub}</div>
                      </div>
                    ))}
                  </div>

                  {/* Arrow */}
                  <div style={{ fontSize: 18, color: "rgba(255,255,255,0.25)", flexShrink: 0 }}>→</div>

                  {/* TRANSFORMER */}
                  <div style={{ border: "1px solid rgba(255,255,255,0.18)", borderRadius: 8, padding: "22px 18px", background: "rgba(255,255,255,0.05)", textAlign: "center", flexShrink: 0, width: 120 }}>
                    {/* gear icon */}
                    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" style={{ margin: "0 auto 8px" }}>
                      <circle cx="16" cy="16" r="5" stroke="rgba(255,255,255,0.7)" strokeWidth="2"/>
                      {[0,45,90,135,180,225,270,315].map(a => (
                        <rect key={a} x="15" y="4" width="2" height="5" rx="1" fill="rgba(255,255,255,0.7)"
                          transform={`rotate(${a} 16 16)`}/>
                      ))}
                    </svg>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>Transformer</div>
                    <div style={{ fontSize: 7, color: "rgba(255,255,255,0.28)", marginTop: 4, letterSpacing: 1 }}>universal integration</div>
                  </div>

                  {/* Arrow */}
                  <div style={{ fontSize: 18, color: "rgba(255,255,255,0.25)", flexShrink: 0 }}>→</div>

                  {/* SUBJECT BLOCK */}
                  <div style={{ border: "1px solid rgba(255,255,255,0.18)", borderRadius: 8, padding: "22px 18px", background: "rgba(255,255,255,0.05)", textAlign: "center", flexShrink: 0, width: 120 }}>
                    {/* people icon */}
                    <svg width="32" height="28" viewBox="0 0 32 28" fill="none" style={{ margin: "0 auto 8px" }}>
                      <circle cx="16" cy="8" r="4" stroke="rgba(255,255,255,0.7)" strokeWidth="2"/>
                      <path d="M8 26c0-4.4 3.6-8 8-8s8 3.6 8 8" stroke="rgba(255,255,255,0.7)" strokeWidth="2" strokeLinecap="round"/>
                      <circle cx="6" cy="10" r="3" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5"/>
                      <path d="M1 26c0-3.3 2.2-6 5-6" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" strokeLinecap="round"/>
                      <circle cx="26" cy="10" r="3" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5"/>
                      <path d="M31 26c0-3.3-2.2-6-5-6" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" strokeLinecap="round"/>
                    </svg>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>Subject</div>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>Block</div>
                    <div style={{ fontSize: 7, color: "rgba(255,255,255,0.28)", marginTop: 4, letterSpacing: 1 }}>720 subjects</div>
                  </div>

                  {/* Arrow */}
                  <div style={{ fontSize: 18, color: "rgba(255,255,255,0.25)", flexShrink: 0 }}>→</div>

                  {/* OUTPUT */}
                  <div style={{ border: "1px solid rgba(255,255,255,0.18)", borderRadius: 8, padding: "22px 18px", background: "rgba(255,255,255,0.05)", textAlign: "center", flex: 1 }}>
                    <div style={{ fontSize: 28, fontWeight: 800, color: "#ffffff", letterSpacing: -1, marginBottom: 6 }}>20,484</div>
                    <div style={{ fontSize: 8, letterSpacing: 3, color: "rgba(255,255,255,0.45)" }}>CORTICAL</div>
                    <div style={{ fontSize: 8, letterSpacing: 3, color: "rgba(255,255,255,0.45)" }}>VERTICES</div>
                    <div style={{ fontSize: 7, color: "rgba(255,255,255,0.3)", marginTop: 8, letterSpacing: 1 }}>fMRI BOLD prediction</div>
                  </div>
                </div>

                {/* 3-stage explanation */}
                <div style={{ display: "flex", gap: 20, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 24 }}>
                  {[
                    { n: "1", label: "TRI-MODAL ENCODING", desc: "Pretrained audio, video and language encoders extract features shared by AI models and the human brain" },
                    { n: "2", label: "UNIVERSAL INTEGRATION", desc: "A transformer learns representations shared across all stimuli, tasks and individuals — 720 fMRI subjects" },
                    { n: "3", label: "BRAIN MAPPING", desc: "Subject layer maps universal representations onto individual fMRI voxels — the BOLD signal per vertex" },
                  ].map(({ n, label, desc }) => (
                    <div key={n} style={{ flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 7 }}>
                        <span style={{ fontSize: 10, color: "rgba(255,255,255,0.6)", fontWeight: 700 }}>{n}</span>
                        <span style={{ fontSize: 7, letterSpacing: 2, color: "rgba(255,255,255,0.35)" }}>{label}</span>
                      </div>
                      <div style={{ fontSize: 9, color: "rgba(255,255,255,0.28)", lineHeight: 1.8 }}>{desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        <div className="max-w-7xl h-[1px] bg-white/20 mx-auto mb-20"></div>

        {/* Research Foundation Section */}
        <section className="relative z-10 flex flex-col items-center pb-20 px-8">
          <div className="max-w-4xl mx-auto text-center">
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.7 }}
              className="text-xs font-mono text-white/30 mb-8 tracking-widest uppercase"
            >
              Built on peer-reviewed neuroscience
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.9 }}
              className="flex items-center justify-center gap-12 flex-wrap"
            >
              {[
                { label: "Meta FAIR", sub: "TRIBE v2 Foundation Model" },
                { label: "fsaverage5", sub: "FreeSurfer Cortical Atlas" },
                { label: "CortexLab", sub: "Streaming Brain Inference" },
                { label: "HCP-MMP 1.0", sub: "Multi-Modal Parcellation" },
              ].map(({ label, sub }) => (
                <div key={label} className="text-center px-4">
                  <div className="text-sm font-mono text-white/80 font-bold">{label}</div>
                  <div className="text-xs font-mono text-white/30 mt-1">{sub}</div>
                </div>
              ))}
            </motion.div>
          </div>
        </section>

        {/* Features Section */}
        <section className="relative z-10 flex flex-col items-center py-20 px-8">
          <div className="max-w-6xl mx-auto text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="mb-8"
            >
              <div className="inline-block px-4 py-2 bg-white/5 border border-white/10">
                <span className="text-xs font-mono text-white">How it works</span>
              </div>
            </motion.div>

            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.4 }}
              className="text-3xl font-mono text-white mb-4 max-w-4xl mx-auto"
            >
              The first brand intelligence platform built on cortical neuroscience
            </motion.h2>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.6 }}
              className="text-sm font-mono text-white/50 mb-16 max-w-2xl mx-auto"
            >
              Traditional focus groups tell you what people think. Nemo tells you what their brain does —
              using the same foundation model Meta FAIR uses in cutting-edge fMRI neuroscience research.
            </motion.p>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.8 }}
                className="border border-white/10 bg-black/40 p-6 hover:bg-white/5 hover:border-white/20 transition-all duration-300 text-left group">
                <motion.div className="w-12 h-12 bg-white/5 border border-white/10 flex items-center justify-center mb-4 group-hover:bg-white/10 transition-colors"
                  whileHover={{ scale: 1.1 }} transition={{ type: "spring", stiffness: 400, damping: 17 }}>
                  <Brain className="w-6 h-6 text-white" />
                </motion.div>
                <h3 className="text-base font-mono text-white mb-3">Cortical Encoding</h3>
                <p className="text-xs font-mono text-white/50 leading-relaxed">
                  Meta's TRIBE v2 foundation model predicts fMRI-grade BOLD signals across 20,484 cortical vertices
                  from your video — the same model used in peer-reviewed neuroscience.
                </p>
              </motion.div>

              <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.9 }}
                className="border border-white/10 bg-black/40 p-6 hover:bg-white/5 hover:border-white/20 transition-all duration-300 text-left group">
                <motion.div className="w-12 h-12 bg-white/5 border border-white/10 flex items-center justify-center mb-4 group-hover:bg-white/10 transition-colors"
                  whileHover={{ scale: 1.1 }} transition={{ type: "spring", stiffness: 400, damping: 17 }}>
                  <ScanFace className="w-6 h-6 text-white" />
                </motion.div>
                <h3 className="text-base font-mono text-white mb-3">200 AI Personas</h3>
                <p className="text-xs font-mono text-white/50 leading-relaxed">
                  Every analysis runs through 200 demographically diverse consumer personas —
                  different generations, industries, psychographics, and global markets. No recruiting required.
                </p>
              </motion.div>

              <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 1.0 }}
                className="border border-white/10 bg-black/40 p-6 hover:bg-white/5 hover:border-white/20 transition-all duration-300 text-left group">
                <motion.div className="w-12 h-12 bg-white/5 border border-white/10 flex items-center justify-center mb-4 group-hover:bg-white/10 transition-colors"
                  whileHover={{ scale: 1.1 }} transition={{ type: "spring", stiffness: 400, damping: 17 }}>
                  <Activity className="w-6 h-6 text-white" />
                </motion.div>
                <h3 className="text-base font-mono text-white mb-3">Live Brain Map</h3>
                <p className="text-xs font-mono text-white/50 leading-relaxed">
                  Watch a real 3D cortical surface light up as TRIBE v2 encodes your video frame by frame.
                  Click any brain region to understand what that activation means for your brand.
                </p>
              </motion.div>

              <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 1.1 }}
                className="border border-white/10 bg-black/40 p-6 hover:bg-white/5 hover:border-white/20 transition-all duration-300 text-left group">
                <motion.div className="w-12 h-12 bg-white/5 border border-white/10 flex items-center justify-center mb-4 group-hover:bg-white/10 transition-colors"
                  whileHover={{ scale: 1.1 }} transition={{ type: "spring", stiffness: 400, damping: 17 }}>
                  <BarChart3 className="w-6 h-6 text-white" />
                </motion.div>
                <h3 className="text-base font-mono text-white mb-3">Brand Intelligence</h3>
                <p className="text-xs font-mono text-white/50 leading-relaxed">
                  Brand impact score, recall prediction, second-by-second attention timeline, cognitive risk flags,
                  and peak cortical latency — all derived from pure neuroscience. No surveys, no guesswork.
                </p>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ASCII Art Section with Footer overlay */}
        <section className="relative z-0 w-full bg-black overflow-hidden -mt-40" style={{ height: "750px" }}>
          <div 
            className="w-full h-full"
            style={{
              backgroundImage: "url('/ascii2.png')",
              backgroundSize: "100% auto",
              backgroundPosition: "center top",
              backgroundRepeat: "no-repeat",
              filter: "brightness(1.2) contrast(1.5)",
              mixBlendMode: "lighten"
            }}
          />
          
          {/* Footer overlaying ASCII art at bottom */}
          <footer className="absolute bottom-0 left-0 right-0 z-20 bg-black/90 backdrop-blur-sm border-t border-white/10 py-8">
            <div className="max-w-6xl mx-auto px-8">
              <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <Image
                    src="/nemo-fish.svg"
                    alt="Nemo logo"
                    width={22}
                    height={22}
                    className="w-6 h-6"
                    style={{ imageRendering: "pixelated" }}
                  />
                  <span className="text-sm text-white font-mono">Nemo</span>
                </div>
                <div className="text-xs text-white/40 font-mono">
                  © 2026 Nemo. fMRI-grade brand intelligence powered by Meta TRIBE v2.
                </div>
                <div className="flex items-center gap-6 text-xs font-mono">
                  <a href="/projects" className="text-white/60 hover:text-white transition">
                    Console
                  </a>
                </div>
              </div>
            </div>
          </footer>
        </section>

      </div>
    </>
  );
}
