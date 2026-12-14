// Runs on every Netlify deploy. Writes public/vehicle.js from this site's environment variables,
// so one GitHub repo can power a separate site for each vehicle.
// With no environment variables set, the site is for 1QCM 475 (the main vehicle).
import { writeFileSync } from "node:fs";

const vehicle = {
  rego: (process.env.VEHICLE_REGO || "1QCM 475").trim(),
  model: (process.env.VEHICLE_MODEL || "").trim(),
  defaultDriver: (process.env.DEFAULT_DRIVER || "Ben Davies").trim(),
};

const js = `/* Generated at deploy from Netlify environment variables. Do not edit. */
window.VEHICLE = ${vehicle.rego ? JSON.stringify(vehicle).replace(/</g, "\\u003c") : "null"};
`;
writeFileSync("public/vehicle.js", js);
console.log(vehicle.rego ? `Vehicle site for ${vehicle.rego}` : "WARNING: VEHICLE_REGO is not set for this site");
