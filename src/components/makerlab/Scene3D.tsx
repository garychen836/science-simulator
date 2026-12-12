// Browser-only: load through React.lazy behind <ClientOnly>.
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import * as THREE from "three";
import {
  AXLE_GEAR_TEETH,
  GEAR_RATIO,
  MOTOR_GEAR_TEETH,
  TRACK_M,
  deadlinePaceAt,
  finishTimeOf,
  massOf,
  positionAt,
  type Design,
} from "@/lib/physics";
import {
  PARTS,
  isRocket,
  rocketSettings,
  kitFinishTime,
  kitMass,
  kitPositionAt,
  kitThrust,
  type KitDesign,
  type PartId,
} from "@/lib/kit";

import { lampResult, LED_TYPES, type ActivitySettings } from "@/lib/activities";
import { KIT_POINTS } from "@/lib/assembly";
import {
  benchLayout,
  bestSnap,
  checkProject,
  clusterOf,
  halfSize,
  layoutOf,
  portAt,
  rotorOf,
  type GraphComponent,
  type GraphProject,
  type Snap,
  type Spots,
} from "@/lib/graph";
import { flightAt, type Flight } from "@/lib/rocket";

// three.js materials cannot read CSS tokens; these mirror src/styles.css.
const C = {
  paper: "#f6f1e4",
  gridLine: "#c9cfe6",
  ply: "#dcbb8a",
  tire: "#262a3a",
  hub: "#efe9db",
  battery: "#f0a23a",
  cap: "#2b2f45",
  motor: "#9aa3b5",
  wire: "#d9482b",
  gear: "#3f8f7a",
  pinion: "#d9482b",
  parcel: "#c59a63",
  tape: "#f1e4c6",
  track: "#ebe5d6",
  ink: "#2f3fa8",
  a: "#2f3fa8",
  b: "#e0762a",
  late: "#c8372d",
} as const;

const R = 0.17; // wheel radius
const TOP = R + 0.09; // top of the chassis plate
const FRONT = 0.55; // nose of the car from its centre
const BIG = 1.6; // cars are drawn larger than life on the track so they stay readable

type V3 = [number, number, number];

function Part({ to, still, children }: { to: V3; still: boolean; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    target.set(to[0], to[1], to[2]);
    if (still) g.position.copy(target);
    else g.position.lerp(target, 1 - Math.exp(-9 * Math.min(dt, 0.05)));
  });
  return <group ref={ref}>{children}</group>;
}

/** Text label drawn to a texture, so labels live inside the scene. */
function Tag({
  at,
  text,
  tone,
  size = 0.05,
}: {
  at: V3;
  text: string;
  tone?: string;
  size?: number;
}) {
  const { texture, ratio } = useMemo(() => {
    const font = "600 30px ui-monospace, SFMono-Regular, Menlo, monospace";
    const c = document.createElement("canvas");
    const g = c.getContext("2d");
    const h = 56;
    let w = 120;
    if (g) {
      g.font = font;
      w = Math.ceil(g.measureText(text).width) + 36;
      c.width = w;
      c.height = h;
      g.font = font;
      g.fillStyle = "#fffdf6";
      g.strokeStyle = tone ?? "#cfc6b0";
      g.lineWidth = tone ? 4 : 2;
      g.beginPath();
      g.roundRect(3, 3, w - 6, h - 6, 12);
      g.fill();
      g.stroke();
      g.fillStyle = "#1f2a52";
      g.textBaseline = "middle";
      g.fillText(text, 18, h / 2 + 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return { texture: t, ratio: w / h };
  }, [text, tone]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={at} scale={[size * ratio, size, 1]} renderOrder={10}>
      <spriteMaterial map={texture} sizeAttenuation={false} depthTest={false} transparent />
    </sprite>
  );
}

function Wheel({ x, z, spin }: { x: number; z: number; spin: RefObject<THREE.Group[]> }) {
  return (
    <group
      position={[x, R, z]}
      ref={(g) => {
        if (g && !spin.current.includes(g)) spin.current.push(g);
      }}
    >
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[R, R, 0.09, 28]} />
        <meshStandardMaterial color={C.tire} roughness={0.9} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[R * 0.55, R * 0.55, 0.1, 20]} />
        <meshStandardMaterial color={C.hub} roughness={0.5} />
      </mesh>
      <mesh>
        <boxGeometry args={[R * 1.05, 0.035, 0.105]} />
        <meshStandardMaterial color={C.cap} />
      </mesh>
    </group>
  );
}

/** Toothed gear on a z axis. ratio is its turn rate relative to the wheels. */
function Gear({
  at,
  r,
  teeth,
  ratio,
  color,
  spin,
}: {
  at: V3;
  r: number;
  teeth: number;
  ratio: number;
  color: string;
  spin: RefObject<THREE.Group[]>;
}) {
  return (
    <group
      position={at}
      ref={(g) => {
        if (!g) return;
        g.userData["ratio"] = ratio;
        if (!spin.current.includes(g)) spin.current.push(g);
      }}
    >
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[r - 0.012, r - 0.012, 0.035, 28]} />
        <meshStandardMaterial color={color} metalness={0.35} roughness={0.45} />
      </mesh>
      {Array.from({ length: teeth }, (_, i) => {
        const a = (i / teeth) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * r, Math.sin(a) * r, 0]} rotation={[0, 0, a]}>
            <boxGeometry args={[0.03, 0.017, 0.035]} />
            <meshStandardMaterial color={color} metalness={0.35} roughness={0.45} />
          </mesh>
        );
      })}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.028, 0.028, 0.045, 12]} />
        <meshStandardMaterial color={C.cap} />
      </mesh>
    </group>
  );
}

type CarProps = {
  built: number;
  loaded: boolean;
  explode: boolean;
  labels: boolean;
  still: boolean;
  accent: string;
  spin: RefObject<THREE.Group[]>;
};

