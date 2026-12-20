import type { Metadata } from "next";

import { CreateListingForm } from "@/components/create-listing-form";
import { SetupNotice } from "@/components/notice";
import { getSupabase } from "@/lib/supabase";

export const metadata: Metadata = { title: "Create new listing" };

export default function CreatePage() {
  return (
    <main className="flex-1 bg-fb-bg px-3 py-6 sm:px-4">
      <div className="mx-auto max-w-[640px]">
        <p className="text-[13px] font-semibold text-fb-text-2">Marketplace</p>
        <h1 className="text-[24px] leading-tight font-bold">Create new listing</h1>
        {getSupabase() ? <CreateListingForm /> : <SetupNotice />}
      </div>
    </main>
  );
}
