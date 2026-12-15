import { MonitorSmartphone, SunMoon, UserRoundCheck, Users } from "lucide-react";

const POINTS = [
  { icon: UserRoundCheck, title: "No sign-up", text: "Open a tool and start. No account needed." },
  { icon: MonitorSmartphone, title: "Any screen", text: "Made for phones, tablets, laptops and desktops." },
  { icon: SunMoon, title: "Light or dark", text: "Switch themes anytime from the top bar." },
  { icon: Users, title: "Play together", text: "Invite friends to live games with a room code." },
];

export function WhySection() {
  return (
    <section aria-label="Why All In Tools">
      <ul className="grid gap-3 min-[520px]:grid-cols-2 xl:grid-cols-4">
        {POINTS.map((p) => (
          <li key={p.title} className="flex gap-3 rounded-2xl border border-sidebar-border bg-sidebar p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <p.icon className="size-5" strokeWidth={1.75} aria-hidden />
            </span>
            <div className="min-w-0">
              <h3 className="font-semibold text-sidebar-fg-strong">{p.title}</h3>
              <p className="mt-0.5 text-sm text-sidebar-fg">{p.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