function Car({ built, loaded, explode, labels, still, accent, spin }: CarProps) {
  const wheelsOff = explode || built < 1;
  const driveOff = explode || built < 3;
  const split = built < 2 && !explode ? 0.22 : 0;
  const gearOff = explode || built < 4;
  return (
    <group>
      {/* chassis */}
      <mesh position={[0, R + 0.06, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.1, 0.06, 0.5]} />
        <meshStandardMaterial color={C.ply} roughness={0.75} />
      </mesh>
      <mesh position={[0.5, R + 0.06, 0]}>
        <boxGeometry args={[0.11, 0.065, 0.505]} />
        <meshStandardMaterial color={accent} roughness={0.5} />
      </mesh>
      {/* screws and axle bearings */}
      {[0.5, -0.5].flatMap((x) =>
        [0.2, -0.2].map((z) => (
          <mesh key={`${x}${z}`} position={[x, R + 0.093, z]}>
            <cylinderGeometry args={[0.016, 0.016, 0.01, 10]} />
            <meshStandardMaterial color={C.motor} metalness={0.7} roughness={0.3} />
          </mesh>
        )),
      )}
      {[0.36, -0.36].flatMap((x) =>
        [0.13, -0.13].map((z) => (
          <mesh key={`${x}${z}`} position={[x, R + 0.005, z]}>
            <boxGeometry args={[0.075, 0.07, 0.04]} />
            <meshStandardMaterial color={C.cap} roughness={0.6} />
          </mesh>
        )),
      )}
      {/* slot the axle gear passes through */}
      <mesh position={[-0.36, R + 0.06, 0.2]}>
        <boxGeometry args={[0.31, 0.064, 0.055]} />
        <meshStandardMaterial color={C.cap} />
      </mesh>
      {labels && <Tag at={[0.15, R - 0.12, 0.42]} text="Chassis" />}

      {/* transmission: the big gear on the rear axle that the motor's small gear turns */}
      <Part to={gearOff ? [-0.42, 0.12, 0.55] : [0, 0, 0]} still={still}>
        <Gear
          at={[-0.36, R, 0.2]}
          r={0.13}
          teeth={AXLE_GEAR_TEETH}
          ratio={1}
          color={C.gear}
          spin={spin}
        />
        {labels && <Tag at={[-0.36, R - 0.22, 0.2]} text="Gears" />}
      </Part>

      {/* wheels and axles */}
      {[1, -1].map((side) => (
        <Part key={side} to={wheelsOff ? [0, 0, side * 0.42] : [0, 0, 0]} still={still}>
          <Wheel x={0.36} z={side * 0.31} spin={spin} />
          <Wheel x={-0.36} z={side * 0.31} spin={spin} />
          {labels && side === 1 && <Tag at={[0.36, R - 0.28, 0.4]} text="Wheels" />}
        </Part>
      ))}
      {[0.36, -0.36].map((x) => (
        <mesh key={x} position={[x, R, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 0.6, 10]} />
          <meshStandardMaterial color={C.motor} metalness={0.6} roughness={0.35} />
        </mesh>
      ))}

      {/* battery */}
      <Part to={driveOff ? [split, 0.5, 0] : [0, 0, 0]} still={still}>
        <mesh position={[-0.08, TOP + 0.08, 0]} castShadow>
          <boxGeometry args={[0.32, 0.16, 0.24]} />
          <meshStandardMaterial color={C.battery} roughness={0.45} />
        </mesh>
        <mesh position={[0.06, TOP + 0.08, 0]}>
          <boxGeometry args={[0.05, 0.165, 0.245]} />
          <meshStandardMaterial color={C.cap} />
        </mesh>
        {(
          [
            [0.045, C.wire],
            [-0.045, C.cap],
          ] as const
        ).map(([z, color]) => (
          <mesh key={z} position={[-0.2, TOP + 0.12, z]}>
            <boxGeometry args={[0.05, 0.03, 0.03]} />
            <meshStandardMaterial color={color} />
          </mesh>
        ))}
        {labels && <Tag at={[0.0, TOP + 0.34, -0.1]} text="Battery" />}
      </Part>

      {/* motor, with the wire once it is connected */}
      <Part to={driveOff ? [-split, 0.5, 0] : [0, 0, 0]} still={still}>
        <mesh position={[-0.4, TOP + 0.085, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.085, 0.085, 0.26, 24]} />
          <meshStandardMaterial color={C.motor} metalness={0.55} roughness={0.35} />
        </mesh>
        <mesh position={[-0.4, TOP + 0.085, 0.17]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 0.1, 12]} />
          <meshStandardMaterial color={C.cap} />
        </mesh>
        <Gear
          at={[-0.4, TOP + 0.085, 0.2]}
          r={0.05}
          teeth={MOTOR_GEAR_TEETH}
          ratio={-GEAR_RATIO}
          color={C.pinion}
          spin={spin}
        />
        {/* mount: cradle and two clamp bands holding the motor to the chassis */}
        <mesh position={[-0.4, TOP + 0.012, 0]}>
          <boxGeometry args={[0.2, 0.024, 0.22]} />
          <meshStandardMaterial color={C.cap} roughness={0.6} />
        </mesh>
        {[0.07, -0.07].map((z) => (
          <mesh key={z} position={[-0.4, TOP + 0.085, z]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.09, 0.09, 0.025, 24]} />
            <meshStandardMaterial color={C.cap} roughness={0.6} />
          </mesh>
        ))}
        {built >= 2 &&
          (
            [
              [0.045, C.wire],
              [-0.045, C.cap],
            ] as const
          ).map(([z, color]) => (
            <mesh key={z} position={[-0.28, TOP + 0.12, z]}>
              <boxGeometry args={[0.13, 0.018, 0.018]} />
              <meshStandardMaterial color={color} />
            </mesh>
          ))}
        {labels && <Tag at={[-0.62, TOP + 0.32, -0.1]} text="Motor" />}
      </Part>

      {/* parcel */}
      {loaded && (
        <Part to={explode ? [0, 0.75, 0] : [0, 0, 0]} still={still}>
          <mesh position={[0.28, TOP + 0.15, 0]} castShadow>
            <boxGeometry args={[0.38, 0.3, 0.36]} />
            <meshStandardMaterial color={C.parcel} roughness={0.9} />
          </mesh>
          <mesh position={[0.28, TOP + 0.302, 0]}>
            <boxGeometry args={[0.385, 0.004, 0.08]} />
            <meshStandardMaterial color={C.tape} />
          </mesh>
          {labels && <Tag at={[0.28, TOP + 0.5, 0]} text="Parcel · 2 kg" />}
        </Part>
      )}
    </group>
  );
}

/** Parametric kit geometry: attachments share the bottle's physical connection points. */
function RocketModel({
  build,
  explode,
  labels,
  still,
  flight,
  clock,
}: {
  build: KitDesign;
  explode: boolean;
  labels: boolean;
  still: boolean;
  flight?: Flight;
  clock?: RefObject<number>;
}) {
  const fill = rocketSettings(build).water / 100;
  const waterMesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!waterMesh.current || !flight || !clock) return;
    const level = flightAt(flight, clock.current).waterKg / 2;
    waterMesh.current.visible = level > 0.001;
    waterMesh.current.scale.y = level;
    waterMesh.current.position.y = 0.55 + level * 0.53;
  });
  const off = (v: V3): V3 => (explode ? v : [0, 0, 0]);
  return (
    <group>
      <Part to={off([0, 0.15, 0])} still={still}>
        <mesh position={[0, 1.08, 0]} castShadow>
          <cylinderGeometry args={[0.29, 0.29, 1.12, 48]} />
          <meshPhysicalMaterial
            color="#c8e4e5"
            transparent
            opacity={0.3}
            roughness={0.12}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[0, 0.4, 0]}>
          <cylinderGeometry args={[0.29, 0.09, 0.25, 32]} />
          <meshPhysicalMaterial
            color="#b8d5d8"
            transparent
            opacity={0.5}
            roughness={0.2}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[0, 1.67, 0]}>
          <sphereGeometry args={[0.29, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial color="#b8d5d8" transparent opacity={0.45} depthWrite={false} />
        </mesh>
        {(fill > 0.001 || flight) && (
          <mesh ref={waterMesh} position={[0, 0.55 + fill * 0.53, 0]} scale={[1, fill, 1]}>
            <cylinderGeometry args={[0.27, 0.27, 1.06, 32]} />
            <meshStandardMaterial color="#4aabc5" transparent opacity={0.82} roughness={0.2} />
          </mesh>
        )}
        {[0.63, 0.84, 1.05, 1.26, 1.47].map((y) => (
          <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.295, 0.008, 6, 40]} />
            <meshStandardMaterial color="#a2bdc1" />
          </mesh>
        ))}
        <mesh position={[0, 0.28, 0]}>
          <cylinderGeometry args={[0.095, 0.095, 0.12, 24]} />
          <meshStandardMaterial color={C.cap} metalness={0.4} />
        </mesh>
        {labels && (
          <>
            <Tag at={[-0.55, 1.4, 0]} text="Air chamber" />
            <Tag at={[0.55, 0.75, 0]} text={`${Math.round(fill * 100)}% water`} />
          </>
        )}
      </Part>
      {build.parts.includes("nozzle") && (
        <Part to={off([0, -0.15, 0])} still={still}>
          <mesh position={[0, 0.17, 0]}>
            <cylinderGeometry args={[0.095, 0.055, 0.12, 24]} />
            <meshStandardMaterial color={C.motor} metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.11, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.045, 0.012, 8, 24]} />
            <meshStandardMaterial color={C.cap} />
          </mesh>
          {labels && <Tag at={[0.5, 0.15, 0]} text="Nozzle + seal" />}
        </Part>
      )}
      {build.parts.includes("fins") &&
        [0, 1, 2, 3].map((i) => (
          <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
            <Part to={off([0.35, 0, 0])} still={still}>
              <mesh position={[0.38, 0.6, 0]} castShadow>
                <boxGeometry args={[0.3, 0.5, 0.025]} />
                <meshStandardMaterial color={C.a} roughness={0.6} />
              </mesh>
              <mesh position={[0.275, 0.6, 0]}>
                <boxGeometry args={[0.055, 0.52, 0.055]} />
                <meshStandardMaterial color={C.gear} />
              </mesh>
              {[0.44, 0.74].map((y) => (
                <mesh key={y} position={[0.31, y, 0.035]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.015, 0.015, 0.025, 8]} />
                  <meshStandardMaterial color={C.motor} metalness={0.7} />
                </mesh>
              ))}
            </Part>
          </group>
        ))}
      {build.parts.includes("nose") && (
        <Part to={off([0, 0.65, 0])} still={still}>
          <mesh position={[0, 1.98, 0]} castShadow>
            <coneGeometry args={[0.3, 0.65, 40]} />
            <meshStandardMaterial color={C.b} roughness={0.45} />
          </mesh>
          <mesh position={[0, 1.67, 0]}>
            <cylinderGeometry args={[0.3, 0.3, 0.045, 32]} />
            <meshStandardMaterial color={C.cap} />
          </mesh>
          {labels && <Tag at={[0.5, 2.2, 0]} text="Nose cone" />}
        </Part>
      )}
      {build.parts.includes("payload") && (
        <Part to={off([0.65, 0.3, 0])} still={still}>
          <mesh position={[0, 1.78, 0]}>
            <sphereGeometry args={[0.09, 12, 12]} />
            <meshStandardMaterial color={C.gear} />
          </mesh>
          {labels && <Tag at={[-0.55, 1.95, 0]} text="50 g payload" />}
        </Part>
      )}
      {labels && build.parts.includes("fins") && (
        <Tag at={[-0.55, 0.5, 0]} text="Fins + brackets" />
      )}
    </group>
  );
}

