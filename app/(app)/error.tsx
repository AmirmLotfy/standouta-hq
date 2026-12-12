"use client";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card mx-auto mt-10 max-w-md p-6 text-center">
      <h2 className="text-lg font-semibold">That didn't work</h2>
      <p className="muted mt-1">The change wasn't saved. Try again, and if it keeps happening, tell Amir what you clicked.</p>
      <button onClick={reset} className="btn-primary mt-4">Try again</button>
    </div>
  );
}
