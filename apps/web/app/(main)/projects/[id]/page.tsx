import { headers } from "next/headers"
import { getProjectById } from "../../../src/services/projects"
import { getUser } from "../../../src/services/users"
import  ProjectWorkspace  from "./_components/project-workspace"

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function ProjectOverviewPage({ params }: PageProps) {
  const { id } = await params
  const cookie = (await headers()).get("cookie") || ""
  const [project, user] = await Promise.all([
    getProjectById(id),
    getUser({ cookie }),
  ])

  return <ProjectWorkspace project={project} isPremium={user.plan === "premium"} />
}