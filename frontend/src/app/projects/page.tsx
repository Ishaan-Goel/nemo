"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Plus, FolderOpen, Calendar, Activity } from "lucide-react";
import { motion } from "framer-motion";
import { ensureLocalAuth } from "@/lib/local-auth";

interface Project {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
}

const STORAGE_KEY = "neurotunnel_projects";

function loadProjects(): Project[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function saveProjects(projects: Project[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const router = useRouter();

  useEffect(() => {
    ensureLocalAuth();
    setProjects(loadProjects());
  }, []);

  const createProject = () => {
    if (!name.trim()) return;
    const project: Project = {
      id: `proj_${Date.now()}`,
      name: name.trim(),
      description: description.trim(),
      createdAt: new Date().toISOString(),
    };
    const updated = [project, ...projects];
    saveProjects(updated);
    setProjects(updated);
    setName("");
    setDescription("");
    setShowCreate(false);
    // Go straight to the brain analysis workspace
    router.push(`/analyze?project=${project.id}&name=${encodeURIComponent(project.name)}`);
  };

  const openProject = (project: Project) => {
    router.push(`/analyze?project=${project.id}&name=${encodeURIComponent(project.name)}`);
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Header */}
      <header className="border-b border-white/10 bg-black/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3 hover:opacity-70 transition-opacity">
            <Image src="/nemo-fish.svg" alt="Nemo logo" width={28} height={28} className="w-7 h-7" style={{ imageRendering: "pixelated" }} />
            <div>
              <h1 className="text-md font-mono">Nemo</h1>
              <p className="text-xs text-white/60 font-mono">Projects</p>
            </div>
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Title row */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-mono text-white mb-2">Your Projects</h2>
            <p className="text-sm font-mono text-white/60">
              Each project is a brand video analysis workspace
            </p>
          </div>
          <Button
            onClick={() => setShowCreate(true)}
            className="font-mono bg-white text-black hover:bg-white/90"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Project
          </Button>
        </div>

        {/* Create dialog */}
        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogContent className="bg-black border-white/20 text-white">
            <DialogHeader>
              <DialogTitle className="font-mono">New Project</DialogTitle>
              <DialogDescription className="font-mono text-white/60">
                Give it a name — you'll upload the video next.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div>
                <Label htmlFor="pname" className="font-mono text-white/80">Project Name</Label>
                <Input
                  id="pname"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && createProject()}
                  placeholder="e.g. Nike Summer Campaign"
                  autoFocus
                  className="mt-1 bg-white/5 border-white/20 text-white font-mono"
                />
              </div>
              <div>
                <Label htmlFor="pdesc" className="font-mono text-white/80">Description (optional)</Label>
                <Input
                  id="pdesc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What brand / campaign is this for?"
                  className="mt-1 bg-white/5 border-white/20 text-white font-mono"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <Button
                  onClick={createProject}
                  disabled={!name.trim()}
                  className="flex-1 font-mono bg-white text-black hover:bg-white/90"
                >
                  Create & Open Workspace →
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setShowCreate(false)}
                  className="font-mono border-white/20 text-white hover:bg-white/10"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Project grid */}
        {projects.length === 0 ? (
          <div className="text-center py-24">
            <FolderOpen className="w-16 h-16 mx-auto text-white/20 mb-4" />
            <h3 className="text-lg font-mono text-white/60 mb-2">No projects yet</h3>
            <p className="text-sm font-mono text-white/40 mb-8">
              Create a project to start your brain analysis
            </p>
            <Button
              onClick={() => setShowCreate(true)}
              className="font-mono bg-white text-black hover:bg-white/90"
            >
              <Plus className="w-4 h-4 mr-2" />
              Create Your First Project
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((project, i) => (
              <motion.div
                key={project.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.08 }}
              >
                <Card
                  onClick={() => openProject(project)}
                  className="bg-black/40 border-white/20 hover:border-white/50 transition-all cursor-pointer group"
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="px-2 py-1 bg-white/10 border border-white/20 text-xs font-mono text-white/70">
                        brain analysis
                      </span>
                    </div>
                    <CardTitle className="font-mono text-white text-lg">{project.name}</CardTitle>
                    {project.description && (
                      <CardDescription className="font-mono text-white/50 text-sm">
                        {project.description}
                      </CardDescription>
                    )}
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between text-xs font-mono text-white/40 mb-4">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {formatDate(project.createdAt)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Activity className="w-3 h-3" />
                        TRIBE v2
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full font-mono text-black bg-white/90 hover:bg-white group-hover:bg-white text-xs"
                    >
                      Open Workspace →
                    </Button>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