function FlightRocket({
  build,
  flight,
  clock,
  index,
}: {
  build: KitDesign;
  flight: Flight;
  clock: RefObject<number>;
  index: number;
}) {
  const group = useRef<THREE.Group>(null);
  const jet = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const state = flightAt(flight, clock.current);
    if (group.current) group.current.position.y = state.height;
    if (jet.current) {
      jet.current.visible = state.thrust > 0.5;
      jet.current.scale.y = Math.min(3, state.thrust / 20);
    }
  });
  return (
    <group position={[index * 3 - 1.5, 0, 0]}>
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[0.85, 0.85, 0.08, 32]} />
        <meshStandardMaterial color={C.cap} />
      </mesh>
      <group ref={group} scale={1.8}>
        <RocketModel
          build={build}
          explode={false}
          labels={false}
          still
          flight={flight}
          clock={clock}
        />
        <mesh ref={jet} position={[0, -0.35, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.09, 0.7, 12]} />
          <meshStandardMaterial color="#70c7db" transparent opacity={0.65} />
        </mesh>
      </group>
    </group>
  );
}

type KitModelProps = {
  build: KitDesign;
  explode: boolean;
  labels: boolean;
  still: boolean;
  spin: RefObject<THREE.Group[]>;
  selected?: PartId | null;
  onSelect?: (id: PartId) => void;
  layout?: KitDesign;
  highlight?: PartId;
};

/** Every modular build is drawn from the same parts that determine its physics. */
function KitModel({
  build,
  explode,
  labels,
  still,
  spin,
  selected,
  onSelect,
  layout,
  highlight,
}: KitModelProps) {
  if (isRocket(build))
    return <RocketModel build={build} explode={explode} labels={labels} still={still} />;
  const has = (id: PartId) => build.parts.includes(id);
  const fan = (layout ?? build).parts.includes("propeller");
  const motorAt: V3 = fan ? [...KIT_POINTS.motor] : [-0.38, TOP + 0.09, 0.05];
  const label = (id: PartId) => labels && selected === id;
  const off = (v: V3): V3 => (explode ? v : [0, 0, 0]);
  return (
    <group>
      {highlight && !explode && (
        <mesh
          position={
            highlight === "motor" || highlight === "propeller"
              ? motorAt
              : highlight === "wheels"
                ? [0.36, R, 0.31]
                : highlight === "battery"
                  ? [-0.12, TOP + 0.1, -0.12]
                  : [0, TOP, 0]
          }
          rotation={[Math.PI / 2, 0, 0]}
        >
          <torusGeometry args={[0.18, 0.012, 6, 32]} />
          <meshBasicMaterial color={C.b} depthTest={false} />
        </mesh>
      )}
      {has("chassis") && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.("chassis");
          }}
        >
          <Part to={off([0, 0, 0])} still={still}>
            <mesh position={[0, R + 0.06, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.15, 0.08, 0.55]} />
              <meshStandardMaterial color={C.ply} roughness={0.75} />
            </mesh>
            <mesh position={[0.52, R + 0.06, 0]}>
              <boxGeometry args={[0.1, 0.085, 0.56]} />
              <meshStandardMaterial color={C.a} />
            </mesh>
            {[0.36, -0.36].flatMap((x) =>
              [-0.18, 0.18].map((z) => (
                <mesh key={`${x}${z}`} position={[x, R + 0.025, z]}>
                  <boxGeometry args={[0.09, 0.11, 0.07]} />
                  <meshStandardMaterial color={C.cap} />
                </mesh>
              )),
            )}
            {[0.45, -0.45].flatMap((x) =>
              [-0.21, 0.21].map((z) => (
                <mesh key={`${x}${z}`} position={[x, TOP + 0.012, z]}>
                  <cylinderGeometry args={[0.018, 0.018, 0.015, 10]} />
                  <meshStandardMaterial color={C.motor} metalness={0.7} />
                </mesh>
              )),
            )}
            {label("chassis") && <Tag at={[0.1, R - 0.12, 0.4]} text="Chassis" />}
          </Part>
        </group>
      )}

      {has("wheels") && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.("wheels");
          }}
        >
          <Part to={off([0, 0, 0.65])} still={still}>
            {[0.36, -0.36].flatMap((x) =>
              [0.32, -0.32].map((z) => <Wheel key={`${x}${z}`} x={x} z={z} spin={spin} />),
            )}
            {[0.36, -0.36].map((x) => (
              <mesh key={x} position={[x, R, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.018, 0.018, 0.62, 10]} />
                <meshStandardMaterial color={C.motor} metalness={0.6} />
              </mesh>
            ))}
            {label("wheels") && <Tag at={[0.36, R - 0.25, 0.45]} text="Wheels" />}
          </Part>
        </group>
      )}

      {has("battery") && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.("battery");
          }}
        >
          <Part to={off([-0.2, 0.65, -0.35])} still={still}>
            <mesh position={[-0.12, TOP + 0.1, -0.12]} castShadow>
              <boxGeometry args={[0.32, 0.2, 0.22]} />
              <meshStandardMaterial color={C.battery} roughness={0.45} />
            </mesh>
            {[-0.16, -0.08].map((z) => (
              <mesh key={z} position={[-0.02, TOP + 0.202, z]}>
                <cylinderGeometry args={[0.018, 0.018, 0.016, 10]} />
                <meshStandardMaterial color={C.motor} metalness={0.7} />
              </mesh>
            ))}
            {label("battery") && <Tag at={[-0.12, TOP + 0.34, -0.12]} text="Battery" />}
          </Part>
        </group>
      )}

      {has("motor") && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.("motor");
          }}
        >
          <Part to={off([-0.55, 0.55, 0])} still={still}>
            <mesh
              position={motorAt}
              rotation={fan ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]}
              castShadow
            >
              <cylinderGeometry args={[0.085, 0.085, 0.26, 24]} />
              <meshStandardMaterial color={C.motor} metalness={0.55} roughness={0.35} />
            </mesh>
            <mesh position={[motorAt[0], (TOP + motorAt[1] - 0.085) / 2, motorAt[2]]}>
              <boxGeometry
                args={fan ? [0.27, motorAt[1] - 0.085 - TOP, 0.16] : [0.2, 0.025, 0.25]}
              />
              <meshStandardMaterial color={C.cap} />
            </mesh>
            {[-0.07, 0.07].map((offset) => (
              <mesh
                key={offset}
                position={
                  fan
                    ? [motorAt[0] + offset, motorAt[1], 0]
                    : [motorAt[0], motorAt[1], motorAt[2] + offset]
                }
                rotation={fan ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]}
              >
                <cylinderGeometry args={[0.092, 0.092, 0.02, 24]} />
                <meshStandardMaterial color={C.cap} />
              </mesh>
            ))}
            {[-0.1, 0.1].map((offset) => (
              <mesh
                key={offset}
                position={[
                  motorAt[0] + (fan ? offset : 0.08),
                  TOP + 0.008,
                  motorAt[2] + (fan ? 0.06 : offset),
                ]}
              >
                <cylinderGeometry args={[0.018, 0.018, 0.016, 8]} />
                <meshStandardMaterial color={C.motor} metalness={0.7} />
              </mesh>
            ))}
            {has("battery") &&
              (
                [
                  [-0.04, C.wire],
                  [0.04, C.cap],
                ] as const
              ).map(([z, color]) => (
                <mesh key={z}>
                  <tubeGeometry
                    args={[
                      new THREE.CatmullRomCurve3([
                        new THREE.Vector3(-0.02, TOP + 0.2, -0.12 + z),
                        new THREE.Vector3(0.07, TOP + 0.24, -0.12 + z),
                        new THREE.Vector3(fan ? 0.19 : -0.38, motorAt[1] + 0.04, fan ? z : -0.08),
                      ]),
                      16,
                      0.009,
                      6,
                      false,
                    ]}
                  />
                  <meshStandardMaterial color={color} />
                </mesh>
              ))}
            {label("motor") && <Tag at={[-0.55, TOP + 0.32, 0]} text="Motor" />}
          </Part>
        </group>
      )}

      {has("gears") && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.("gears");
          }}
        >
          <Part to={off([-0.35, 0.25, 0.65])} still={still}>
            <Gear
              at={[-0.36, R, 0.22]}
              r={0.13}
              teeth={AXLE_GEAR_TEETH}
              ratio={1}
              color={C.gear}
              spin={spin}
            />
            {has("motor") && (
              <Gear
                at={[-0.38, TOP + 0.09, 0.22]}
                r={0.05}
                teeth={MOTOR_GEAR_TEETH}
                ratio={-GEAR_RATIO}
                color={C.pinion}
                spin={spin}
              />
            )}
            {label("gears") && <Tag at={[-0.35, R - 0.23, 0.2]} text="Gears" />}
          </Part>
        </group>
      )}

      {has("propeller") && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.("propeller");
          }}
        >
          <Part to={off([0.65, 0.55, 0])} still={still}>
            <mesh
              position={[(KIT_POINTS.shaftStart + KIT_POINTS.shaftEnd) / 2, KIT_POINTS.motor[1], 0]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <cylinderGeometry
                args={[0.025, 0.025, KIT_POINTS.shaftEnd - KIT_POINTS.shaftStart, 12]}
              />
              <meshStandardMaterial color={C.motor} metalness={0.5} />
            </mesh>
            <group
              position={[...KIT_POINTS.propeller]}
              ref={(g) => {
                if (!g) return;
                g.userData["ratio"] = -GEAR_RATIO;
                g.userData["axis"] = "x";
                if (!spin.current.includes(g)) spin.current.push(g);
              }}
            >
              {[0, Math.PI / 2].map((a) => (
                <mesh key={a} rotation={[a, 0, 0]} castShadow>
                  <boxGeometry args={[0.035, 0.55, 0.075]} />
                  <meshStandardMaterial color={C.gear} roughness={0.45} />
                </mesh>
              ))}
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.06, 0.06, 0.08, 16]} />
                <meshStandardMaterial color={C.pinion} />
              </mesh>
            </group>
            <mesh position={[0.46, KIT_POINTS.motor[1], 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.045, 0.045, 0.04, 16]} />
              <meshStandardMaterial color={C.cap} />
            </mesh>
            {label("propeller") && <Tag at={[0.72, TOP + 0.65, 0]} text="Propeller" />}
          </Part>
        </group>
      )}

      {has("balloon") && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.("balloon");
          }}
        >
          <Part to={off([0, 0.85, -0.45])} still={still}>
            <mesh position={[-0.05, TOP + 0.34, 0]} scale={[1.35, 0.85, 0.85]} castShadow>
              <sphereGeometry args={[0.22, 24, 16]} />
              <meshStandardMaterial color={C.pinion} roughness={0.55} />
            </mesh>
            <mesh position={[-0.37, TOP + 0.32, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.035, 0.055, 0.18, 12]} />
              <meshStandardMaterial color={C.pinion} />
            </mesh>
            <mesh position={[-0.37, TOP + 0.14, 0]}>
              <boxGeometry args={[0.16, 0.28, 0.12]} />
              <meshStandardMaterial color={C.cap} />
            </mesh>
            {label("balloon") && <Tag at={[-0.05, TOP + 0.7, 0]} text="Balloon · 5 N" />}
          </Part>
        </group>
      )}

      {has("sail") && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.("sail");
          }}
        >
          <Part to={off([0.2, 0.9, 0.5])} still={still}>
            <mesh position={[0.05, TOP + 0.4, 0]}>
              <cylinderGeometry args={[0.018, 0.018, 0.8, 10]} />
              <meshStandardMaterial color={C.cap} />
            </mesh>
            <mesh position={[0.05, TOP + 0.5, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
              <planeGeometry args={[0.58, 0.55]} />
              <meshStandardMaterial color={C.tape} side={THREE.DoubleSide} roughness={0.9} />
            </mesh>
            {label("sail") && <Tag at={[0.05, TOP + 0.94, 0]} text="Sail · fan 2.5 N" />}
          </Part>
        </group>
      )}

      {has("parcel") && (
        <group
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.("parcel");
          }}
        >
          <Part to={off([0.35, 0.8, 0.4])} still={still}>
            <mesh position={[0.25, TOP + 0.17, 0]} castShadow>
              <boxGeometry args={[0.38, 0.34, 0.36]} />
              <meshStandardMaterial color={C.parcel} roughness={0.9} />
            </mesh>
            <mesh position={[0.25, TOP + 0.342, 0]}>
              <boxGeometry args={[0.385, 0.004, 0.08]} />
              <meshStandardMaterial color={C.tape} />
            </mesh>
            {label("parcel") && <Tag at={[0.25, TOP + 0.52, 0]} text={PARTS.parcel.name} />}
          </Part>
        </group>
      )}
      {build.parts.length === 0 && (
        <Tag at={[0, 0.5, 0]} text="Choose a part to begin" size={0.06} />
      )}
    </group>
  );
}

function useGridTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    if (g) {
      g.fillStyle = C.paper;
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = C.gridLine;
      g.lineWidth = 2;
      g.strokeRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(200, 200);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);
}

function Stage({ children, flight = false }: { children: ReactNode; flight?: boolean }) {
  const grid = useGridTexture();
  return (
    <>
      <color attach="background" args={[C.paper]} />
      <fog attach="fog" args={[C.paper, flight ? 300 : 30, flight ? 800 : 70]} />
      <ambientLight intensity={0.55} />
      <directionalLight
        position={[3, 9, 6]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      <Environment>
        <Lightformer
          intensity={2}
          position={[0, 6, 0]}
          rotation-x={Math.PI / 2}
          scale={[12, 12, 1]}
        />
        <Lightformer
          intensity={1}
          color="#cfd6ff"
          position={[-6, 2, -2]}
          rotation-y={Math.PI / 2}
          scale={[20, 2, 1]}
        />
      </Environment>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial map={grid} roughness={1} />
      </mesh>
      {children}
    </>
  );
}

type Shot = { target: V3; base: V3; width: number };
type Orbit = { target: THREE.Vector3; update: () => void };

/**
 * Places the camera for a shot, pulling back on narrow screens so the subject
 * stays in view. With focusX the whole shot slides along the track with the cars.
 */
function Rig({ shot, focusX }: { shot: Shot; focusX?: (() => number) | undefined }) {
  const { camera, size } = useThree();
  const controls = useThree((s) => s.controls) as unknown as Orbit | null;
  useEffect(() => {
    const { target, base, width } = shot;
    const cam = camera as THREE.PerspectiveCamera;
    const dir = new THREE.Vector3(base[0] - target[0], base[1] - target[1], base[2] - target[2]);
    const need =
      width / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * (size.width / size.height));
    dir.setLength(Math.max(dir.length(), need));
    const x = focusX ? focusX() : target[0];
    cam.position.set(x + dir.x, target[1] + dir.y, target[2] + dir.z);
    cam.lookAt(x, target[1], target[2]);
    if (controls) {
      controls.target.set(x, target[1], target[2]);
      controls.update();
    }
  }, [camera, controls, size.width, size.height, shot, focusX]);
  useFrame(() => {
    if (!focusX || !controls) return;
    const dx = focusX() - controls.target.x;
    if (dx === 0) return;
    controls.target.x += dx;
    camera.position.x += dx;
    controls.update();
  });
  return null;
}

function Ready({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    onReady();
  });
  return null;
}

export type TrackLane = {
  key: string;
  label: string;
  design: Design;
  kit?: KitDesign;
  tone: "a" | "b";
};

const laneFinish = (lane: TrackLane) =>
  lane.kit ? kitFinishTime(lane.kit) : finishTimeOf(lane.design);
const lanePosition = (lane: TrackLane, t: number) =>
  lane.kit ? kitPositionAt(lane.kit, t) : positionAt(lane.design, t);
