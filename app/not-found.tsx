import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-fb-bg px-4 py-20 text-center">
      <h1 className="text-[24px] font-bold">This listing isn&apos;t available</h1>
      <p className="mt-2 text-fb-text-2">It may have been removed, or the link is wrong.</p>
      <Link href="/" className="focus-ring mt-5 rounded-md bg-fb-blue px-4 py-2 font-semibold text-white hover:bg-fb-blue-hover">
        Go to Marketplace
      </Link>
    </main>
  );
}
