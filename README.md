# Vehicle Log Sheet (FIN-006B): GPS logging, one site per vehicle

Tap the NFC tag at every stop. The site records where you are, names the place, works out the road distance from the previous stop and labels the trip. At month end you enter the opening and closing odometer, the kilometres are evened out to match, and the site produces the FIN-006B log sheet as a PDF or Excel file.

Each vehicle has its **own Netlify site** with its own storage. All the sites are built from this one GitHub repo.

| Page | Used on | What it does |
|---|---|---|
| `/?tap` | Phone (opened by the NFC tag) | Logs your location straight away. Works with no signal and sends the tap when coverage returns. |
| `/` | Phone | Today's stops and trips. Tap a trip to change its purpose or type, or tap a stop to name the place or remove it. |
| `/export` | Computer | Opening and closing odometer, the month's lines, edit/add/remove trips, saved places, Excel download. |
| `/print` | Computer | The FIN-006B sheets for the month. Press **Print / save as PDF** and choose "Save as PDF". |

## 1. Update the GitHub repo
Replace the files in your `vehicle-log` repo with these, keeping the folders (`public`, `netlify/functions`, `netlify/lib`). Commit. Every vehicle site redeploys.

## 2. The vehicle site
The main site is for **1QCM 475**. With no environment variables set, it builds as 1QCM 475 with Ben Davies as the default driver.
In Netlify's **Site configuration › Environment variables**, either delete `VEHICLE_REGO`, `VEHICLE_MODEL` and `DEFAULT_DRIVER`, or set them for 1QCM 475:

| Key | Value |
|---|---|
| `VEHICLE_REGO` | `1QCM 475` |
| `VEHICLE_MODEL` | the car's make/model (shown on the sheet) |
| `DEFAULT_DRIVER` | `Ben Davies` |

Then go to **Deploys › Trigger deploy**.
To add another car later, create another Netlify site from this repo with that car's variables.

## 3. NFC tag in each car
On your iPhone, open the Shortcuts app and go to **Automation › New › NFC**, then scan the car's tag. Choose **Run Immediately**, then **Open URLs** with:
`https://<that car's site>.netlify.app/?tap`

The `?tap` on the end is what makes the page log your location as soon as it opens.

The first time, Safari asks to use your location: choose **Allow**. If it keeps asking, go to **Settings › Privacy & Security › Location Services › Safari Websites** and choose **While Using the App**.

## 4. First day of use
1. Tap the tag at home, at the office, and at each stop during the day.
2. On the phone, tap your first stop and **Name this place** as **Home**, then the office stop as **Office / work base**.
   From then on, trips between Home and the Office are **Commute (H)**. Towns on your purpose list (Pingelly, Wagin and so on) are **Business (B)** with the town as the purpose. Trips back to base are labelled "Return to …".
3. Anything it can't work out is marked **check purpose**. Tap it and pick or type the purpose.

## 5. Month end
On `/export`:
1. Enter the **opening** and **closing** odometer. The GPS kilometres are scaled so the sheet adds up exactly to closing minus opening, with odometer readings running on line by line.
2. If the odometer and GPS totals differ by more than 10%, the page warns you. That usually means missed taps, so add them with **Add a trip**.
3. Choose **one line per day** (per H/P/B, which keeps the sheet to its 80 lines) or **one line per trip**.
4. **Print / save as PDF** for Finance, or **Download Excel**.

## Drivers and purpose list
Edit `public/settings.js` in GitHub. It applies to every vehicle site.

## Notes
- Distances come from OpenStreetMap routing (OSRM) and place names from OpenStreetMap Nominatim, both free. If routing can't be reached, the distance is a straight line × 1.25, marked "straight line est." on the export page.
- Each site keeps its log in Netlify Blobs (`log`) and a monthly backup copy (`backup-YYYY-MM`).
- Your location is only saved when you tap. There's no background tracking.
- There's no login. Anyone with a vehicle's site address can see and change that vehicle's log.
