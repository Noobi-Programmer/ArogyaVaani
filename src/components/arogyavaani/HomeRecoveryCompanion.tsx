"use client";

import { useState } from "react";
import { Mic, Phone, Stethoscope, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function HomeRecoveryCompanion() {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-24">
      <header className="pt-6">
        <p className="ta text-xl font-bold text-teal-700" lang="ta">
          வணக்கம்
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Vanakkam, Lakshmi
        </h1>
        <p className="mt-1 text-sm font-semibold text-slate-700">
          Wednesday, 26 November
        </p>
      </header>

      <div className="mt-5 flex flex-col gap-3">
        <Button
          type="button"
          className="min-h-[72px] w-full justify-start gap-3 rounded-2xl bg-teal-700 px-5 text-base font-bold text-white"
        >
          <Mic className="h-8 w-8" />
          <span className="flex flex-col items-start leading-tight">
            <b>Ask about my medicine</b>
            <small className="ta text-teal-100" lang="ta">
              மருந்து பற்றி கேளுங்கள்
            </small>
          </span>
        </Button>
        <Button
          type="button"
          onClick={() => setDrawerOpen(true)}
          variant="outline"
          className="min-h-[72px] w-full justify-start gap-3 rounded-2xl border-2 border-teal-700 bg-white px-5 text-base font-bold text-slate-900"
        >
          <Stethoscope className="h-8 w-8 text-teal-700" />
          <span className="flex flex-col items-start leading-tight">
            <b>Daily Health Check-in</b>
            <small className="ta text-slate-700" lang="ta">
              தினசரி உடல்நலக் கண்காணிப்பு
            </small>
          </span>
        </Button>
      </div>

      <div
        className={cn(
          "fixed inset-x-0 top-0 z-50 border-b-[6px] border-red-900 bg-red-600 text-white transition-transform duration-300",
          drawerOpen ? "translate-y-0" : "-translate-y-full"
        )}
      >
        <div className="mx-auto flex max-w-md flex-col gap-3.5 px-4 pb-5 pt-4">
          <div className="flex items-start gap-3.5">
            <div className="grid h-14 w-14 place-items-center rounded-xl border-2 border-red-900 bg-red-700">
              <TriangleAlert className="h-[34px] w-[34px]" />
            </div>
            <div>
              <p className="text-[1.25rem] font-extrabold leading-tight">
                Pause this medicine. Call clinic.
              </p>
              <p className="ta mt-1.5 text-[1.08rem] font-bold" lang="ta">
                இந்த மருந்தை நிறுத்துங்கள். உடனே அழைக்கவும்.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <a
              href="tel:000"
              className="flex min-h-[72px] items-center justify-center gap-3 rounded-2xl border-2 border-red-900 bg-white px-5 text-base font-bold text-red-700"
            >
              <Phone className="h-8 w-8" /> <b>Call the clinic now</b>
            </a>
            <Button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="min-h-[64px] border-2 border-white bg-transparent text-white hover:bg-white/10"
            >
              Close warning
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
