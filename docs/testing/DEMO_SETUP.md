# CivicRoads demonstration guide

## Start on the laptop
Use PowerShell under the Windows profile that created the demo. Open a terminal in the repository root. This workstation is already provisioned.
1. Run npm run demo:start and keep the terminal open.
2. In another terminal run npm run demo:health. Wait for the CPU model to finish loading. Use npm run demo:verify for the database and credential document checks.
3. To shut down cleanly run npm run demo:stop and wait for the first terminal to exit. Restart with npm run demo:start. To update the frontend after source edits run npm run demo:build while stopped.
For initial provisioning on this prepared installation run npm run demo:setup once. It applies local migrations, verifies existing staff, writes the reports and builds the web application. Repeat after interrupted provisioning. Never use a protected Supabase connection for a demonstration. Keep the Windows profile and private directory secure.

## Open separate browser profiles
Citizen portal   http://127.0.0.1:5191/
Report a pothole   http://127.0.0.1:5191/report
Track a complaint   http://127.0.0.1:5191/track
Officer login   http://127.0.0.1:5191/officer/login
Administrator login   http://127.0.0.1:5191/admin/login
API health   http://127.0.0.1:5191/health
Model health   http://127.0.0.1:8091/health
Use a separate Edge profile for each staff login. Tabs in the same profile share a refresh cookie. Use a phone or separate window for the citizen. Keep the views visible side by side during live updates.

## Confidential access
Open %LOCALAPPDATA%\CivicRoads\Private\CivicRoads_Officer_Credentials.pdf privately. Run npm run demo:unlock in the project root. Paste the copied key directly into the PDF reader, then clear the clipboard and its history. Avoid screen sharing, synced clipboard and clipboard managers. Only the original Windows profile can decrypt the vault.
Use the demo on port 5191. Port 5173 connects to a different staff database. Demo officer emails use the first name in lowercase followed by @civicroads.com. These are local identifiers only. The shared starting password is for isolated rehearsals only. Keep the demo off untrusted networks. The quick access page lists the administrator and both Medchal Demo Zone officers. Start with Teja Reddy, CR-501401-02, for the remaining sample. Divya Sharma, CR-501401-01, is also eligible. The next assignee depends on the current workload.
Use Profile to replace a password. Old credentials then fail. Re-run setup to mark changed entries. For a lost demo password only, use npm run demo:rotate -- divya@civicroads.com with the intended demo email. This replaces that account's password, revokes sessions and rewrites the PDF. Close the PDF reader first. If interrupted, run setup again. Email delivery is disabled. Never rotate operational staff with demo tools.

## Smartphone over trusted Wi-Fi
First stop the ordinary demo. On a private network shared with the phone run npm run demo:phone. The command selects Wi-Fi and prints the HTTPS URL. The observed address was https://10.180.83.228:5192/ and may change. To select it explicitly use npm run demo:phone -- 10.180.83.228. Only allow the private network in Windows Firewall if prompted.
Copy only CivicRoads-local.crt from the Private folder to the phone using a trusted cable. Check the file came from this computer. In Android settings search for Install a certificate, select CA certificate and choose that file. Android may require a screen lock. Never copy server.key, the vault or the staff PDF. Open the printed URL in Chrome. Stop if there is a certificate warning. Allow camera and precise location when requested. Remove the temporary CA after the presentation. A changed IP or expired certificate needs a fresh trust step. No public tunnel is used.

## Submit and track
1. Open Report, enter a demonstration name and take a pothole photo or use the gallery. For a repeatable laptop example use .cache\roads\3.jpg in the project. Check the preview.
2. Request GPS and inspect the pin. For a campus rehearsal manually place the test pin at 17.59697, 78.486203. Confirm only a public road position. Online lookup sends the point to OpenStreetMap Nominatim. Confirm the expected PIN if available. No PIN entry is required.
3. Submit once. Save the CR tracking ID and download the receipt. Open Track and search with that ID. The results update while the page remains open. Keep the ID private.
4. In the administrator registry check the new complaint, routing, AI output and current owner. If unassigned, check the review queue and postal settings. Never assume the same officer receives every complaint.

## Process a repair
1. As the assigned officer open Notifications or Complaints, search by ID, inspect the map and compare original photo with detections. Begin review. Confirm, correct or flag the assessment. Request inspection when needed.
2. Record inspection date, measurements, applicable rate, source, charges and remarks. For a controlled example use 2 square metres at INR 150 plus INR 20, yielding INR 320. These are teaching inputs.
3. Create a work order. Select an available engineer or contractor, set a future deadline, give instructions and start work. Record progress. Upload non-private test evidence. Enter actual expenditure and completion details. Approve publication only for shareable evidence.
4. Check the citizen timeline and dashboard totals. For rejection use a different open sample. Enter a concise public reason separately from internal remarks. An administrator can inspect history, review assignment, filter reports and compare PDF, spreadsheet and CSV results.

## Recovery during a presentation
A failed geocoder may leave the report pending for retries or review. Check connectivity, assignment coverage and the administrative review queue. A model failure does not justify submitting a duplicate. Check AI health and use manual verification. If the map is unavailable enter coordinates manually. For a failed upload retry only after confirming the submission outcome. If connectivity cannot be restored, use the saved samples. Restart services using the commands above. Preserve the private data directory.