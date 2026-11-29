import Link from "next/link"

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

export default function PublicFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-col px-6">
        <div className="mb-1 flex flex-col justify-between gap-x-20 gap-y-12 py-16 md:flex-row md:py-20">
          <div className="max-w-sm">
            <Link
              href="/"
              className="text-4xl font-bold tracking-tight text-primary"
            >
              Propeller
            </Link>

            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Tire suas ideias do papel. Organize seus projetos e dê
              impulso aos seus objetivos.
            </p>
          </div>

          <div className="flex flex-col gap-x-20 gap-y-10 sm:flex-row">
            {linkGroups.map((group) => (
              <div key={group.title}>
                <h2 className="mb-3 text-sm font-semibold text-foreground">
                  {group.title}
                </h2>

                <ul className="flex flex-col gap-y-2">
                  {group.items.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        target={item.external ? "_blank" : undefined}
                        rel={item.external ? "noopener noreferrer" : undefined}
                        className="text-sm text-muted-foreground transition-colors hover:text-primary"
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

        <div className="border-t border-border py-5">
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} Propeller. Todos os direitos
            reservados.
          </p>
        </div>
      </div>
    </footer>
  )
}