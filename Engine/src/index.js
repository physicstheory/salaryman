// Shigoto Engine: public surface. A host page loads three.js, then engine/shigoto.js, then:
//
//   const engine = await SHIGOTO.createEngine({ THREE, renderer, scene, camera, options: { ownsSky: true } });
//   await engine.loadLevel("levels/kanda");
//   // every frame:
//   engine.update(dt, focusPosition);  renderer.render(scene, camera);
//
// Nothing in here knows about Seiko, missions or Tōkonto: those are content, and live in the game.

export { Engine, createEngine, VERSION } from "./core/Engine.js";
export { PRESETS as WEATHER } from "./env/Weather.js";
// Rain: drops, occlusion, splashes, drips, sheets, mist and rain lighting, driven by the weather.
export { RainEngine, RAIN_QUALITY } from "./rain/RainEngine.js";
export { PROP_DEFS, drawProp, makeParts } from "./world/Props.js";
export { PROP_SLOTS, SLOT_MATERIALS } from "./world/PropSlots.js";
export { HostBridge } from "./host/HostBridge.js";
// Characters: hyper-realistic people (PBR maps, skin scattering, cloth sheen, hair, subdivision). Needs only THREE.
export { Characters, characters, CHAR_QUALITY, kindOf, bipedNames } from "./characters/Characters.js";
export { subdivideGeometry } from "./characters/Subdivide.js";
export { synthesizeMaps } from "./characters/MapSynth.js";
// Persistence: build the whole world behind the loading screen, check it, warm the GPU, and keep it resident.
export { Persistence, ResidentSet, estimateBytes, scanScene, shaderFailures, warmGPU, warmGPUChunked, gpuSettle, forgetWarm, memoryBudget, MEMORY_BUDGET } from "./persist/Persistence.js";
// Standing: honor (what you do: crimes down, kindness up) and respect (how people regard you: rank, greetings), with their HUD.
export { Honor, HONOR_TIERS } from "./standing/Honor.js";
export { Respect, RESPECT_TIERS, TEMPERS } from "./standing/Respect.js";
export { StandingHud, STANDING_ICONS } from "./standing/StandingHud.js";
// Retail architecture and fixed-step vehicle handling can be used without starting the physics world.
export { InteriorEngine, retailProfile, retailTemperature, fanDemand } from './interior/Interiors.js';
export { stepCarDynamics, vehicleMass } from './physics/VehicleDynamics.js';
export { CinematicVideo } from './cinematics/CinematicVideo.js';
// Vehicles: motorcycle and bicycle dynamics (sprung wheels, magic-formula tyres, engine and clutch, wheelies, stoppies, jumps, crashes).
export { Motorcycle, BIKE_SPECS } from "./vehicles/Motorcycle.js";
// Boats: a lofted hull cut into faces, each pressed on by the real swell (buoyancy, planing lift, drag), a propeller or jet that can
// ventilate, steering foils, grounding. Ocean is the CPU twin of the water shader's Gerstner waves.
export { Boat, BOAT_SPECS, buildHull } from "./vehicles/Boat.js";
export { Ocean, GERSTNER_WAVES } from "./vehicles/Ocean.js";
// Sea: the swell, the wind sea and the breakers on the shore, one set of numbers for the water shader and for the hulls.
export { Sea, SEA_GLSL, SEA_TRAINS, SEA_STATES, buildField, shelter } from "./vehicles/Sea.js";
// Ragdoll: limp bodies that fall, tumble and slide under real physics on any rigged human, then get back up. Needs only THREE.
export { RagdollSystem, RAGDOLL_JOINTS, findRagdollBones } from "./ragdoll/Ragdoll.js";
// Skydiving: freefall as a lifting body, wind with height, gusts and building wakes, pilot chute to opening shock, and a ram-air canopy
// that turns, dives, flares and stalls; plus the canopy, lines, slider, pilot chute and container as models. Needs only THREE for the models.
export { Skydiver, CANOPY_SPECS, airDensity } from "./skydive/Skydiver.js";
export { WindField, WIND_PRESETS } from "./skydive/Wind.js";
export { CanopyRig, CANOPY_SCHEMES } from "./skydive/CanopyModel.js";
// Performance: frame pacing locked to whole screen refreshes, per-frame work budgets, hitch profiling (what caused each long frame),
// and a governor that holds the frame rate by the 90th-percentile frame (resolution, then the host's cheap levers). Knows nothing of the game.
export { PerformanceEngine, FramePacer, FrameProfiler, FrameBudget, QualityGovernor, probeHardware } from "./perf/Performance.js";
// Realism: a lived-in city. Every plot given a purpose and hours, every home its households, every person a job, a school and a
// day of their own (the same every time it is asked for); who is out on the street now and why, scenes at places, lit windows
// from who is actually in, and what a house's front shows of who lives there. Plain data in and out: needs no THREE.
export { RealismEngine, REALISM_VERSION, WINDOW_LIFE_GLSL } from "./realism/Realism.js";
export { Calendar, sunTimes, holidays } from "./realism/Calendar.js";
export { PURPOSES } from "./realism/Places.js";
export { ROLES, TRAITS } from "./realism/Census.js";
export { ACTS, ACT_LABEL } from "./realism/Routines.js";
