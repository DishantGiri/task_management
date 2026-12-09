"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { BrandLogo } from "@/components/shared/brand-logo";
import { ThemeToggle } from "@/components/shared/theme-provider";
import { ArrowRight, Menu, X } from "@/components/icons";
import { LOGIN_HREF } from "./shared";

const LINKS = [
  { href: "#views", label: "Projects" },
  { href: "#chat", label: "Chat" },
  { href: "#corner", label: "Your corner" },
  { href: "#momentum", label: "Momentum" },
  { href: "#access", label: "Access" },
];

export function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 220, damping: 40, mass: 0.3 });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <header
        className="tg-nav fixed inset-x-0 top-0 z-50"
        data-scrolled={scrolled || open ? "true" : "false"}
      >
        <nav
          aria-label="Primary"
          className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 px-5 md:px-8"
        >
          <Link href="/" aria-label="Taskquay home" className="tg-link rounded-lg">
            <BrandLogo size="sm" />
          </Link>
  
          <ul className="hidden items-center gap-7 lg:flex">
            {LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="tg-link">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
  
          <div className="flex items-center gap-3">
            <div className="hidden sm:block">
              <ThemeToggle />
            </div>
            <Link href={LOGIN_HREF} className="tg-btn tg-btn-primary !hidden !h-10 !px-4 sm:!inline-flex">
              Sign in
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              className="tg-btn tg-btn-ghost !h-10 !w-10 justify-center !p-0 lg:!hidden"
              aria-expanded={open}
              aria-controls="tg-mobile-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </nav>
  
        <motion.div
          aria-hidden="true"
          className="absolute bottom-[-1px] left-0 h-px w-full origin-left"
          style={{ scaleX: progress, background: "var(--l-copper)" }}
        />
      </header>

      {/* Outside <header>: its backdrop-filter would otherwise trap this fixed panel. */}
      {open ? (
        <div
          id="tg-mobile-menu"
          className="fixed inset-x-0 bottom-0 top-16 z-40 flex flex-col gap-1 px-5 pb-8 pt-4 lg:hidden"
          style={{ background: "var(--l-bg)" }}
        >
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="tg-link flex items-center justify-between border-b py-4 !text-xl"
              style={{ borderColor: "var(--l-line)" }}
            >
              {l.label}
              <ArrowRight className="h-5 w-5 opacity-60" />
            </a>
          ))}
          <div className="mt-6 flex items-center justify-between">
            <ThemeToggle />
            <Link href={LOGIN_HREF} className="tg-btn tg-btn-primary">
              Sign in
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      ) : null}
    </>
  );
}
