"use client";

import { useEffect, useState, Suspense } from 'react'
import { ensureLocalAuth } from '@/lib/local-auth'
import { useRouter, useSearchParams } from 'next/navigation'
import { Dashboard } from "@/components/dashboard"
import { AgentLoading } from "@/components/agent-loading"

function DashboardContent() {
  const [user, setUser] = useState<any>(null)
  const [projectId, setProjectId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    ensureLocalAuth();
    const userData = localStorage.getItem('user_data')

    try {
      const parsedUser = JSON.parse(userData!)
      setUser(parsedUser)
      
      // Get project ID from URL params
      const projectParam = searchParams.get('project')
      if (projectParam) {
        setProjectId(projectParam)
        console.log('🔐 User authenticated on dashboard with project:', parsedUser, projectParam)
      } else {
        // No project specified, redirect to projects page
        router.push('/projects')
        return
      }
    } catch (error) {
      console.error('❌ Error parsing user data:', error)
    }

    setIsLoading(false)
  }, [router, searchParams])

  // Show loading while checking authentication
  if (isLoading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-white font-mono">Loading...</div>
      </div>
    )
  }

  // Show dashboard if user is authenticated and project is selected
  if (user && projectId) {
    return (
      <div className="w-full min-h-screen bg-black">
        <Dashboard user={user} projectId={projectId} />
      </div>
    )
  }

  // This shouldn't happen due to the redirect above, but just in case
  return null
}

export default function DashboardPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-white font-mono">Loading...</div>
      </div>
    }>
      <DashboardContent />
    </Suspense>
  )
}
