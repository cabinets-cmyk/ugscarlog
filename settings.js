/* ==========================================================
   DRIVERS AND PURPOSE BUTTONS
   Shared by every vehicle's site. Edit in GitHub and commit:
   every vehicle site redeploys automatically.
   (Each site's rego, model and default driver are set in
    Netlify › Site configuration › Environment variables.)
   ========================================================== */
window.LOG_CONFIG = {

  // Everyone who might drive. They appear in the Driver dropdown.
  drivers: [
    { name: "Ben Davies", signature: "B Davies", employeeNo: "33541" },
    // { name: "Jo Smith", signature: "J Smith", employeeNo: "12345" },
  ],

  // Purpose buttons on the logging page. type: H = Home (commute), B = Business, P = Private.
  // Tapping one fills in the purpose and sets the type.
  purposes: [
    { label: "Commute",    type: "H" },
    { label: "Corrigin",   type: "B" },
    { label: "Brookton",   type: "B" },
    { label: "Pingelly",   type: "B" },
    { label: "Williams",   type: "B" },
    { label: "Wandering",  type: "B" },
    { label: "Boddington", type: "B" },
    { label: "Wagin",      type: "B" },
  ],
};
