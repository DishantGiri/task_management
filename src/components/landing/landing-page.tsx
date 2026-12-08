"use client";

import { MotionConfig } from "framer-motion";
import { LandingNav } from "./landing-nav";
import { Hero } from "./hero";
import "./landing.css";

import { ViewsMorph } from "./views-morph";
import { ChatStrip } from "./chat-strip";
import { Corner } from "./corner";
import { Momentum } from "./momentum";
import { Access, Finale } from "./access";

export function LandingPage() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="tg-landing">
        <a
          href="#main"
          className="tg-btn tg-btn-primary fixed left-4 top-3 z-[60] -translate-y-24 focus:translate-y-0"
        >
          Skip to content
        </a>
        <LandingNav />
        <main id="main">
          <Hero />
          <ViewsMorph />
          <ChatStrip />
          <Corner />
          <Momentum />
          <Access />
          <Finale />
        </main>
      </div>
    </MotionConfig>
  );
}
