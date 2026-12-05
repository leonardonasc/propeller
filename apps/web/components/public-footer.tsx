import Link from "next/link"
import PropellerIcon from "./propeller-icon"

const linkGroups = [
  {
    title: "Explorar",
    items: [
      { label: "História", href: "/historia" },
      { label: "Como funciona", href: "/#como-funciona" },
      { label: "Recursos", href: "/#recursos" },
      { label: "Preços", href: "/#precos" },
    ],
  },
  {
    title: "Dev",
    items: [
      {
        label: "Repositório",
        href: "https://github.com/leonardonasc/propeller",
        external: true,
      },
      { label: "Roadmap", href: "/roadmap" },
      { label: "Novidades", href: "/changelog" },
    ],
  },
]

export default function PublicFooter({ variant = "default" }: { variant?: "default" | "landing" }) {
  const isLanding = variant === "landing"

  return (
    <footer className={isLanding ? "border-t border-border bg-background text-foreground" : "border-t border-border"}>
      <div className={`mx-auto flex w-full ${isLanding ? "max-w-[1440px] px-5 sm:px-8 lg:px-10" : "max-w-6xl px-6"} flex-col`}>
        <div className="mb-1 flex flex-col justify-between gap-x-20 gap-y-12 py-16 md:flex-row md:py-20">
          <div className="max-w-sm">
            <Link href="/" className={isLanding ? "inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-foreground" : "text-4xl font-bold tracking-tight text-primary"}>
              {isLanding && <span className="grid size-8 place-items-center rounded-sm bg-primary text-white"><PropellerIcon size={17} /></span>}
              Propeller
            </Link>

            <p className={`mt-3 text-sm leading-6 ${isLanding ? "text-muted-foreground" : "text-muted-foreground"}`}>
              Tire suas ideias do papel. Organize seus projetos e dê
              impulso aos seus objetivos.
            </p>
          </div>

          <div className="flex flex-col gap-x-20 gap-y-10 sm:flex-row">
            {linkGroups.map((group) => (
              <div key={group.title}>
                <h2 className={`mb-3 text-sm font-semibold ${isLanding ? "text-foreground" : "text-foreground"}`}>
                  {group.title}
                </h2>

                <ul className="flex flex-col gap-y-2">
                  {group.items.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        target={item.external ? "_blank" : undefined}
                        rel={item.external ? "noopener noreferrer" : undefined}
                        className={`text-sm transition-colors ${isLanding ? "text-muted-foreground hover:text-foreground" : "text-muted-foreground hover:text-primary"}`}
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className={`border-t py-5 ${isLanding ? "border-border" : "border-border"}`}>
          <p className={`text-xs ${isLanding ? "text-muted-foreground" : "text-muted-foreground"}`}>
            © {new Date().getFullYear()} Propeller. Todos os direitos
            reservados.
          </p>
        </div>
      </div>
    </footer>
  )
}
