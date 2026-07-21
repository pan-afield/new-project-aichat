const stack = ['Next.js', 'NestJS', 'PostgreSQL', 'Prisma'];

export default function Home() {
  return (
    <main className="min-h-screen bg-[var(--canvas)] text-[var(--ink)]">
      <section className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-between px-6 py-8 sm:px-10 sm:py-10">
        <header className="flex items-center justify-between border-b border-black/10 pb-5">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em]">
            Workspace / 01
          </p>
          <span className="flex items-center gap-2 text-xs font-medium">
            <i
              className="size-2 rounded-full bg-emerald-500"
              aria-hidden="true"
            />
            Ready to build
          </span>
        </header>

        <div className="grid items-end gap-12 py-20 lg:grid-cols-[1fr_18rem]">
          <div>
            <p className="mb-7 font-mono text-xs font-semibold uppercase text-[var(--accent)]">
              Full-stack foundation
            </p>
            <h1 className="max-w-4xl text-5xl font-semibold leading-[1.02] sm:text-7xl lg:text-8xl">
              The foundation is in place.
            </h1>
          </div>
          <p className="max-w-sm text-sm leading-7 text-black/60">
            一个干净、可扩展的全栈工作区。前后端边界清晰，数据库独立管理，等待下一步业务落地。
          </p>
        </div>

        <footer className="grid gap-px overflow-hidden border border-black/10 bg-black/10 sm:grid-cols-2 lg:grid-cols-4">
          {stack.map((item, index) => (
            <div
              className="flex min-h-28 flex-col justify-between bg-[var(--canvas)] p-5"
              key={item}
            >
              <span className="font-mono text-xs text-black/40">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="text-lg font-semibold">{item}</span>
            </div>
          ))}
        </footer>
      </section>
    </main>
  );
}
