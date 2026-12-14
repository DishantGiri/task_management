"use client";

import { getSharedAudioContext } from "@/lib/notifications/desktop-notify";

/**
 * Rich, studio-grade Web Audio call tones with INSTANT cutoff support.
 * Stopping incoming/outgoing tones immediately silences and terminates all
 * active oscillators so sounds never bleed after Join, Decline, or Leave.
 */

interface ActiveVoiceGroup {
  bus: GainNode;
  oscs: OscillatorNode[];
  ctx: AudioContext;
}

let incomingTimer: ReturnType<typeof setInterval> | null = null;
let incomingAutoStopTimer: ReturnType<typeof setTimeout> | null = null;
let incomingGen = 0;
let activeIncomingGroup: ActiveVoiceGroup | null = null;

let outgoingTimer: ReturnType<typeof setInterval> | null = null;
let outgoingAutoStopTimer: ReturnType<typeof setTimeout> | null = null;
let outgoingGen = 0;
let activeOutgoingGroup: ActiveVoiceGroup | null = null;

function killVoiceGroup(group: ActiveVoiceGroup | null) {
  if (!group) return;
  const { bus, oscs, ctx } = group;
  try {
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
    bus.gain.linearRampToValueAtTime(0.0001, now + 0.018);
  } catch {
    // ignore
  }
  for (const osc of oscs) {
    try {
      osc.stop(ctx.currentTime + 0.02);
    } catch {
      // already stopped
    }
  }
  setTimeout(() => {
    try {
      bus.disconnect();
    } catch {
      // ignore
    }
  }, 35);
}

function createMasterBus(ctx: AudioContext, masterGain = 0.85): GainNode {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-14, ctx.currentTime);
  compressor.knee.setValueAtTime(18, ctx.currentTime);
  compressor.ratio.setValueAtTime(4, ctx.currentTime);
  compressor.attack.setValueAtTime(0.005, ctx.currentTime);
  compressor.release.setValueAtTime(0.15, ctx.currentTime);

  const out = ctx.createGain();
  out.gain.setValueAtTime(masterGain, ctx.currentTime);
  out.connect(compressor).connect(ctx.destination);
  return out;
}

/** Plays a lush chorused electric-piano / glass-bell note and tracks oscillators for instant stop. */
function playRichBellNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  volume: number,
  trackOscs?: OscillatorNode[]
) {
  const oscA = ctx.createOscillator();
  oscA.type = "sine";
  oscA.frequency.setValueAtTime(freq, startTime);
  oscA.detune.setValueAtTime(-4, startTime);

  const oscB = ctx.createOscillator();
  oscB.type = "triangle";
  oscB.frequency.setValueAtTime(freq, startTime);
  oscB.detune.setValueAtTime(4, startTime);

  const harmonic = ctx.createOscillator();
  harmonic.type = "sine";
  harmonic.frequency.setValueAtTime(freq * 2, startTime);

  const sparkle = ctx.createOscillator();
  sparkle.type = "sine";
  sparkle.frequency.setValueAtTime(freq * 3, startTime);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.setValueAtTime(1.2, startTime);
  filter.frequency.setValueAtTime(4200, startTime);
  filter.frequency.exponentialRampToValueAtTime(1350, startTime + duration);

  const envMain = ctx.createGain();
  envMain.gain.setValueAtTime(0.0001, startTime);
  envMain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
  envMain.gain.exponentialRampToValueAtTime(
    volume * 0.42,
    startTime + duration * 0.35
  );
  envMain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  const envTri = ctx.createGain();
  envTri.gain.setValueAtTime(0.0001, startTime);
  envTri.gain.linearRampToValueAtTime(volume * 0.38, startTime + 0.015);
  envTri.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.85);

  const envHarm = ctx.createGain();
  envHarm.gain.setValueAtTime(0.0001, startTime);
  envHarm.gain.linearRampToValueAtTime(volume * 0.28, startTime + 0.01);
  envHarm.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.55);

  const envSparkle = ctx.createGain();
  envSparkle.gain.setValueAtTime(0.0001, startTime);
  envSparkle.gain.linearRampToValueAtTime(volume * 0.09, startTime + 0.008);
  envSparkle.gain.exponentialRampToValueAtTime(
    0.0001,
    startTime + Math.min(0.18, duration * 0.35)
  );

  oscA.connect(envMain).connect(filter);
  oscB.connect(envTri).connect(filter);
  harmonic.connect(envHarm).connect(filter);
  sparkle.connect(envSparkle).connect(filter);
  filter.connect(dest);

  const stopAt = startTime + duration + 0.04;
  oscA.start(startTime);
  oscB.start(startTime);
  harmonic.start(startTime);
  sparkle.start(startTime);

  oscA.stop(stopAt);
  oscB.stop(stopAt);
  harmonic.stop(stopAt);
  sparkle.stop(stopAt);

  if (trackOscs) {
    trackOscs.push(oscA, oscB, harmonic, sparkle);
  }
}

