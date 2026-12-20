import { TriangleAlert } from "lucide-react";

export function SetupNotice() {
  return (
    <div role="alert" className="mx-auto my-10 max-w-lg rounded-lg border border-amber-300 bg-amber-50 p-5 text-[15px]">
      <p className="flex items-center gap-2 font-semibold">
        <TriangleAlert aria-hidden className="size-5 text-amber-600" /> The database is not connected yet
      </p>
      <p className="mt-2 text-fb-text-2">
        Double-click <b>2-supabase.bat</b> in the project folder. It creates the tables and saves the public Supabase
        URL + key to <code>.env.local</code>. Then restart the site.
      </p>
    </div>
  );
}

export function LoadError({ what }: { what: string }) {
  return (
    <div role="alert" className="mx-auto my-10 max-w-lg rounded-lg border border-red-200 bg-red-50 p-5 text-[15px]">
      <p className="font-semibold">Could not load {what}.</p>
      <p className="mt-1 text-fb-text-2">Please check your internet connection and refresh the page.</p>
    </div>
  );
}
