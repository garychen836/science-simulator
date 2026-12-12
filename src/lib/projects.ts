import { type BuildSpec } from "./kit";
import { BEGINNER_CAR } from "./assembly";

/** One family per project; drive and fill variations stay inside the workbench. */
export const PROJECTS: {
  id: string;
  grades: string;
  concept: string;
  nextTest: string;
  spec: BuildSpec;
}[] = [
  {
    id: "cart",
    grades: "9–12 and college",
    concept: "Energy · thrust · force and mass",
    nextTest: "Build it, then change one drive setting or add a load.",
    spec: { ...BEGINNER_CAR, title: "Cart" },
  },
  {
    id: "rocket",
    grades: "6–12 with guidance",
    concept: "Pressure · gravity · changing mass",
    nextTest: "Explore water and air launches in the same project.",
    spec: {
      title: "Rocket",
      summary:
        "Build a virtual bottle rocket with a nozzle, fins and nose cone. Change water fill or air pressure and compare peak heights.",
      objective: "Explain how escaping water and air create thrust, then investigate one change.",
      question: "How does water fill affect the highest point of a vertical launch?",
      parts: ["bottle", "nozzle", "fins", "nose"],
      drive: 4,
      pressure: 250,
      water: 35,
    },
  },
];
