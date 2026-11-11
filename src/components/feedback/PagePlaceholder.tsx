interface PagePlaceholderProps {
  title: string
  description: string
  phaseHint: string
}

export function PagePlaceholder({ title, description, phaseHint }: PagePlaceholderProps) {
  return (
    <section className="mx-auto max-w-4xl">
      <header className="mb-6">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{description}</p>
      </header>

      <div className="rounded-[var(--radius)] border border-dashed border-border bg-surface px-5 py-8">
        <p className="text-sm font-medium text-foreground">Phase 0 placeholder</p>
        <p className="mt-2 text-sm text-muted-foreground">
          No business data or persistence is wired yet. {phaseHint}
        </p>
      </div>
    </section>
  )
}