const laneMass = (lane: TrackLane) => (lane.kit ? kitMass(lane.kit) : massOf(lane.design));
const laneForce = (lane: TrackLane) => (lane.kit ? kitThrust(lane.kit) : lane.design.force);

function TrackCar({
  lane,
  index,
  clock,
  showForces,
  still,
}: {
  lane: TrackLane;
  index: number;
  clock: RefObject<number>;
  showForces: boolean;
  still: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group[]>([]);
  const color = lane.tone === "a" ? C.a : C.b;
  useFrame(() => {
    const x = lanePosition(lane, clock.current);
    if (group.current) group.current.position.x = x - FRONT * BIG;
    for (const w of spin.current) {
      const axis = w.userData["axis"] === "x" ? "x" : "z";
      w.rotation[axis] = (-x / (R * BIG)) * ((w.userData["ratio"] as number | undefined) ?? 1);
    }
  });
  const len = 0.13 * laneForce(lane);
  return (
    <group ref={group} position={[-FRONT * BIG, 0.04, index === 0 ? -0.8 : 0.8]} scale={BIG}>
      {lane.kit ? (
        <KitModel build={lane.kit} explode={false} labels={false} still={still} spin={spin} />
      ) : (
        <Car
          built={4}
          loaded={lane.design.loaded}
          explode={false}
          labels={false}
          still={still}
          accent={color}
          spin={spin}
        />
      )}
      {showForces && (
        <group position={[-0.5, 1.0, 0]}>
          <mesh position={[len / 2, 0, 0]}>
            <boxGeometry args={[len, 0.05, 0.05]} />
            <meshStandardMaterial color={color} />
          </mesh>
          <mesh position={[len + 0.09, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.1, 0.2, 16]} />
            <meshStandardMaterial color={color} />
          </mesh>
        </group>
      )}
      <Tag
        at={[0, index === 0 ? 1.5 : 1.2, 0]}
        size={0.05 / BIG}
        tone={color}
        text={`${lane.label} · push ${laneForce(lane)} N · ${laneMass(lane).toFixed(1)} kg`}
      />
    </group>
  );
}

export type TrackView = "track" | "follow" | "finish";

const CAR_SHOT: Shot = { target: [0, 0.45, 0], base: [-1.3, 2.1, 2.6], width: 2.6 };
const ROCKET_SHOT: Shot = { target: [0, 1.25, 0], base: [-2.8, 2.4, 5.2], width: 3.5 };
const TRACK_SHOTS: Record<TrackView, Shot> = {
  track: { target: [TRACK_M / 2 - 0.3, 0.6, 0], base: [TRACK_M / 2 - 0.3, 3.6, 8.5], width: 12.6 },
  follow: { target: [0, 0.5, 0], base: [-3.6, 2.4, 5.2], width: 6.5 },
  finish: { target: [TRACK_M - 1.4, 0.5, 0], base: [TRACK_M + 1.6, 1.9, 6], width: 6.5 },
};

/** A dot beside the lane for each whole second, showing where the car was then. */
function Marks({
  lane,
  index,
  clock,
}: {
  lane: TrackLane;
  index: number;
  clock: RefObject<number>;
}) {
  const dots = useRef<(THREE.Group | null)[]>([]);
  const color = lane.tone === "a" ? C.a : C.b;
  const fin = laneFinish(lane);
  const secs = [1, 2, 3, 4, 5, 6].filter((s) => s < fin);
  useFrame(() => {
    dots.current.forEach((g, i) => {
      if (g) g.visible = clock.current >= (secs[i] ?? 0);
    });
  });
  return (
    <>
      {secs.map((s, i) => (
        <group
          key={s}
          position={[lanePosition(lane, s), 0.05, index === 0 ? -1.42 : 1.42]}
          ref={(g) => {
            dots.current[i] = g;
          }}
        >
          <mesh>
            <cylinderGeometry args={[0.1, 0.1, 0.02, 20]} />
            <meshStandardMaterial color={color} />
          </mesh>
          <Tag at={[0, 0.3, 0]} size={0.032} tone={color} text={`${s} s`} />
        </group>
      ))}
    </>
  );
}

/** The line a car has to stay ahead of to cross the finish by the deadline. */
function Pace({ clock }: { clock: RefObject<number> }) {
  const line = useRef<THREE.Group>(null);
  useFrame(() => {
    if (line.current) line.current.position.x = deadlinePaceAt(clock.current);
  });
  return (
    <group ref={line}>
      <mesh position={[0, 0.32, 0]}>
        <boxGeometry args={[0.04, 0.55, 3.2]} />
        <meshBasicMaterial color={C.late} transparent opacity={0.4} depthWrite={false} />
      </mesh>
      <Tag at={[0, 0.85, -1.6]} size={0.036} tone={C.late} text="Deadline line" />
    </group>
  );
}

type TrackProps = {
  lanes: TrackLane[];
  clock: RefObject<number>;
  showForces: boolean;
  showPace: boolean;
  showMarks: boolean;
  still: boolean;
};

function Track({ lanes, clock, showForces, showPace, showMarks, still }: TrackProps) {
  return (
    <>
      <mesh position={[TRACK_M / 2 - 0.25, 0.02, 0]} receiveShadow>
        <boxGeometry args={[TRACK_M + 2.5, 0.04, 3.2]} />
        <meshStandardMaterial color={C.track} roughness={0.95} />
      </mesh>
      {Array.from({ length: TRACK_M + 1 }, (_, i) => {
        const edge = i === 0 || i === TRACK_M;
        return (
          <mesh key={i} position={[i, 0.043, 0]}>
            <boxGeometry args={[edge ? 0.08 : 0.025, 0.006, 3.2]} />
            <meshStandardMaterial color={C.ink} transparent opacity={edge ? 1 : 0.35} />
          </mesh>
        );
      })}
      {[0, 2, 4, 6, 8, 10].map((m) => (
        <Tag key={m} at={[m, 0.05, 1.95]} text={`${m} m`} />
      ))}
      {[-1.6, 1.6].map((z) => (
        <mesh key={z} position={[TRACK_M, 0.85, z]} castShadow>
          <boxGeometry args={[0.08, 1.7, 0.08]} />
          <meshStandardMaterial color={C.ink} />
        </mesh>
      ))}
      <mesh position={[TRACK_M, 1.7, 0]}>
        <boxGeometry args={[0.08, 0.16, 3.28]} />
        <meshStandardMaterial color={C.ink} />
      </mesh>
      <Tag at={[TRACK_M, 2.0, 0]} text="Finish" />
      {lanes.map((lane, i) => (
        <TrackCar
          key={lane.key}
          lane={lane}
          index={i}
          clock={clock}
          showForces={showForces}
          still={still}
        />
      ))}
      {showMarks &&
        lanes.map((lane, i) => <Marks key={lane.key} lane={lane} index={i} clock={clock} />)}
      {showPace && <Pace clock={clock} />}
    </>
  );
}

/** Parametric teaching assembly: real connection endpoints match the circuit view. */
function LampWire({ points, color }: { points: V3[]; color: string }) {
  const curve = useMemo(
    () => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
    [points],
  );
  return (
    <mesh>
      <tubeGeometry args={[curve, 32, 0.018, 8, false]} />
      <meshStandardMaterial color={color} roughness={0.65} />
    </mesh>
  );
}
function LampModel({
  step,
  done,
  settings,
}: {
  step: number;
  done?: readonly number[];
  settings: ActivitySettings;
}) {
  const on = (n: number) => (done ? done.includes(n - 1) : step >= n);
  const result = lampResult({ ...settings, connected: settings.connected && step >= 3 });
  const terminal = (key: string, at: V3) => (
    <mesh key={key} position={at}>
      <sphereGeometry args={[0.034, 12, 8]} />
      <meshStandardMaterial color={C.motor} metalness={0.7} roughness={0.3} />
    </mesh>
  );
  return (
    <group>
      <mesh position={[0, 0.065, 0]} receiveShadow castShadow>
        <boxGeometry args={[2.5, 0.12, 1.55]} />
        <meshStandardMaterial color={C.ply} roughness={0.85} />
      </mesh>
      {[-1.13, 1.13].flatMap((x) =>
        [-0.65, 0.65].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 0.132, z]}>
            <cylinderGeometry args={[0.024, 0.024, 0.012, 12]} />
            <meshStandardMaterial color={C.motor} metalness={0.6} roughness={0.4} />
          </mesh>
        )),
      )}
      {on(1) && (
        <>
          <mesh position={[-0.87, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.115, 0.115, 0.76, 28]} />
            <meshStandardMaterial color={C.battery} roughness={0.45} metalness={0.3} />
          </mesh>
          <mesh position={[-0.87, 0.25, -0.37]}>
            <boxGeometry args={[0.17, 0.15, 0.04]} />
            <meshStandardMaterial color={C.cap} />
          </mesh>
          {terminal("positive", [-0.87, 0.25, -0.4])}
          {terminal("negative", [-0.87, 0.25, 0.4])}
          <mesh position={[-0.1, 0.18, -0.45]} castShadow>
            <boxGeometry args={[0.3, 0.11, 0.22]} />
            <meshStandardMaterial color={C.cap} />
          </mesh>
          {terminal("switch-in", [-0.25, 0.25, -0.45])}
          {terminal("switch-out", [0.05, 0.25, -0.45])}
          <mesh position={[-0.1, 0.3, -0.45]} rotation={[0, 0, settings.closed ? 0 : -0.5]}>
            <boxGeometry args={[0.28, 0.045, 0.06]} />
            <meshStandardMaterial color={C.motor} metalness={0.65} roughness={0.3} />
          </mesh>
          <LampWire
            color={C.wire}
            points={[
              [-0.87, 0.25, -0.4],
              [-0.73, 0.22, -0.61],
              [-0.35, 0.22, -0.61],
              [-0.25, 0.25, -0.45],
            ]}
          />
          <Tag at={[-0.91, 0.55, 0.1]} text="3 V cell" size={0.04} />
          <Tag
            at={[-0.1, 0.55, -0.5]}
            text={settings.closed ? "Switch closed" : "Switch open"}
            size={0.04}
          />
        </>
      )}
      {on(2) && (
        <>
          <mesh position={[0.48, 0.24, -0.45]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.055, 0.055, 0.3, 18]} />
            <meshStandardMaterial color={C.hub} roughness={0.75} />
          </mesh>
          {[0.4, 0.46, 0.54].map((x, i) => (
            <mesh key={x} position={[x, 0.24, -0.45]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.057, 0.057, 0.017, 18]} />
              <meshStandardMaterial color={[C.wire, C.ink, C.gear][i] ?? C.wire} />
            </mesh>
          ))}
          <LampWire
            color={C.motor}
            points={[
              [0.05, 0.25, -0.45],
              [0.25, 0.24, -0.45],
              [0.33, 0.24, -0.45],
            ]}
          />
          <LampWire
            color={C.motor}
            points={[
              [0.63, 0.24, -0.45],
              [0.78, 0.2, -0.4],
              [0.88, 0.17, -0.06],
            ]}
          />
          <mesh position={[0.88, 0.38, 0]}>
            <cylinderGeometry args={[0.1, 0.1, 0.28, 24]} />
            <meshStandardMaterial
              color={result.lit ? "#fbd66c" : "#e4d8ae"}
              transparent
              opacity={0.8}
              emissive={result.lit ? LED_TYPES[settings.led ?? "red"].hex : "#000000"}
              emissiveIntensity={result.brightness * 1.8}
              roughness={0.2}
            />
          </mesh>
          <mesh position={[0.88, 0.52, 0]}>
            <sphereGeometry args={[0.1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial
              color={result.lit ? "#fbd66c" : "#e4d8ae"}
              transparent
              opacity={0.8}
              emissive={result.lit ? LED_TYPES[settings.led ?? "red"].hex : "#000000"}
              emissiveIntensity={result.brightness * 1.8}
            />
          </mesh>
          <mesh position={[0.88, 0.25, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.035, 24]} />
            <meshStandardMaterial color={C.cap} />
          </mesh>
          <LampWire
            color={C.motor}
            points={[
              [0.88, 0.17, -0.06],
              [0.88, 0.3, -0.045],
            ]}
          />
          <LampWire
            color={C.motor}
            points={[
              [0.88, 0.17, 0.06],
              [0.88, 0.24, 0.06],
              [0.88, 0.3, 0.045],
            ]}
          />
          {result.lit && (
            <pointLight
              position={[0.88, 0.62, 0]}
              color="#ffd36c"
              intensity={result.brightness * 0.8}
              distance={1.4}
            />
          )}
          <Tag at={[0.48, 0.55, -0.45]} text={`${settings.resistance} Ω`} size={0.04} />
          <Tag at={[0.95, 0.8, 0.05]} text={result.lit ? "LED on" : "LED off"} size={0.04} />
        </>
      )}
      {on(3) && (
        <>
          <LampWire
            color={C.cap}
            points={[
              [0.88, 0.17, 0.06],
              [0.93, 0.19, 0.45],
              [0.2, 0.17, 0.6],
            ]}
          />
          <LampWire
            color={C.cap}
            points={[
              [settings.connected ? 0.2 : -0.02, 0.17, 0.6],
              [-0.73, 0.17, 0.6],
              [-0.87, 0.25, 0.4],
            ]}
          />
          {!settings.connected && (
            <Tag at={[0.12, 0.3, 0.65]} text="Wire disconnected" tone={C.late} size={0.04} />
          )}
        </>
      )}
    </group>
  );
}