async function playIncomingRingPhrase(gen: number) {
  const ctx = await getSharedAudioContext();
  if (!ctx || gen !== incomingGen) return;

  // Cleanly cut any previous phrase before starting next
  killVoiceGroup(activeIncomingGroup);

  const bus = createMasterBus(ctx, 0.92);
  const oscs: OscillatorNode[] = [];
  activeIncomingGroup = { bus, oscs, ctx };

  const t = ctx.currentTime + 0.015;
  playRichBellNote(ctx, bus, 349.23, t, 0.8, 0.26, oscs); // F4
  playRichBellNote(ctx, bus, 523.25, t, 0.75, 0.24, oscs); // C5
  playRichBellNote(ctx, bus, 880.0, t, 0.42, 0.42, oscs); // A5
  playRichBellNote(ctx, bus, 1046.5, t + 0.14, 0.45, 0.46, oscs); // C6
  playRichBellNote(ctx, bus, 1318.51, t + 0.28, 0.6, 0.42, oscs); // E6

  const t2 = t + 0.75;
  playRichBellNote(ctx, bus, 392.0, t2, 0.8, 0.24, oscs); // G4
  playRichBellNote(ctx, bus, 783.99, t2, 0.4, 0.38, oscs); // G5
  playRichBellNote(ctx, bus, 1046.5, t2 + 0.13, 0.42, 0.44, oscs); // C6
  playRichBellNote(ctx, bus, 1174.66, t2 + 0.26, 0.45, 0.44, oscs); // D6
  playRichBellNote(ctx, bus, 1046.5, t2 + 0.4, 0.65, 0.4, oscs); // C6
}

/** Starts a clear looping incoming ringtone (stops immediately on Join/Decline/Cancel). */
export function startIncomingCallRingtone(): void {
  if (typeof window === "undefined") return;
  stopIncomingCallRingtone();
  const gen = ++incomingGen;
  void playIncomingRingPhrase(gen);
  incomingTimer = setInterval(() => {
    void playIncomingRingPhrase(gen);
  }, 2450);
  incomingAutoStopTimer = setTimeout(() => {
    stopIncomingCallRingtone();
  }, 30_000);
}

export function stopIncomingCallRingtone(): void {
  incomingGen += 1;
  if (incomingTimer) {
    clearInterval(incomingTimer);
    incomingTimer = null;
  }
  if (incomingAutoStopTimer) {
    clearTimeout(incomingAutoStopTimer);
    incomingAutoStopTimer = null;
  }
  killVoiceGroup(activeIncomingGroup);
  activeIncomingGroup = null;
}

async function playOutgoingPulse(gen: number) {
  const ctx = await getSharedAudioContext();
  if (!ctx || gen !== outgoingGen) return;

  killVoiceGroup(activeOutgoingGroup);

  const bus = createMasterBus(ctx, 0.75);
  const oscs: OscillatorNode[] = [];
  activeOutgoingGroup = { bus, oscs, ctx };

  const t = ctx.currentTime + 0.015;
  playRichBellNote(ctx, bus, 440.0, t, 0.42, 0.3, oscs); // A4
  playRichBellNote(ctx, bus, 554.37, t + 0.04, 0.42, 0.26, oscs); // C#5
  playRichBellNote(ctx, bus, 440.0, t + 0.46, 0.52, 0.28, oscs); // A4
  playRichBellNote(ctx, bus, 659.25, t + 0.5, 0.54, 0.28, oscs); // E5
}

export function startOutgoingCallTone(): void {
  if (typeof window === "undefined") return;
  stopOutgoingCallTone();
  const gen = ++outgoingGen;
  void playOutgoingPulse(gen);
  outgoingTimer = setInterval(() => {
    void playOutgoingPulse(gen);
  }, 2650);
  outgoingAutoStopTimer = setTimeout(() => {
    stopOutgoingCallTone();
  }, 45_000);
}

export function stopOutgoingCallTone(): void {
  outgoingGen += 1;
  if (outgoingTimer) {
    clearInterval(outgoingTimer);
    outgoingTimer = null;
  }
  if (outgoingAutoStopTimer) {
    clearTimeout(outgoingAutoStopTimer);
    outgoingAutoStopTimer = null;
  }
  killVoiceGroup(activeOutgoingGroup);
  activeOutgoingGroup = null;
}

export function stopAllCallTones(): void {
  stopIncomingCallRingtone();
  stopOutgoingCallTone();
}

/** Crisp ascending chord chime when joining a call or when a teammate enters. */
export async function playCallJoinedChime(): Promise<void> {
  if (typeof window === "undefined") return;
  stopAllCallTones();
  const ctx = await getSharedAudioContext();
  if (!ctx) return;
  const bus = createMasterBus(ctx, 0.88);
  const t = ctx.currentTime + 0.01;

  playRichBellNote(ctx, bus, 523.25, t, 0.34, 0.36); // C5
  playRichBellNote(ctx, bus, 659.25, t + 0.065, 0.38, 0.38); // E5
  playRichBellNote(ctx, bus, 783.99, t + 0.13, 0.44, 0.42); // G5
  playRichBellNote(ctx, bus, 1046.5, t + 0.2, 0.54, 0.38); // C6
}

/** Short, decisive descending chime when leaving or ending a call (cuts all rings immediately). */
export async function playCallEndedChime(): Promise<void> {
  if (typeof window === "undefined") return;
  stopAllCallTones();
  const ctx = await getSharedAudioContext();
  if (!ctx) return;
  const bus = createMasterBus(ctx, 0.88);
  const t = ctx.currentTime + 0.01;

  playRichBellNote(ctx, bus, 783.99, t, 0.22, 0.38); // G5
  playRichBellNote(ctx, bus, 523.25, t + 0.09, 0.32, 0.38); // C5
}

/** Gentle, crisp single bell ping when someone raises their hand. */
export async function playHandRaisedChime(): Promise<void> {
  if (typeof window === "undefined") return;
  const ctx = await getSharedAudioContext();
  if (!ctx) return;
  const bus = createMasterBus(ctx, 0.72);
  const t = ctx.currentTime + 0.01;
  playRichBellNote(ctx, bus, 1046.5, t, 0.38, 0.32); // C6
}
