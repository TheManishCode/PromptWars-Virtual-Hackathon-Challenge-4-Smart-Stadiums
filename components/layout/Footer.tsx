"use client";

import { ContactForm } from "./ContactForm";

export function Footer() {
  return (
    <footer aria-label="Footer" className="relative z-10 border-t border-line">
      <div className="mx-auto max-w-[1800px] px-4 py-16 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <div>
            <span aria-hidden="true" className="display-ghost display block text-[15vw] leading-none md:text-[7.5rem]">
              Meridian 26
            </span>
          </div>
          <nav aria-label="Explore" className="flex flex-col gap-2 text-[14px]">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">Explore</span>
            <a className="text-muted no-underline hover:text-volt" href="#gates">Venue</a>
            <a className="text-muted no-underline hover:text-volt" href="#groups">Groups</a>
            <a className="text-muted no-underline hover:text-volt" href="#history">History</a>
            <a className="text-muted no-underline hover:text-volt" href="#news">News</a>
          </nav>
          <nav aria-label="Assist" className="flex flex-col gap-2 text-[14px]">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">Assist</span>
            <a className="text-muted no-underline hover:text-volt" href="#fan">Fan companion</a>
            <a className="text-muted no-underline hover:text-volt" href="#tickets">Tickets</a>
            <a className="text-muted no-underline hover:text-volt" href="#volunteers">Volunteer hub</a>
            <a className="text-muted no-underline hover:text-volt" href="#ops">Ops center</a>
          </nav>
          <nav aria-label="Legal" className="flex flex-col gap-2 text-[14px]">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">Legal</span>
            <a className="text-muted no-underline hover:text-volt" href="#main">Privacy policy</a>
            <a className="text-muted no-underline hover:text-volt" href="#main">Terms of service</a>
            <ContactForm />
          </nav>
        </div>

        <p className="mt-12 max-w-[72ch] border-t border-line-soft pt-6 text-[12.5px] leading-relaxed text-muted">
          All match, occupancy, incident, and transport data on this page is simulated for
          demonstration. A real deployment would apply the tournament&apos;s data protection policy
          to any personal or operational data it handles.
        </p>
      </div>
    </footer>
  );
}