// ---- Teacher-created projects: drawn straight from the component graph ----
const CM = 1 / 40;
const GRAPH_COLORS: Record<GraphComponent["color"], string> = {
  white: "#f3f1ea",
  steel: "#9aa3b5",
  dark: "#2b2f45",
  wood: "#dcbb8a",
  red: "#d9482b",
  blue: "#2f3fa8",
  green: "#3f8f7a",
  amber: "#f0a23a",
};
const AXIS_ROT: Record<GraphComponent["axis"], V3> = {
  up: [0, 0, 0],
  front: [Math.PI / 2, 0, 0],
  side: [0, 0, Math.PI / 2],
};
const scaled = (p: V3): V3 => [p[0] * CM, p[1] * CM, p[2] * CM];

function GraphShape({
  c,
  glow,
  turning,
}: {
  c: GraphComponent;
  glow: string | null;
  turning: boolean;
}) {
  const { w, h, d } = c.size;
  const edges = useMemo(
    () => new THREE.EdgesGeometry(new THREE.BoxGeometry(w * CM, h * CM, d * CM)),
    [w, h, d],
  );
  useEffect(() => () => edges.dispose(), [edges]);
  const material = (
    <meshStandardMaterial
      color={GRAPH_COLORS[c.color]}
      roughness={0.6}
      metalness={c.color === "steel" || c.color === "dark" ? 0.4 : 0.05}
      emissive={glow ?? "#000000"}
      emissiveIntensity={glow ? 0.45 : 0}
    />
  );
  if (c.shape === "box")
    return (
      <mesh castShadow receiveShadow>
        <boxGeometry args={[w * CM, h * CM, d * CM]} />
        {material}
      </mesh>
    );
  if (c.shape === "shell")
    return (
      <group>
        <mesh>
          <boxGeometry args={[w * CM, h * CM, d * CM]} />
          <meshStandardMaterial
            color={glow ?? GRAPH_COLORS[c.color]}
            transparent
            opacity={glow ? 0.35 : 0.2}
            depthWrite={false}
            roughness={0.3}
          />
        </mesh>
        <lineSegments geometry={edges}>
          <lineBasicMaterial color={glow ?? C.cap} />
        </lineSegments>
      </group>
    );
  if (c.shape === "cylinder")
    return (
      <group rotation={AXIS_ROT[c.axis]}>
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[(w / 2) * CM, (w / 2) * CM, h * CM, 28]} />
          {material}
        </mesh>
        {turning && (
          // A stripe so a turning rod or hub can be seen to turn.
          <mesh position={[(w / 2) * CM, 0, 0]}>
            <boxGeometry args={[0.012, h * CM * 0.96, Math.max(0.012, w * CM * 0.22)]} />
            <meshStandardMaterial color={C.hub} roughness={0.8} />
          </mesh>
        )}
      </group>
    );
  return (
    <group rotation={AXIS_ROT[c.axis]}>
      {Array.from({ length: c.count }, (_, i) => (
        <group key={i} rotation={[0, (i * 2 * Math.PI) / c.count, 0]}>
          <mesh
            castShadow
            position={[(w / 2) * CM, 0, 0]}
            rotation={[((c.pitch ?? 15) * Math.PI) / 180, 0, 0]}
          >
            <boxGeometry args={[w * CM, d * CM * 0.5, w * CM * 0.2]} />
            {material}
          </mesh>
        </group>
      ))}
    </group>
  );
}

