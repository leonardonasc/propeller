"use client"

import { authClient } from "../../../../lib/auth-client"
import Link from "next/link"


interface RoadmapItem {
    id: string
    title: string
    description: string | null
    status: "planned" | "in_progress" | "completed"
    category: "feature" | "improvement" | "bug"
    position: number
}

interface RoadmapListProps {
    roadmap: RoadmapItem[]
}

export default function RoadmapList({
    roadmap,
}: RoadmapListProps) {
    const { data: session } = authClient.useSession()

    const isAdmin = session?.user.role === "admin"

    return (
        <div className="space-y-4">
            {roadmap.length === 0 && (
                <div className="rounded-lg border border-dashed border-border bg-card px-6 py-10 text-center">
                    <h2 className="font-semibold">Novidades em breve</h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Estamos preparando as próximas atualizações do Propeller. Volte em breve para acompanhar.
                    </p>
                    {isAdmin && (
                        <Link
                            href="/admin?section=roadmap"
                            className="mt-4 inline-flex rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
                        >
                            Gerenciar roadmap
                        </Link>
                    )}
                </div>
            )}
            {roadmap.map((item) => (
                <article
                    key={item.id}
                    className="rounded-lg border border-border bg-card p-5"
                >
                    <div className="flex items-start justify-between gap-6">
                        <div>
                            <h2 className="font-semibold">
                                {item.title}
                            </h2>

                            {item.description && (
                                <p className="mt-2 text-sm text-muted-foreground">
                                    {item.description}
                                </p>
                            )}
                        </div>

                        {isAdmin && (
                            <Link href="/admin?section=roadmap" className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted">
                                Gerenciar roadmap
                            </Link>
                        )}
                    </div>
                </article>
            ))}
        </div>
    )
}
