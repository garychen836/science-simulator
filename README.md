<p align="left">
  <img src="public/favicon.svg" width="56" alt="Science Simulator logo" />
</p>

# Science Simulator

A teacher-led K–12 STEM workshop inspired by MIT’s *How to Make (Almost) Anything* — **design it, test it, make it real**.

**Live app (Lovable):** https://hackathon-idea-oracle.lovable.app

---

## Vision & Teacher → Student Workflow

1. **Plan & Constrain (Teacher):** Describe a build, grade level, and learning objective. Review and edit the component graph, connections, allowed student variable limits (`Teacher limits`), and safety-checked materials before sharing a student link.
2. **Explore, Assemble & Predict (Student):** Inspect how parts connect (with optional step-by-step suggested build order), make a prediction, adjust allowed variables within teacher guardrails, and compare runs side by side.
3. **Prepare for a Real Build:** Review physical part dimensions, connection guides, and teacher-approved materials before a supervised hands-on build.

---

## Supported Models & Epistemic Honesty

Science Simulator separates validated, pure teaching models from conceptual AI drafts:

- **Wind Turbine** (`src/lib/turbine.ts`): Illustrative rotor speed and wind → rotor → electrical power chain with explicit assumptions and cut-in limits.
- **Model Airplane** (`src/lib/flight.ts`): Thrust, lift, drag, and weight flight model.
- **Cart** (`src/lib/physics.ts`): Motion, force, mass, and fair-test comparison on a 10 m track.
- **Water Rocket** (`src/lib/rocket.ts`): Vertical flight model varying air pressure and water fill.
- **LED Lamp** (`src/lib/activities.ts`): Complete circuit, LED type, and resistor current/brightness model.
- **Reactor Studio (Bioreactor)** (`public/reactor-lab/`): Integrated bioreactor lessons and collection simulation using synthetic teaching data.

> **No fabricated physics:** Project ideas outside supported models open as honest `/project-draft` visual guides (`Unverified visual guide · no interactive simulation`). AI-generated part suggestions and physical material lists always require teacher review.

---

## Tech Stack

- **Frontend / SSR:** TanStack Start, React 19, TypeScript, Tailwind CSS
- **3D Visualization:** Three.js / React Three Fiber
- **Backend / Persistence:** Supabase, Lovable AI Gateway
- **Testing:** Vitest, Testing Library

---

## Local Development & Verification

```sh
npm i
npm run dev
```

Run verification checks:

```sh
npx tsc --noEmit
npm test
npm run build
```
