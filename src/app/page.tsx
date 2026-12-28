export default function Home() {
  return (
    <main className="grid min-h-svh place-items-center px-6 py-12">
      <div className="max-w-xl">
        <p className="mb-5 flex items-center gap-2 text-sm font-medium text-teal-800">
          <span aria-hidden="true" className="size-2 rounded-full bg-teal-600" />
          In development
        </p>
        <h1 className="text-5xl font-semibold tracking-tight sm:text-7xl">
          Anonymous Talk
        </h1>
        <p className="mt-5 text-lg leading-8 text-slate-700">
          A private inbox for anonymous feedback. Submissions are not open yet.
        </p>
      </div>
    </main>
  );
}