type GraphModelProps = {
  project: GraphProject;
  shown?: string[];
  selected?: string | null;
  highlight?: string;
  onSelect?: (id: string) => void;
  rpm?: number;
  still: boolean;
  /** Free workbench: parts can be dragged, and join when two attachment points meet. */
  bench?: {
    spots: Spots;
    onDrop: (id: string, moveCm: V3, snap: Snap | null) => void;
    onHover?: (text: string | null) => void;
  };
};
const SNAP_PX = 30;
type Drag = {
  id: string;
  members: string[];
  plane: THREE.Plane;
  from: THREE.Vector3;
  move: THREE.Vector3;
  snap: Snap | null;
  active: boolean;
};

function GraphModel({
  project,
  shown,
  selected,
  highlight,
  onSelect,
  rpm = 0,
  still,
  bench,
}: GraphModelProps) {
  const spots = bench?.spots;
  const layout = useMemo(
    () => (spots ? benchLayout(project, spots) : layoutOf(project)),
    [project, spots],
  );
  const turning = useMemo(() => rotorOf(project), [project]);
  // On the free workbench nothing spins, so every part can be picked up where it is drawn.
  const rotor = useMemo(() => (spots ? { ...turning, spins: [] } : turning), [turning, spots]);
  const { camera, size } = useThree();
  const orbit = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const groups = useRef<Record<string, THREE.Group | null>>({});
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [snapAt, setSnapAt] = useState<V3 | null>(null);
  const toScreen = (p: THREE.Vector3) => {
    const v = p.clone().project(camera);
    return [(v.x * 0.5 + 0.5) * size.width, (0.5 - v.y * 0.5) * size.height] as const;
  };
  const findSnap = (d: Drag): Snap | null => {
    const part = project.components.find((c) => c.id === d.id);
    const here = part && layout.at[part.id];
    if (!part || !here) return null;
    const candidates: Snap[] = [];
    for (const mine of part.ports) {
      const a = toScreen(new THREE.Vector3(...scaled(portAt(part, here, mine.at))).add(d.move));
      for (const other of project.components) {
        const there = layout.at[other.id];
        if (!there || d.members.includes(other.id)) continue;
        for (const port of other.ports) {
          const b = toScreen(new THREE.Vector3(...scaled(portAt(other, there, port.at))));
          candidates.push({
            aPort: mine.at,
            b: other.id,
            bPort: port.at,
            dist: Math.hypot(a[0] - b[0], a[1] - b[1]),
          });
        }
      }
    }
    return bestSnap(candidates, SNAP_PX);
  };
  const place = (ids: string[], move?: THREE.Vector3) => {
    for (const m of ids) {
      const g = groups.current[m];
      const p = layout.at[m];
      if (g && p)
        g.position.set(
          p[0] * CM + (move?.x ?? 0),
          p[1] * CM + (move?.y ?? 0),
          p[2] * CM + (move?.z ?? 0),
        );
    }
  };
  const endDrag = (commit: boolean) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (orbit) orbit.enabled = true;
    place(d.members);
    setDragging(null);
    setSnapAt(null);
    bench?.onHover?.(null);
    if (!d.active) onSelect?.(d.id);
    else if (commit) bench?.onDrop(d.id, [d.move.x / CM, d.move.y / CM, d.move.z / CM], d.snap);
  };
  const bad = useMemo(() => new Set(checkProject(project).flatMap((p) => p.ids)), [project]);
  const pivot = useRef<THREE.Group>(null);
  const visible = (id: string) => !shown || shown.includes(id);
  const centre: V3 = (rotor.blades && layout.at[rotor.blades.id]) || [0, 0, 0];
  const axis = rotor.blades?.axis ?? "front";
  useFrame((_, delta) => {
    if (!pivot.current || still || rpm <= 0 || rotor.spins.length === 0) return;
    const turn = delta * Math.min(rpm / 600, 2.5) * Math.PI * 2;
    if (axis === "front") pivot.current.rotation.z += turn;
    else if (axis === "up") pivot.current.rotation.y += turn;
    else pivot.current.rotation.x += turn;
  });
  const draw = (c: GraphComponent, origin: V3) => {
    const at = layout.at[c.id];
    if (!at || !visible(c.id)) return null;
    const glow = c.id === highlight ? C.b : c.id === selected ? C.ink : null;
    return (
      <group
        key={c.id}
        ref={(g) => {
          groups.current[c.id] = g;
        }}
        position={scaled([at[0] - origin[0], at[1] - origin[1], at[2] - origin[2]])}
        {...(bench
          ? {
              onPointerDown: (e: ThreeEvent<PointerEvent>) => {
                e.stopPropagation();
                (e.target as unknown as Element).setPointerCapture(e.pointerId);
                drag.current = {
                  id: c.id,
                  members: clusterOf(project.connections, c.id),
                  plane: new THREE.Plane().setFromNormalAndCoplanarPoint(
                    camera.getWorldDirection(new THREE.Vector3()),
                    e.point,
                  ),
                  from: e.point.clone(),
                  move: new THREE.Vector3(),
                  snap: null,
                  active: false,
                };
                if (orbit) orbit.enabled = false;
              },
              onPointerMove: (e: ThreeEvent<PointerEvent>) => {
                const d = drag.current;
                if (!d || d.id !== c.id) return;
                const hit = e.ray.intersectPlane(d.plane, new THREE.Vector3());
                if (!hit) return;
                d.move.copy(hit).sub(d.from);
                if (!d.active && d.move.length() < 0.04) return;
                if (!d.active) {
                  d.active = true;
                  setDragging(c.id);
                }
                place(d.members, d.move);
                const snap = findSnap(d);
                const changed =
                  snap?.b !== d.snap?.b ||
                  snap?.bPort !== d.snap?.bPort ||
                  snap?.aPort !== d.snap?.aPort;
                d.snap = snap;
                if (!changed) return;
                const other = snap && project.components.find((o) => o.id === snap.b);
                const there = other && layout.at[other.id];
                setSnapAt(snap && other && there ? scaled(portAt(other, there, snap.bPort)) : null);
                bench.onHover?.(
                  snap && other
                    ? `Release to join the ${c.name} (${c.ports.find((p) => p.at === snap.aPort)?.name ?? snap.aPort}) to the ${other.name} (${other.ports.find((p) => p.at === snap.bPort)?.name ?? snap.bPort}).`
                    : null,
                );
              },
              onPointerUp: (e: ThreeEvent<PointerEvent>) => {
                e.stopPropagation();
                (e.target as unknown as Element).releasePointerCapture(e.pointerId);
                endDrag(true);
              },
              onPointerCancel: () => endDrag(false),
            }
          : {
              onClick: (e: ThreeEvent<MouseEvent>) => {
                if (!onSelect) return;
                e.stopPropagation();
                onSelect(c.id);
              },
            })}
      >
        <GraphShape c={c} glow={glow} turning={rotor.spins.includes(c.id)} />
        {bench &&
          c.ports.map((port) => (
            <mesh key={port.at} position={scaled(portAt(c, [0, 0, 0], port.at))} renderOrder={6}>
              <sphereGeometry
                args={[c.id === dragging || c.id === selected ? 0.05 : 0.032, 14, 10]}
              />
              <meshBasicMaterial
                color={c.id === dragging || c.id === selected ? C.b : C.ink}
                depthTest={false}
                transparent
                opacity={0.85}
              />
            </mesh>
          ))}
      </group>
    );
  };
  const focus = project.components.find((c) => c.id === (highlight ?? selected));
  const focusAt = focus && visible(focus.id) ? layout.at[focus.id] : undefined;
  return (
    <group>
      {project.components.filter((c) => !rotor.spins.includes(c.id)).map((c) => draw(c, [0, 0, 0]))}
      <group ref={pivot} position={scaled(centre)}>
        {project.components.filter((c) => rotor.spins.includes(c.id)).map((c) => draw(c, centre))}
      </group>
      {project.connections.map((l, i) => {
        const a = project.components.find((c) => c.id === l.a);
        const b = project.components.find((c) => c.id === l.b);
        const pa = a && layout.at[a.id];
        const pb = b && layout.at[b.id];
        if (!a || !b || !pa || !pb || !visible(a.id) || !visible(b.id)) return null;
        const ends = [portAt(a, pa, l.aPort), portAt(b, pb, l.bPort)];
        const apart = Math.hypot(...ends[0]!.map((v, k) => v - (ends[1]![k] ?? 0))) > 0.5;
        return ends.slice(0, apart ? 2 : 1).map((p, k) => (
          <mesh key={`${i}-${k}`} position={scaled(p)} renderOrder={5}>
            <sphereGeometry args={[0.035, 16, 12]} />
            <meshBasicMaterial
              color={apart ? C.wire : l.joint === "rotating" ? C.gear : C.ink}
              depthTest={false}
              transparent
            />
          </mesh>
        ));
      })}
      {snapAt && (
        <mesh position={snapAt} renderOrder={7}>
          <sphereGeometry args={[0.09, 18, 14]} />
          <meshBasicMaterial color={C.b} depthTest={false} transparent opacity={0.55} />
        </mesh>
      )}
      {focus && focusAt && !dragging && (
        <>
          {!bench &&
            focus.ports.map((port) => (
              <mesh
                key={port.at}
                position={scaled(portAt(focus, focusAt, port.at))}
                renderOrder={6}
              >
                <sphereGeometry args={[0.05, 16, 12]} />
                <meshBasicMaterial color={C.b} depthTest={false} transparent opacity={0.9} />
              </mesh>
            ))}
          <Tag
            at={scaled([focusAt[0], focusAt[1] + halfSize(focus)[1] + 6, focusAt[2]])}
            text={focus.name}
            tone={bad.has(focus.id) ? C.wire : C.ink}
          />
        </>
      )}
    </group>
  );
}

