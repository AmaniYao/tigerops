import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, BadgeDollarSign, ClipboardList, LineChart, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/app/brand";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TSOMS — Tiger Sports Commercial Management System" },
      {
        name: "description",
        content:
          "Record sales, track customer debts, payments, stock and expenses for every Tiger Sports department.",
      },
      { property: "og:title", content: "TSOMS — Tiger Sports Commercial Management System" },
      {
        property: "og:description",
        content: "Sales, debts, payments, stock and expenses for every Tiger Sports department.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  {
    icon: ClipboardList,
    title: "Every department",
    text: "Food, beverages, coffee, pool, padel and multipurpose sales in one place.",
  },
  {
    icon: BadgeDollarSign,
    title: "Debts that add up",
    text: "Payments settle the oldest debt first, with aging and reminders.",
  },
  {
    icon: LineChart,
    title: "Live reports",
    text: "Dashboard, monthly report, executive summary and reconciliation.",
  },
  {
    icon: ShieldCheck,
    title: "Right access",
    text: "Staff, finance and admin each see only what they should.",
  },
];

function Index() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, []);

  return (
    <div className="min-h-screen bg-ink text-ink-foreground">
      <div className="h-2 tiger-stripe" />
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <BrandMark />
        <Button
          asChild
          variant="outline"
          className="border-sidebar-border bg-transparent text-ink-foreground hover:bg-sidebar-accent hover:text-ink-foreground"
        >
          <Link to={signedIn ? "/dashboard" : "/auth"}>{signedIn ? "Open TSOMS" : "Sign in"}</Link>
        </Button>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-20 pt-10 md:pt-20">
        <p className="mb-5 text-xs font-semibold uppercase tracking-[0.25em] text-primary">
          Tiger Sports Club · Commercial office
        </p>
        <h1 className="max-w-4xl font-display text-5xl font-extrabold leading-[0.95] md:text-7xl">
          The whole club's money,
          <span className="text-primary"> on one ledger.</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg text-ink-foreground/70">
          TSOMS replaces the workbook: record a sale at the counter, collect a payment, and see the
          debtor ledger and reports update straight away.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Button asChild size="lg" className="h-12 px-6 text-base">
            <Link to={signedIn ? "/dashboard" : "/auth"}>
              {signedIn ? "Go to my workspace" : "Sign in to TSOMS"} <ArrowRight />
            </Link>
          </Button>
        </div>
        <div className="mt-20 grid gap-px overflow-hidden rounded-xl border border-sidebar-border bg-sidebar-border sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="bg-ink p-6">
              <f.icon className="mb-4 h-6 w-6 text-primary" />
              <h3 className="font-display text-lg font-bold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-ink-foreground/65">{f.text}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
