# Roadmap

## Connect the app to the Firebase hosting domain (civicgrid-e8b69.web.app)
- [x] Confirm the target: deploy onto civicgrid-e8b69.web.app (user confirmed)
- [x] Make the build emit a static `index.html` so Firebase Hosting (static-only) can serve it
- [x] Verify the static export works in a browser: map loads, ZIP click, forecast runs
- [x] Add Firebase deploy config (`firebase.json`, `.firebaserc`) + `deploy:firebase` script
- [x] Deploy the 2027 forecast release to Firebase Hosting and publish its Firestore rules