const LAMP_SHOT: Shot = { target: [0, 0.2, 0], base: [2.4, 3.5, 3.3], width: 3.3 };

export type Scene3DProps =
  | { mode: "lamp"; step: number; done?: readonly number[]; settings: ActivitySettings }
  | ({ mode: "graph" } & GraphModelProps)
  | { mode: "assemble"; built: number; explode: boolean; labels: boolean; still: boolean }
  | {
      mode: "workshop";
      build: KitDesign;
      explode: boolean;
      labels: boolean;
      still: boolean;
      selected?: PartId | null;
      onSelect?: (id: PartId) => void;
      layout?: KitDesign;
      highlight?: PartId;
    }
  | {
      mode: "flight";
      flights: { build: KitDesign; flight: Flight }[];
      clock: RefObject<number>;
      still: boolean;
    }
  | ({ mode: "track"; view: TrackView } & TrackProps);

function Scene3D(props: Scene3DProps) {
  const [ready, setReady] = useState(false);
  const spin = useRef<THREE.Group[]>([]);
  const flights = props.mode === "flight" ? props.flights : null;
  const flightShot = useMemo<Shot>(() => {
    const peak = flights ? Math.max(12, ...flights.map((f) => f.flight.peak + 3)) : 12;
    return {
      target: [0, peak / 2, 0],
      base: [peak * 0.65, peak / 2, peak * 1.7],
      width: peak * 1.2,
    };
  }, [flights]);
  const graph = props.mode === "graph" ? props.project : null;
  const benchMode = props.mode === "graph" && Boolean(props.bench);
  // Only the overall size moves the camera, so small edits keep the teacher's view.
  const [graphTop, graphSpan] = useMemo(() => {
    if (!graph) return [0, 0];
    // The free workbench frames the parts laid out apart, so joining never moves the camera.
    const { at } = benchMode ? benchLayout({ ...graph, connections: [] }, {}) : layoutOf(graph);
    let top = 10;
    let span = 10;
    for (const c of graph.components) {
      const p = at[c.id];
      if (!p) continue;
      const half = halfSize(c);
      top = Math.max(top, p[1] + half[1]);
      span = Math.max(span, Math.abs(p[0]) + half[0], Math.abs(p[2]) + half[2]);
    }
    return [Math.round(top / 5) * 5 * CM, Math.round(span / 5) * 5 * CM];
  }, [graph, benchMode]);
  const graphShot = useMemo<Shot>(() => {
    const reach = Math.max(graphTop, graphSpan * 2);
    return {
      target: [0, graphTop * 0.55, 0],
      base: [reach * 1.25, graphTop * 0.75 + reach * 0.35, reach * 1.5],
      width: Math.max(graphSpan * 2.6, graphTop * 0.9),
    };
  }, [graphTop, graphSpan]);
  const zoomable = props.mode === "lamp" || props.mode === "graph";
  const shot =
    props.mode === "graph"
      ? graphShot
      : props.mode === "lamp"
        ? LAMP_SHOT
        : props.mode === "flight"
          ? flightShot
          : props.mode === "track"
            ? TRACK_SHOTS[props.view]
            : props.mode === "workshop" && isRocket(props.build)
              ? ROCKET_SHOT
              : CAR_SHOT;
  const lanes = props.mode === "track" ? props.lanes : null;
  const clock = props.mode === "track" ? props.clock : null;
  const follow = props.mode === "track" && props.view === "follow";
  // The follow shot keeps the middle of the cars in the centre of the view.
  const focusX = useCallback(() => {
    if (!lanes || !clock || lanes.length === 0) return 0;
    return lanes.reduce((sum, l) => sum + lanePosition(l, clock.current), 0) / lanes.length;
  }, [lanes, clock]);
  return (
    <div className="size-full" {...(ready ? { "data-scene-ready": "" } : {})}>
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 38, position: shot.base }}>
        <Stage flight={props.mode === "flight"}>
          <Rig shot={shot} focusX={follow ? focusX : undefined} />
          <OrbitControls
            makeDefault
            enableZoom={zoomable}
            enablePan={false}
            {...(props.mode === "lamp" ? { minDistance: 2.5, maxDistance: 8 } : {})}
            {...(props.mode === "graph" ? { minDistance: 1.2, maxDistance: 16 } : {})}
            minPolarAngle={0.35}
            maxPolarAngle={1.5}
          />
          {props.mode === "graph" ? (
            <GraphModel
              project={props.project}
              still={props.still}
              rpm={props.rpm ?? 0}
              selected={props.selected ?? null}
              {...(props.shown ? { shown: props.shown } : {})}
              {...(props.highlight ? { highlight: props.highlight } : {})}
              {...(props.onSelect ? { onSelect: props.onSelect } : {})}
              {...(props.bench ? { bench: props.bench } : {})}
            />
          ) : props.mode === "lamp" ? (
            <LampModel
              step={props.step}
              {...(props.done ? { done: props.done } : {})}
              settings={props.settings}
            />
          ) : props.mode === "flight" ? (
            <>
              {props.flights.map((entry, index) => (
                <FlightRocket key={index} {...entry} index={index} clock={props.clock} />
              ))}
              {[0, 5, 10, 15, 20, 30, 40, 50, 75, 100]
                .filter((y) => y <= flightShot.target[1] * 2)
                .map((y) => (
                  <group key={y} position={[0, y, 0]}>
                    <mesh>
                      <boxGeometry args={[8, 0.025, 0.025]} />
                      <meshBasicMaterial color={y === 10 ? C.late : C.gridLine} />
                    </mesh>
                    <Tag at={[-5, 0, 0]} text={`${y} m${y === 10 ? " target" : ""}`} />
                  </group>
                ))}
            </>
          ) : props.mode === "track" ? (
            <Track
              lanes={props.lanes}
              clock={props.clock}
              showForces={props.showForces}
              showPace={props.showPace}
              showMarks={props.showMarks}
              still={props.still}
            />
          ) : props.mode === "workshop" ? (
            <KitModel
              build={props.build}
              explode={props.explode}
              labels={props.labels}
              still={props.still}
              spin={spin}
              selected={props.selected ?? null}
              {...(props.onSelect ? { onSelect: props.onSelect } : {})}
              {...(props.layout ? { layout: props.layout } : {})}
              {...(props.highlight ? { highlight: props.highlight } : {})}
            />
          ) : (
            <Car
              built={props.built}
              loaded={false}
              explode={props.explode}
              labels={props.labels}
              still={props.still}
              accent={C.a}
              spin={spin}
            />
          )}
          <Ready onReady={() => setReady(true)} />
        </Stage>
      </Canvas>
    </div>
  );
}

export default memo(Scene3D);
