# Vehicle Log Sheet (FIN-006B), one site per vehicle

Each vehicle has its **own Netlify site** with its own storage, so drivers only ever see that car's log.
All the sites are built from this one GitHub repo, so a fix or a new driver added here updates every car.

Each vehicle site has two pages:
- **`/`**: the logging page for the phone. The NFC tag opens this.
- **`/export`**: the log sheet page for a computer. Review the month, fix or add trips, and download the FIN-006B Excel file. The logging page links to it.

## 1. Set up the repo (once)
1. In GitHub, create a new repository, e.g. `vehicle-log`.
2. Upload everything in this folder, keeping the folders (`public`, `netlify/functions`) as they are.

## 2. Create a site for a vehicle (repeat for each car)
1. In Netlify, go to **Add new site › Import an existing project › GitHub** and pick the `vehicle-log` repo.
   The build settings come from `netlify.toml`, so leave them as they are.
2. Before deploying, or afterwards under **Site configuration › Environment variables**, add:

   | Key | Example |
   |---|---|
   | `VEHICLE_REGO` | `1QCC 880` |
   | `VEHICLE_MODEL` | `Ford Ranger` |
   | `DEFAULT_DRIVER` | `Ben Davies` (must match a name in `public/settings.js`) |

3. Deploy. If you added the variables afterwards, go to **Deploys › Trigger deploy**.
4. Optional: rename the site under **Site configuration › Change site name**, e.g. `ugs-1qcc880`, which gives `https://ugs-1qcc880.netlify.app`.
5. Open the site on your phone and log a test trip.

For the next car, repeat step 2 with the same repo and that car's variables.

## Drivers and purpose buttons
Edit `public/settings.js` in GitHub and commit. Every vehicle site redeploys with the change.
- **drivers**: name, signature and employee number for the Driver dropdown.
- **purposes**: quick-pick buttons and their type. Commute is H (Home). Corrigin, Brookton, Pingelly, Williams, Wandering, Boddington and Wagin are B (Business).

## NFC tags
On each driver's iPhone, open the Shortcuts app and go to **Automation › New › NFC**, then scan the car's tag. Choose **Run Immediately**, then **Open URLs** with that car's site address.
The separate `vehicle-tags.html` lists every car's link in one place. Host it on its own: it isn't part of this repo and none of the vehicle sites link to it.

## Notes
- Trips save on the phone first, so logging works without signal. They sync when there's coverage.
- Each site keeps its log in Netlify Blobs (`log`), plus a copy per month (`backup-YYYY-MM`).
- There's no login. Anyone with a vehicle's site address can use that vehicle's log, but not any other vehicle's.
- The form holds 80 trips a month (4 sheets × 20).
